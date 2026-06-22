const express  = require('express');
const router   = express.Router();
const passport = require('passport');
const jwt      = require('jsonwebtoken');
const bcrypt   = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const User     = require('../models/User');
const Cart     = require('../models/Cart');
const env      = require('../config/validation');
const { verifyToken } = require('../middleware/auth');
const logger   = require('../logger');

const issueToken = (res, userId) => {
  const token = jwt.sign({ userId }, env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie('token', token, {
    httpOnly: true,
    secure:   env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge:   7 * 24 * 60 * 60 * 1000
  });
  return token;
};

// POST /api/auth/register
router.post('/register', [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 6 }),
  body('firstName').optional().trim(),
  body('lastName').optional().trim(),
  body('phone').optional().trim()
], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try {
    const { email, password, firstName, lastName, phone } = req.body;
    if (await User.findByEmail(email)) return res.status(400).json({ error: 'Email already registered' });
    const user = await User.create({ email, password, firstName, lastName, phone, roleId: 3 });
    issueToken(res, user.user_id);
    // Merge guest cart if present
    const guestCartId = req.cookies?.cartId;
    if (guestCartId) await Cart.mergeGuestToUser(guestCartId, user.user_id);
    res.status(201).json({ message: 'Registration successful', user: { id: user.user_id, email, role: 'customer' } });
  } catch (err) { next(err); }
});

// POST /api/auth/login
router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty()
], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try {
    const user = await User.verifyPassword(req.body.email, req.body.password);
    if (!user) return res.status(401).json({ error: 'Invalid email or password' });
    issueToken(res, user.user_id);
    const guestCartId = req.cookies?.cartId;
    if (guestCartId) await Cart.mergeGuestToUser(guestCartId, user.user_id);
    res.json({ message: 'Login successful', user: { id: user.user_id, email: user.email, role: user.role_name } });
  } catch (err) { next(err); }
});

// GET /api/auth/me  – requires JWT
router.get('/me', verifyToken, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user: {
      id: user.user_id, email: user.email, role: user.role_name,
      firstName: user.first_name, lastName: user.last_name,
      phone: user.phone, address: user.address,
      hasPassword: !!user.password_hash
    } });
  } catch (err) { next(err); }
});

// POST /api/auth/complete-profile  – requires JWT
router.post('/complete-profile', verifyToken, [
  body('phone').notEmpty().trim()
], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try {
    await User.updatePhone(req.user.userId, req.body.phone);
    res.json({ message: 'Profile updated' });
  } catch (err) { next(err); }
});

// PUT /api/auth/profile  – requires JWT. Self-service edit of name/phone/address.
router.put('/profile', verifyToken, [
  body('firstName').optional().trim().isLength({ max: 50 }),
  body('lastName').optional().trim().isLength({ max: 50 }),
  body('phone').optional().trim().isLength({ max: 20 }),
  body('address').optional().trim().isLength({ max: 1000 })
], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try {
    const { firstName, lastName, phone, address } = req.body;
    await User.updateProfile(req.user.userId, { firstName, lastName, phone, address });
    res.json({ message: 'Profile updated' });
  } catch (err) { next(err); }
});

// PUT /api/auth/password  – requires JWT. Handles both "change password"
// (currentPassword required) and "set a password" for Google-only accounts
// that have no password_hash yet (currentPassword not required in that case).
router.put('/password', verifyToken, [
  body('newPassword').isLength({ min: 6 })
], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  try {
    const user = await User.findById(req.user.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.password_hash) {
      const ok = req.body.currentPassword && await bcrypt.compare(req.body.currentPassword, user.password_hash);
      if (!ok) return res.status(401).json({ error: 'Current password is incorrect' });
    }
    await User.updatePassword(req.user.userId, req.body.newPassword);
    res.json({ message: 'Password updated' });
  } catch (err) { next(err); }
});

// GET /api/auth/logout
router.get('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ message: 'Logged out' });
});

// Google OAuth
if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
  router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'] }));
  router.get('/google/callback',
    passport.authenticate('google', { failureRedirect: '/login' }),
    (req, res) => { issueToken(res, req.user.user_id); res.redirect('/'); }
  );
}

module.exports = router;
