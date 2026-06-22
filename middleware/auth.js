const jwt = require('jsonwebtoken');
const env = require('../config/validation');
const db  = require('../config/database');
const logger = require('../logger');

const verifyToken = (req, res, next) => {
  const token = req.cookies?.token || req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Unauthorized: no token' });
  try {
    req.user = jwt.verify(token, env.JWT_SECRET);
    next();
  } catch (err) {
    logger.warn(`JWT failed: ${err.message}`);
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

const requireRole = (allowedRoles) => async (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  const [rows] = await db.query(
    'SELECT r.role_name FROM users u JOIN roles r ON u.role_id = r.role_id WHERE u.user_id = ?',
    [req.user.userId]
  );
  if (!rows.length || !allowedRoles.includes(rows[0].role_name)) {
    return res.status(403).json({ error: 'Forbidden: insufficient role' });
  }
  req.user.role = rows[0].role_name;
  next();
};

const scopeVendor = async (req, res, next) => {
  if (req.user?.role === 'shop') {
    const [rows] = await db.query('SELECT vendor_id FROM users WHERE user_id = ?', [req.user.userId]);
    if (!rows.length || !rows[0].vendor_id)
      return res.status(403).json({ error: 'No vendor assigned to shop user' });
    req.vendorId = rows[0].vendor_id;
  } else if (req.user?.role === 'admin') {
    // Admin may manage any vendor's shop dashboard; pick vendor via ?vendorId=, default to vendor 1.
    req.vendorId = parseInt(req.query.vendorId, 10) || 1;
  }
  next();
};

module.exports = { verifyToken, requireRole, scopeVendor };
