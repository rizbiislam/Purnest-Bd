const express = require('express');
const router  = express.Router();
const Product = require('../models/Product');
const { cache } = require('../middleware/cache');
const { validationResult, query } = require('express-validator');

router.get('/', [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('category').optional().isString().trim(),
  query('search').optional().isString().trim(),
  query('minPrice').optional().isFloat({ min: 0 }).toFloat(),
  query('maxPrice').optional().isFloat({ min: 0 }).toFloat(),
  query('inStock').optional().isBoolean().toBoolean()
], cache('products', 300), async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try {
    const { page=1, limit=20, category, search, minPrice, maxPrice, inStock } = req.query;
    const result = await Product.findAll({ category, search, page, limit, minPrice, maxPrice, inStock: inStock === true });
    res.json(result);
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json(product);
  } catch (err) { next(err); }
});

module.exports = router;
