const db = require('../config/database');

class Voucher {
  static async validate(code, totalAmount) {
    const [rows] = await db.query(`
      SELECT * FROM vouchers
      WHERE code = ? AND is_active = TRUE
        AND (expiry_date IS NULL OR expiry_date >= CURDATE())
        AND (max_uses IS NULL OR used_count < max_uses)
    `, [code]);
    if (!rows.length) return null;
    const v = rows[0];
    if (v.min_order_amount && totalAmount < v.min_order_amount) return null;
    return v;
  }
  static async use(voucherId) {
    await db.query('UPDATE vouchers SET used_count = used_count + 1 WHERE voucher_id = ?', [voucherId]);
  }
  static async create(data) {
    const [result] = await db.query(
      'INSERT INTO vouchers (code,discount_type,discount_value,min_order_amount,max_uses,expiry_date) VALUES (?,?,?,?,?,?)',
      [data.code, data.discount_type, data.discount_value, data.min_order_amount||0, data.max_uses||null, data.expiry_date||null]
    );
    return result.insertId;
  }
}
module.exports = Voucher;
