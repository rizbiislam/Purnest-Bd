const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

class Product {
  static async findAll({ category, search, vendorId, page = 1, limit = 20, minPrice, maxPrice, inStock } = {}) {
    const _page   = parseInt(page,  10) || 1;
    const _limit  = parseInt(limit, 10) || 20;
    const offset  = (_page - 1) * _limit;
    const conditions = [];
    const values     = [];

    if (category) {
      conditions.push('p.category_id = (SELECT category_id FROM categories WHERE category_name = ? LIMIT 1)');
      values.push(category);
    }
    if (vendorId) {
      conditions.push('p.vendor_id = ?');
      values.push(vendorId);
    }
    if (search) {
      // LIKE-based search – works without full-text config in dev
      conditions.push('(p.product_name LIKE ? OR p.description LIKE ?)');
      values.push(`%${search}%`, `%${search}%`);
    }
    if (minPrice !== undefined && minPrice !== null) {
      conditions.push('p.price >= ?');
      values.push(minPrice);
    }
    if (maxPrice !== undefined && maxPrice !== null) {
      conditions.push('p.price <= ?');
      values.push(maxPrice);
    }
    if (inStock === true) {
      conditions.push('p.stock_quantity > 0');
    }

    const where    = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const dataSql  = `
      SELECT p.*, c.category_name, v.vendor_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.category_id
      LEFT JOIN vendors v    ON p.vendor_id    = v.vendor_id
      ${where}
      ORDER BY p.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const countSql = `SELECT COUNT(*) AS total FROM products p ${where}`;

    const [rows]        = await db.query(dataSql,  [...values, _limit, offset]);
    const [countResult] = await db.query(countSql, values);

    // Parse JSON images field so frontend gets an array
    const data = rows.map(r => ({
      ...r,
      images: typeof r.images === 'string' ? JSON.parse(r.images) : (r.images || [])
    }));

    return {
      data,
      pagination: {
        total: countResult[0].total,
        page:  _page,
        limit: _limit,
        pages: Math.ceil(countResult[0].total / _limit)
      }
    };
  }

  static async findById(productId) {
    const [rows] = await db.query(
      `SELECT p.*, c.category_name, v.vendor_name
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.category_id
       LEFT JOIN vendors v    ON p.vendor_id    = v.vendor_id
       WHERE p.product_id = ?`,
      [productId]
    );
    if (!rows[0]) return null;
    return { ...rows[0], images: typeof rows[0].images === 'string' ? JSON.parse(rows[0].images) : (rows[0].images || []) };
  }

  static async create(data) {
    const productId = uuidv4();
    const { vendorId, categoryId, productName, description, price, stockQuantity, images } = data;
    await db.query(
      'INSERT INTO products (product_id,vendor_id,category_id,product_name,description,price,stock_quantity,images) VALUES (?,?,?,?,?,?,?,?)',
      [productId, vendorId, categoryId, productName, description, price, stockQuantity, JSON.stringify(images || [])]
    );
    return this.findById(productId);
  }

  static async update(productId, data) {
    const fields = [], values = [];
    for (const [k, v] of Object.entries(data)) { fields.push(`${k} = ?`); values.push(v); }
    values.push(productId);
    await db.query(`UPDATE products SET ${fields.join(', ')} WHERE product_id = ?`, values);
    return this.findById(productId);
  }

  static async updateStock(productId, quantity, operation = 'subtract') {
    const sql = operation === 'subtract'
      ? 'UPDATE products SET stock_quantity = stock_quantity - ? WHERE product_id = ? AND stock_quantity >= ?'
      : 'UPDATE products SET stock_quantity = stock_quantity + ? WHERE product_id = ?';
    const params = operation === 'subtract' ? [quantity, productId, quantity] : [quantity, productId];
    const [result] = await db.query(sql, params);
    if (result.affectedRows === 0 && operation === 'subtract') throw new Error('Insufficient stock');
    return result;
  }

  static async delete(productId) {
    await db.query('DELETE FROM products WHERE product_id = ?', [productId]);
  }
}
module.exports = Product;
