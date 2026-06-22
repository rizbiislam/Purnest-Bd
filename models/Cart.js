const db = require('../config/database');

class Cart {
  static async getCart(cartId, userId = null) {
    let sql, params;
    if (userId) {
      sql    = `SELECT ci.*, p.product_name, p.price, p.images, p.stock_quantity
                FROM cart_items ci JOIN products p ON ci.product_id = p.product_id
                WHERE ci.user_id = ? OR ci.cart_id = ?`;
      params = [userId, cartId];
    } else {
      sql    = `SELECT ci.*, p.product_name, p.price, p.images, p.stock_quantity
                FROM cart_items ci JOIN products p ON ci.product_id = p.product_id
                WHERE ci.cart_id = ?`;
      params = [cartId];
    }
    const [rows] = await db.query(sql, params);
    return rows.map(r => ({
      ...r,
      images: typeof r.images === 'string' ? JSON.parse(r.images) : (r.images || [])
    }));
  }

  static async addItem(cartId, productId, quantity, userId = null) {
    const [existing] = await db.query(
      'SELECT cart_item_id, quantity FROM cart_items WHERE cart_id = ? AND product_id = ?',
      [cartId, productId]
    );
    if (existing.length) {
      await db.query('UPDATE cart_items SET quantity = ? WHERE cart_item_id = ?',
        [existing[0].quantity + quantity, existing[0].cart_item_id]);
      return existing[0].cart_item_id;
    }
    const [result] = await db.query(
      'INSERT INTO cart_items (cart_id, user_id, product_id, quantity) VALUES (?, ?, ?, ?)',
      [cartId, userId, productId, quantity]
    );
    return result.insertId;
  }

  static async updateQuantity(cartItemId, quantity) {
    if (quantity <= 0) {
      await db.query('DELETE FROM cart_items WHERE cart_item_id = ?', [cartItemId]);
    } else {
      await db.query('UPDATE cart_items SET quantity = ? WHERE cart_item_id = ?', [quantity, cartItemId]);
    }
  }

  static async removeItem(cartItemId) {
    await db.query('DELETE FROM cart_items WHERE cart_item_id = ?', [cartItemId]);
  }

  static async clear(cartId) {
    await db.query('DELETE FROM cart_items WHERE cart_id = ?', [cartId]);
  }

  static async mergeGuestToUser(guestCartId, userId) {
    await db.query('UPDATE cart_items SET user_id = ? WHERE cart_id = ?', [userId, guestCartId]);
  }
}
module.exports = Cart;
