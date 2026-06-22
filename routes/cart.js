const express = require('express');
const router  = express.Router();
const Cart    = require('../models/Cart');
const { v4: uuidv4 } = require('uuid');
const { body, validationResult } = require('express-validator');

const getCartId = (req, res) => {
  let cartId = req.cookies?.cartId;
  if (!cartId) {
    cartId = uuidv4();
    res.cookie('cartId', cartId, { maxAge: 30*24*60*60*1000, httpOnly: true, sameSite: 'lax' });
  }
  return cartId;
};

router.get('/', async (req, res, next) => {
  try {
    const cartId = getCartId(req, res);
    const userId = req.user?.userId || null;
    const items  = await Cart.getCart(cartId, userId);
    const total  = items.reduce((s, i) => s + i.price * i.quantity, 0);
    res.json({ items, total: +total.toFixed(2), count: items.length });
  } catch (err) { next(err); }
});

router.post('/add', [
  body('productId').notEmpty(),
  body('quantity').optional().isInt({ min: 1 }).toInt()
], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try {
    const cartId = getCartId(req, res);
    const { productId, quantity = 1 } = req.body;
    await Cart.addItem(cartId, productId, quantity, req.user?.userId || null);
    res.json({ success: true });
  } catch (err) { next(err); }
});

router.put('/update/:id', [body('quantity').isInt({ min: 0 })], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try {
    await Cart.updateQuantity(req.params.id, req.body.quantity);
    res.json({ success: true });
  } catch (err) { next(err); }
});

router.delete('/remove/:id', async (req, res, next) => {
  try { await Cart.removeItem(req.params.id); res.json({ success: true }); }
  catch (err) { next(err); }
});

router.delete('/clear', async (req, res, next) => {
  try { await Cart.clear(getCartId(req, res)); res.json({ success: true }); }
  catch (err) { next(err); }
});

module.exports = router;
