const db = require('../config/database');

class Payment {
  // gatewayToken is optional and only used by token-based gateways (e.g. SPG),
  // where it's known at creation time. For gateways where the token only comes
  // back after the initial create call (SPG's CreatePaymentRequest response),
  // leave it null here and call setGatewayToken() once the gateway responds.
  static async create({ orderId, amount, paymentMethod, transactionId = null, gatewayToken = null }) {
    const [result] = await db.query(
      "INSERT INTO payments (order_id,amount,payment_method,transaction_id,gateway_token,status) VALUES (?,?,?,?,?,'pending')",
      [orderId, amount, paymentMethod, transactionId, gatewayToken]
    );
    return result.insertId;
  }

  static async updateStatus(paymentId, status, transactionId = null, gatewayResponse = null) {
    const updates = ['status = ?'], values = [status];
    if (transactionId)   { updates.push('transaction_id = ?');   values.push(transactionId); }
    if (gatewayResponse) { updates.push('gateway_response = ?'); values.push(JSON.stringify(gatewayResponse)); }
    values.push(paymentId);
    await db.query(`UPDATE payments SET ${updates.join(', ')} WHERE payment_id = ?`, values);
  }

  // Called right after SPG's CreatePaymentRequest returns a Token, so later
  // steps (callback redirect, IPN) can correlate back to this payment row.
  static async setGatewayToken(paymentId, token) {
    await db.query('UPDATE payments SET gateway_token = ? WHERE payment_id = ?', [token, paymentId]);
  }

  static async findByOrder(orderId) {
    const [rows] = await db.query('SELECT * FROM payments WHERE order_id = ?', [orderId]);
    return rows[0];
  }

  // Primary correlation path for the SPG redirect callback (3.3) and a fallback
  // path for the IPN (3.5), since both can supply the gateway Token.
  static async findByToken(token) {
    const [rows] = await db.query('SELECT * FROM payments WHERE gateway_token = ?', [token]);
    return rows[0];
  }
}
module.exports = Payment;
