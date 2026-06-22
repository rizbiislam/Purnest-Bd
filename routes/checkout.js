const express = require('express');
const router  = express.Router();
const { body, validationResult } = require('express-validator');
const Cart    = require('../models/Cart');
const Order   = require('../models/Order');
const Voucher = require('../models/Voucher');
const User    = require('../models/User');
const { verifyToken } = require('../middleware/auth');
const { sendOrderConfirmation } = require('../utils/email');
const logger  = require('../logger');

// POST /api/checkout/validate-voucher
router.post('/validate-voucher', [body('code').notEmpty().trim()], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try {
    const { code, total = 0 } = req.body;
    const voucher = await Voucher.validate(code, total);
    if (!voucher) return res.status(400).json({ valid: false, message: 'Invalid or expired voucher' });
    const discount = voucher.discount_type === 'percentage'
      ? (total * voucher.discount_value) / 100
      : Math.min(voucher.discount_value, total);
    res.json({ valid: true, discount: +discount.toFixed(2), voucher });
  } catch (err) { next(err); }
});

// POST /api/checkout  – requires JWT
router.post('/', verifyToken, [
  body('shippingAddress').notEmpty().trim(),
  body('paymentMethod').isIn(['cod', 'card', 'bkash', 'nagad', 'spg']),
  body('voucherCode').optional().trim()
], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try {
    const userId = req.user.userId;
    const user   = await User.findById(userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const cartId = req.cookies?.cartId;
    if (!cartId) return res.status(400).json({ error: 'Cart is empty' });
    const items  = await Cart.getCart(cartId, userId);
    if (!items.length) return res.status(400).json({ error: 'Cart is empty' });

    let subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
    let discount = 0;
    const voucherCode = req.body.voucherCode || null;
    if (voucherCode) {
      const v = await Voucher.validate(voucherCode, subtotal);
      if (!v) return res.status(400).json({ error: 'Invalid voucher code' });
      discount = v.discount_type === 'percentage'
        ? (subtotal * v.discount_value) / 100
        : Math.min(v.discount_value, subtotal);
      await Voucher.use(v.voucher_id);
    }

    const orderId = await Order.create({
      userId, vendorId: 1,
      items:   items.map(i => ({ productId: i.product_id, quantity: i.quantity, price: i.price })),
      total:   +(subtotal - discount).toFixed(2),
      discount: +discount.toFixed(2),
      voucherCode,
      paymentMethod:   req.body.paymentMethod,
      shippingAddress: req.body.shippingAddress
    });

    await Cart.clear(cartId);
    if (user.email) sendOrderConfirmation(user.email, orderId).catch(() => {});

    res.status(201).json({ orderId, total: +(subtotal - discount).toFixed(2), message: 'Order placed successfully' });
  } catch (err) {
    logger.error(`Checkout error: ${err.message}`);
    next(err);
  }
});

module.exports = router;
