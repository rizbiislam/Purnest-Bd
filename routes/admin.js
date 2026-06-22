const express = require('express');
const router  = express.Router();
const { verifyToken, requireRole } = require('../middleware/auth');
const Product = require('../models/Product');
const Order   = require('../models/Order');
const User    = require('../models/User');
const db      = require('../config/database');
const bcrypt  = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const { clearCache } = require('../middleware/cache');

router.use(verifyToken, requireRole(['admin']));

router.get('/stats', async (req, res, next) => {
  try {
    const [[orders]]    = await db.query("SELECT COUNT(*) AS count FROM orders WHERE status != 'cancelled'");
    const [[pending]]   = await db.query("SELECT COUNT(*) AS count FROM orders WHERE status = 'pending'");
    const [[revenue]]   = await db.query("SELECT IFNULL(SUM(total_amount),0) AS total FROM orders WHERE status IN ('processing','shipped','delivered')");
    const [[low]]       = await db.query('SELECT COUNT(*) AS count FROM products WHERE stock_quantity < 10');
    const [[users]]     = await db.query('SELECT COUNT(*) AS count FROM users');
    res.json({ orders: orders.count, pending: pending.count, revenue: revenue.total, lowStock: low.count, users: users.count });
  } catch (err) { next(err); }
});

router.get('/products',        async (req, res, next) => { try { res.json(await Product.findAll(req.query)); } catch (e) { next(e); } });
router.get('/categories',      async (req, res, next) => { try { const [r] = await db.query('SELECT * FROM categories'); res.json(r); } catch (e) { next(e); } });
router.post('/products', [
  body('productName').notEmpty().trim(), body('price').isFloat({ min: 0.01 }), body('stockQuantity').isInt({ min: 0 })
], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try {
    const p = await Product.create({ vendorId: req.body.vendorId||1, ...req.body });
    await clearCache('products:*');
    res.status(201).json(p);
  } catch (err) { next(err); }
});
router.delete('/products/:id', async (req, res, next) => {
  try { await Product.delete(req.params.id); await clearCache('products:*'); res.json({ success: true }); }
  catch (err) { next(err); }
});
router.put('/products/:id/stock', [
  body('quantity').isInt({ min: 1 }), body('operation').isIn(['add','subtract'])
], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try { await Product.updateStock(req.params.id, req.body.quantity, req.body.operation); res.json({ success: true }); }
  catch (err) { next(err); }
});

router.get('/orders',          async (req, res, next) => { try { res.json(await Order.findAll(req.query)); } catch (e) { next(e); } });
router.get('/orders/:id',      async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ error: 'Not found' });
    res.json({ ...order, items: await Order.getItems(req.params.id) });
  } catch (e) { next(e); }
});
router.put('/orders/:id/status', [body('status').isIn(['pending','processing','shipped','delivered','cancelled'])],
  async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    try { await Order.updateStatus(req.params.id, req.body.status); res.json({ success: true }); }
    catch (err) { next(err); }
  }
);

router.get('/vendors',  async (req, res, next) => { try { const [r] = await db.query('SELECT * FROM vendors'); res.json(r); } catch (e) { next(e); } });
router.post('/vendors', [
  body('vendor_name').notEmpty().trim(),
  body('contact_email').optional({ checkFalsy: true }).isEmail(),
  body('loginEmail').optional({ checkFalsy: true }).isEmail(),
  body('loginPassword').optional({ checkFalsy: true }).isLength({ min: 6 })
], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  const { vendor_name, contact_email, contact_phone, address, loginEmail, loginPassword } = req.body;
  if (loginEmail && !loginPassword) return res.status(400).json({ error: 'loginPassword is required when loginEmail is provided' });

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.query(
      'INSERT INTO vendors (vendor_name,contact_email,contact_phone,address) VALUES (?,?,?,?)',
      [vendor_name, contact_email, contact_phone, address]
    );
    const vendorId = result.insertId;

    let shopUser = null;
    if (loginEmail) {
      const [existing] = await connection.query('SELECT user_id FROM users WHERE email = ?', [loginEmail]);
      if (existing.length) throw Object.assign(new Error('Email already registered'), { status: 400 });
      const hashed = await bcrypt.hash(loginPassword, 12);
      const [userResult] = await connection.query(
        'INSERT INTO users (email, password_hash, role_id, vendor_id, first_name) VALUES (?, ?, 2, ?, ?)',
        [loginEmail, hashed, vendorId, vendor_name]
      );
      shopUser = { user_id: userResult.insertId, email: loginEmail };
    }

    await connection.commit();
    res.status(201).json({ vendor_id: vendorId, shopUser });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
});

router.get('/users',           async (req, res, next) => {
  try {
    const [r] = await db.query(
      `SELECT u.user_id, u.email, u.google_id, u.role_id, u.vendor_id, u.first_name,
              u.last_name, u.phone, u.address, u.created_at, r.role_name
       FROM users u LEFT JOIN roles r ON u.role_id = r.role_id`
    );
    res.json(r);
  } catch (e) { next(e); }
});
router.put('/users/:id/role', [body('roleId').isInt()], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try { await User.updateRole(req.params.id, req.body.roleId); res.json({ success: true }); }
  catch (err) { next(err); }
});
router.put('/users/:id/vendor', [body('vendorId').optional({ nullable: true }).isInt()], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try { await User.updateVendor(req.params.id, req.body.vendorId || null); res.json({ success: true }); }
  catch (err) { next(err); }
});
router.get('/roles', async (req, res, next) => {
  try { const [r] = await db.query('SELECT * FROM roles'); res.json(r); } catch (e) { next(e); }
});

module.exports = router;
