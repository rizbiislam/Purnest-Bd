require('dotenv').config();
const env = require('./config/validation');
const express = require('express');
const session = require('express-session');
const passport = require('passport');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const path = require('path');
const cookieParser = require('cookie-parser');
const logger = require('./logger');
const { errorHandler } = require('./middleware/errorHandler');
const { requestLogger } = require('./middleware/requestLogger');

const app = express();

// ── Helmet (CSP relaxed in dev; tighten per-directive in prod) ──────────────
if (env.NODE_ENV === 'production') {
  app.use(helmet());
} else {
  // Development: disable CSP so fonts, CDN scripts and inline JS load freely
  app.use(helmet({ contentSecurityPolicy: false }));
}

app.use(compression());

// CORS – allow the APP_URL and same-origin (no Origin header)
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || origin === env.APP_URL) return cb(null, true);
    cb(new Error('Not allowed by CORS'));
  },
  credentials: true
}));

app.use(cookieParser());

// ── Rate limiting on API routes ──────────────────────────────────────────────
app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/health'
}));

app.use(requestLogger);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── Session (MemoryStore – fine for dev) ────────────────────────────────────
app.use(session({
  store: new session.MemoryStore(),
  secret: env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000
  }
}));

// ── Passport ─────────────────────────────────────────────────────────────────
require('./config/passport')(passport);
app.use(passport.initialize());
app.use(passport.session());

// ── Static files ─────────────────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

// ── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth',     require('./routes/auth'));
app.use('/api/admin',    require('./routes/admin'));
app.use('/api/shop',     require('./routes/shop'));
app.use('/api/products', require('./routes/products'));
app.use('/api/cart',     require('./routes/cart'));
app.use('/api/checkout', require('./routes/checkout'));
app.use('/api/payment',  require('./routes/payment'));
app.use('/api/orders',   require('./routes/orders'));

// ── Health ───────────────────────────────────────────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'OK', timestamp: new Date() }));

// ── Frontend page routes (SPA-style fallback per section) ────────────────────
const pub = (f) => (req, res) => res.sendFile(path.join(__dirname, 'public', f));
app.get('/',               pub('index.html'));
app.get('/login',          pub('customer/login.html'));
app.get('/register',       pub('customer/register.html'));
app.get('/products',       pub('products.html'));
app.get('/cart',           pub('cart.html'));
app.get('/account',        pub('customer/account.html'));
app.get('/orders',         pub('customer/orders.html'));
app.get('/checkout',       pub('checkout.html'));
app.get('/payment',        pub('payment.html'));
app.get('/payment-failed', pub('payment-failed.html'));
app.get('/order-success',  pub('order-success.html'));
app.get('/admin',          pub('admin/index.html'));
app.get('/admin/login',    pub('admin/login.html'));
app.get('/admin/products', pub('admin/products.html'));
app.get('/admin/orders',   pub('admin/orders.html'));
app.get('/admin/vendors',  pub('admin/vendors.html'));
app.get('/admin/users',    pub('admin/users.html'));
app.get('/shop',           pub('shop/index.html'));
app.get('/shop/login',     pub('shop/login.html'));
app.get('/shop/products',  pub('shop/products.html'));
app.get('/shop/orders',    pub('shop/orders.html'));

// ── Error handler ─────────────────────────────────────────────────────────────
app.use(errorHandler);

// ── Start ─────────────────────────────────────────────────────────────────────
const server = app.listen(env.PORT, () => {
  logger.info(`🚀 PureNest running on http://localhost:${env.PORT} [${env.NODE_ENV}]`);
});

const shutdown = () => {
  logger.info('Shutting down gracefully…');
  server.close(() => { logger.info('Server closed'); process.exit(0); });
};
process.on('SIGTERM', shutdown);
process.on('SIGINT',  shutdown);
