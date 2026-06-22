const db = require('../config/database');
const bcrypt = require('bcryptjs');

class User {
  static async findByEmail(email) {
    const [rows] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    return rows[0];
  }
  static async findByGoogleId(googleId) {
    const [rows] = await db.query('SELECT * FROM users WHERE google_id = ?', [googleId]);
    return rows[0];
  }
  static async findById(userId) {
    const [rows] = await db.query(
      'SELECT u.*, r.role_name FROM users u LEFT JOIN roles r ON u.role_id = r.role_id WHERE u.user_id = ?',
      [userId]
    );
    return rows[0];
  }
  static async create({ email, password, firstName, lastName, phone, roleId = 3 }) {
    const hashed = await bcrypt.hash(password, 12);
    const [result] = await db.query(
      'INSERT INTO users (email, password_hash, first_name, last_name, phone, role_id) VALUES (?, ?, ?, ?, ?, ?)',
      [email, hashed, firstName, lastName, phone, roleId]
    );
    return this.findById(result.insertId);
  }
  static async createFromGoogle(profile) {
    const email     = profile.emails[0].value;
    const firstName = profile.name.givenName  || '';
    const lastName  = profile.name.familyName || '';
    const [result]  = await db.query(
      'INSERT INTO users (email, google_id, first_name, last_name, role_id) VALUES (?, ?, ?, ?, 3)',
      [email, profile.id, firstName, lastName]
    );
    return this.findById(result.insertId);
  }
  static async updatePhone(userId, phone) {
    await db.query('UPDATE users SET phone = ? WHERE user_id = ?', [phone, userId]);
  }
  // Self-service profile edit. Partial update -- only touches fields the
  // caller actually provided, so the route can pass through whatever the
  // edit form sent without callers needing to fetch-merge first. Email is
  // deliberately not editable here: changing it has login/identity
  // implications (collisions, re-verification) that are out of scope for a
  // simple profile form.
  static async updateProfile(userId, { firstName, lastName, phone, address }) {
    const fields = [], values = [];
    if (firstName !== undefined) { fields.push('first_name = ?'); values.push(firstName); }
    if (lastName  !== undefined) { fields.push('last_name = ?');  values.push(lastName); }
    if (phone     !== undefined) { fields.push('phone = ?');      values.push(phone); }
    if (address   !== undefined) { fields.push('address = ?');    values.push(address); }
    if (!fields.length) return;
    values.push(userId);
    await db.query(`UPDATE users SET ${fields.join(', ')} WHERE user_id = ?`, values);
  }
  // Used for both "change password" (Google/email accounts with an existing
  // hash) and "set a password" (accounts created via Google sign-in, which
  // have no password_hash yet) -- the route decides which case applies.
  static async updatePassword(userId, newPassword) {
    const hashed = await bcrypt.hash(newPassword, 12);
    await db.query('UPDATE users SET password_hash = ? WHERE user_id = ?', [hashed, userId]);
  }
  static async updateRole(userId, roleId) {
    await db.query('UPDATE users SET role_id = ? WHERE user_id = ?', [roleId, userId]);
  }
  static async updateVendor(userId, vendorId) {
    await db.query('UPDATE users SET vendor_id = ? WHERE user_id = ?', [vendorId || null, userId]);
  }
  static async verifyPassword(email, password) {
    const user = await this.findByEmail(email);
    if (!user || !user.password_hash) return null;
    return (await bcrypt.compare(password, user.password_hash)) ? user : null;
  }
}
module.exports = User;
