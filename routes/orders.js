const express = require('express');
const router  = express.Router();
const Order   = require('../models/Order');
const { verifyToken } = require('../middleware/auth');

// GET /api/orders  – the logged-in customer's own order history.
router.get('/', verifyToken, async (req, res, next) => {
  try {
    const orders = await Order.findByUser(req.user.userId);
    res.json({ data: orders });
  } catch (err) { next(err); }
});

// GET /api/orders/:id  – a single order with line items, scoped to ownership
// so one customer can't view another customer's order by guessing an ID.
router.get('/:id', verifyToken, async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order || order.user_id !== req.user.userId) {
      return res.status(404).json({ error: 'Order not found' });
    }
    const items = await Order.getItems(req.params.id);
    res.json({ ...order, items });
  } catch (err) { next(err); }
});

module.exports = router;
