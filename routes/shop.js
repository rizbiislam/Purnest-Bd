const express = require('express');
const router  = express.Router();
const { verifyToken, requireRole, scopeVendor } = require('../middleware/auth');
const Product = require('../models/Product');
const Order   = require('../models/Order');
const { body, validationResult } = require('express-validator');
const { clearCache } = require('../middleware/cache');
const db = require('../config/database');

router.use(verifyToken, requireRole(['shop','admin']), scopeVendor);

router.get('/products', async (req, res, next) => {
  try { res.json(await Product.findAll({ vendorId: req.vendorId, ...req.query })); }
  catch (err) { next(err); }
});

router.post('/products', [
  body('productName').notEmpty().trim().isLength({ min: 3 }),
  body('price').isFloat({ min: 0.01 }),
  body('stockQuantity').isInt({ min: 0 }),
  body('categoryId').optional().isInt()
], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try {
    const product = await Product.create({ vendorId: req.vendorId, ...req.body });
    await clearCache('products:*');
    res.status(201).json(product);
  } catch (err) { next(err); }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    const p = await Product.findById(req.params.id);
    if (!p || p.vendor_id !== req.vendorId) return res.status(404).json({ error: 'Product not found' });
    await Product.delete(req.params.id);
    await clearCache('products:*');
    res.json({ success: true });
  } catch (err) { next(err); }
});

router.get('/orders',     async (req, res, next) => { try { res.json(await Order.findByVendor(req.vendorId)); } catch (e) { next(e); } });
router.get('/categories', async (req, res, next) => { try { const [r] = await db.query('SELECT * FROM categories'); res.json(r); } catch (e) { next(e); } });

router.get('/orders/:id', async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order || order.vendor_id !== req.vendorId) return res.status(404).json({ error: 'Order not found' });
    res.json({ ...order, items: await Order.getItems(req.params.id) });
  } catch (err) { next(err); }
});

router.put('/orders/:id/status', [
  body('status').isIn(['pending','processing','shipped','delivered','cancelled'])
], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try {
    const order = await Order.findById(req.params.id);
    if (!order || order.vendor_id !== req.vendorId) return res.status(404).json({ error: 'Not found' });
    await Order.updateStatus(req.params.id, req.body.status);
    res.json({ success: true });
  } catch (err) { next(err); }
});

module.exports = router;
