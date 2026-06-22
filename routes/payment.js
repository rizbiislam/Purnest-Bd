const express      = require('express');
const router       = express.Router();
const env          = require('../config/validation');
const Order        = require('../models/Order');
const Payment      = require('../models/Payment');
const { spg }       = require('../payments');
const { verifyToken } = require('../middleware/auth');
const ipWhitelist  = require('../middleware/ipWhitelist');
const logger       = require('../logger');

router.get('/status', (req, res) => res.json({ mode: env.PAYMENT_MODE }));

router.post('/demo-confirm', async (req, res, next) => {
  try {
    const { orderId } = req.body;
    if (!orderId) return res.status(400).json({ error: 'orderId required' });
    const order = await Order.findById(orderId);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    const paymentId = await Payment.create({
      orderId, amount: order.total_amount,
      paymentMethod: 'demo', transactionId: 'demo_' + Date.now()
    });
    await Payment.updateStatus(paymentId, 'completed');
    await Order.updateStatus(orderId, 'processing');
    res.json({ success: true, paymentId });
  } catch (err) { next(err); }
});

// -------------------------------------------------------------------------
// SPG gateway integration
// -------------------------------------------------------------------------

// 3.1 Create Payment Request -> returns a redirect URL for the browser to
// follow (step 3.2 is a browser GET redirect, not something we call here).
router.post('/spg/create', verifyToken, async (req, res, next) => {
  try {
    const { orderId } = req.body;
    if (!orderId) return res.status(400).json({ error: 'orderId required' });

    const order = await Order.findById(orderId);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.user_id !== req.user.userId) return res.status(403).json({ error: 'Not your order' });
    if (order.payment_method !== 'spg') return res.status(400).json({ error: 'Order was not placed with SPG as the payment method' });

    const existing = await Payment.findByOrder(orderId);
    if (existing && existing.status === 'completed') {
      return res.status(400).json({ error: 'Order is already paid' });
    }

    const paymentId = existing
      ? existing.payment_id
      : await Payment.create({ orderId, amount: order.total_amount, paymentMethod: 'spg' });

    const customerName = [order.first_name, order.last_name].filter(Boolean).join(' ') || order.email;
    const { token } = await spg.createPaymentRequest({
      invoiceNo:       order.invoice_no,
      invoiceDate:     new Date(order.created_at).toISOString().slice(0, 10),
      totalAmount:     order.total_amount,
      customerName,
      customerContact: req.body.phone || '',
      customerAddress: order.shipping_address,
      email:           order.email
    });

    await Payment.setGatewayToken(paymentId, token);
    res.json({ redirectUrl: spg.buildRedirectUrl(token) });
  } catch (err) {
    logger.error(`SPG create failed: ${err.message}`);
    next(err);
  }
});

// 3.3 Gateway redirects the customer's browser back here with ?Token&Mode.
// This is the customer-facing leg -- it must end in a redirect, not JSON,
// since a real browser lands on it.
router.get('/spg/callback', async (req, res) => {
  try {
    const { Token } = req.query;
    if (!Token) return res.redirect('/payment-failed');

    const payment = await Payment.findByToken(Token);
    if (!payment) {
      logger.warn(`SPG callback with unknown token: ${Token}`);
      return res.redirect('/payment-failed');
    }

    // Idempotency: if we've already processed this (e.g. user hit back/refresh
    // on the callback URL, or the IPN beat us to it), don't re-verify/re-credit.
    if (payment.status === 'completed') {
      return res.redirect(`/order-success?orderId=${payment.order_id}&total=${payment.amount}`);
    }

    const result = await spg.verifyTransaction(Token);
    if (result.success) {
      await Payment.updateStatus(payment.payment_id, 'completed', result.transactionId, result.raw);
      await Order.updateStatus(payment.order_id, 'processing');
      return res.redirect(`/order-success?orderId=${payment.order_id}&total=${payment.amount}`);
    } else {
      await Payment.updateStatus(payment.payment_id, 'failed', null, result.raw);
      return res.redirect(`/payment-failed?orderId=${payment.order_id}`);
    }
  } catch (err) {
    logger.error(`SPG callback error: ${err.message}`);
    return res.redirect('/payment-failed');
  }
});

// 3.5 IPN -- server-to-server, no browser/JWT involved. Protected by IP
// whitelist (existing middleware) AND the shared Username/Password the doc
// says the gateway will send in the body.
//
// NOTE: the IPN body per the doc (Username, Password, Token, InvoiceNo,
// InvoiceDate, TransactionId) has no explicit success/failure flag. The case
// study notes say IPN only fires for successful transactions, but we still
// re-verify via API-II below rather than trust that assumption blindly --
// the IPN tells us "something happened", verification tells us what.
router.post('/spg/ipn', ipWhitelist, async (req, res) => {
  try {
    const { Username, Password, Token, InvoiceNo } = req.body;
    if (Username !== env.SPG_IPN_USERNAME || Password !== env.SPG_IPN_PASSWORD) {
      logger.warn('SPG IPN rejected: bad credentials');
      return res.status(401).json({ success: false });
    }

    let payment = Token ? await Payment.findByToken(Token) : null;
    if (!payment && InvoiceNo) {
      const order = await Order.findByInvoiceNo(InvoiceNo);
      if (order) payment = await Payment.findByOrder(order.order_id);
    }
    if (!payment) {
      logger.warn(`SPG IPN: no matching payment for Token=${Token} InvoiceNo=${InvoiceNo}`);
      return res.status(404).json({ success: false });
    }

    if (payment.status === 'completed') {
      return res.json({ success: true, alreadyProcessed: true });
    }

    const result = await spg.verifyTransaction(Token || payment.gateway_token);
    if (result.success) {
      await Payment.updateStatus(payment.payment_id, 'completed', result.transactionId, result.raw);
      await Order.updateStatus(payment.order_id, 'processing');
    } else {
      await Payment.updateStatus(payment.payment_id, 'failed', null, result.raw);
    }
    res.json({ success: true });
  } catch (err) {
    logger.error(`SPG IPN error: ${err.message}`);
    res.status(500).json({ success: false });
  }
});

// Public invoice-status lookup, required by the gateway's support team (doc
// section "Requirements From You #2") so they can check a transaction's
// status without needing dashboard access. Protected by a shared secret
// query param since invoice numbers are not secret/random enough on their
// own -- response is deliberately minimal (no name/address/email/phone).
router.get('/spg/lookup/:invoiceNo', async (req, res, next) => {
  try {
    if (!env.SPG_LOOKUP_SECRET || req.query.secret !== env.SPG_LOOKUP_SECRET) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const order = await Order.findByInvoiceNo(req.params.invoiceNo);
    if (!order) return res.status(404).json({ error: 'Invoice not found' });
    const payment = await Payment.findByOrder(order.order_id);
    res.json({
      invoiceNo:     order.invoice_no,
      status:        payment ? payment.status : 'pending',
      amount:        order.total_amount,
      transactionId: payment ? payment.transaction_id : null
    });
  } catch (err) { next(err); }
});

router.post('/webhook', ipWhitelist, express.raw({ type: 'application/json' }), (req, res) => {
  res.sendStatus(200);
});

module.exports = router;
