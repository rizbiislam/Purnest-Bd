const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');
const logger = require('../logger');

class Order {
  static async create({ userId, vendorId, items, total, discount, voucherCode, paymentMethod, shippingAddress }) {
    const orderId    = uuidv4();
    // Short, human-readable invoice number for external payment gateways
    // (UUIDs are awkward to show in a payment provider's UI / SMS receipts).
    const invoiceNo   = `INV-${Date.now().toString(36).toUpperCase()}-${orderId.slice(0, 6).toUpperCase()}`;
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      await connection.query(
        `INSERT INTO orders (order_id,user_id,vendor_id,invoice_no,total_amount,discount_amount,voucher_code,payment_method,shipping_address,status)
         VALUES (?,?,?,?,?,?,?,?,?,'pending')`,
        [orderId, userId, vendorId, invoiceNo, total, discount||0, voucherCode||null, paymentMethod, shippingAddress]
      );
      for (const item of items) {
        await connection.query(
          'INSERT INTO order_items (order_id,product_id,quantity,price) VALUES (?,?,?,?)',
          [orderId, item.productId, item.quantity, item.price]
        );
        const [prod] = await connection.query(
          'SELECT stock_quantity FROM products WHERE product_id = ? FOR UPDATE', [item.productId]
        );
        if (prod[0].stock_quantity < item.quantity) throw new Error(`Insufficient stock for ${item.productId}`);
        await connection.query(
          'UPDATE products SET stock_quantity = stock_quantity - ? WHERE product_id = ?',
          [item.quantity, item.productId]
        );
        await connection.query(
          "INSERT INTO cstock_logs (product_id,quantity_change,reason) VALUES (?,?,'order_placed')",
          [item.productId, -item.quantity]
        );
      }
      await connection.commit();
      return orderId;
    } catch (err) {
      await connection.rollback();
      logger.error(`Order creation failed: ${err.message}`);
      throw err;
    } finally {
      connection.release();
    }
  }

  static async updateStatus(orderId, status) {
    await db.query('UPDATE orders SET status = ? WHERE order_id = ?', [status, orderId]);
  }

  static async findByUser(userId) {
    const [rows] = await db.query('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [userId]);
    return rows;
  }

  static async findByVendor(vendorId) {
    const [rows] = await db.query(
      `SELECT o.*, u.email, u.first_name, u.last_name
       FROM orders o JOIN users u ON o.user_id = u.user_id
       WHERE o.vendor_id = ? ORDER BY o.created_at DESC`,
      [vendorId]
    );
    return rows;
  }

  static async findById(orderId) {
    const [rows] = await db.query(
      `SELECT o.*, u.email, u.first_name, u.last_name
       FROM orders o JOIN users u ON o.user_id = u.user_id WHERE o.order_id = ?`,
      [orderId]
    );
    return rows[0];
  }

  // Used by the SPG IPN handler (which reports InvoiceNo, not our internal UUID)
  // and by the public invoice-status lookup endpoint required by the gateway.
  static async findByInvoiceNo(invoiceNo) {
    const [rows] = await db.query(
      `SELECT o.*, u.email, u.first_name, u.last_name
       FROM orders o JOIN users u ON o.user_id = u.user_id WHERE o.invoice_no = ?`,
      [invoiceNo]
    );
    return rows[0];
  }

  static async getItems(orderId) {
    const [rows] = await db.query(
      `SELECT oi.*, p.product_name, p.images
       FROM order_items oi JOIN products p ON oi.product_id = p.product_id WHERE oi.order_id = ?`,
      [orderId]
    );
    return rows;
  }

  static async findAll({ page = 1, limit = 20, status, vendorId } = {}) {
    const _page   = parseInt(page,  10) || 1;
    const _limit  = parseInt(limit, 10) || 20;
    const offset  = (_page - 1) * _limit;
    const conditions = [], values = [];
    if (status)   { conditions.push('o.status = ?');    values.push(status); }
    if (vendorId) { conditions.push('o.vendor_id = ?'); values.push(parseInt(vendorId,10)); }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await db.query(
      `SELECT o.*, u.email, u.first_name, u.last_name FROM orders o JOIN users u ON o.user_id = u.user_id ${where} ORDER BY o.created_at DESC LIMIT ? OFFSET ?`,
      [...values, _limit, offset]
    );
    const [cnt] = await db.query(`SELECT COUNT(*) AS total FROM orders o ${where}`, values);
    return { data: rows, pagination: { total: cnt[0].total, page: _page, limit: _limit, pages: Math.ceil(cnt[0].total / _limit) } };
  }
}
module.exports = Order;
