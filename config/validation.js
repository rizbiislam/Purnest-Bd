const { cleanEnv, str, num, bool, url } = require('envalid');

module.exports = cleanEnv(process.env, {
  PORT:                 num({ default: 3000 }),
  APP_URL:              url({ default: 'http://localhost:3000' }),
  NODE_ENV:             str({ choices: ['development', 'production', 'test'], default: 'development' }),
  DB_HOST:              str({ default: 'localhost' }),
  DB_USER:              str({ default: 'admin' }),
  DB_PASS:              str({ default: '' }),
  DB_NAME:              str({ default: 'test_e_purenest_db' }),
  JWT_SECRET:           str({ desc: 'JWT secret – min 32 chars' }),
  CSRF_SECRET:          str({ default: '' }),
  SESSION_SECRET:       str({ desc: 'Session secret – min 32 chars' }),
  SMTP_HOST:            str({ default: '' }),
  SMTP_PORT:            num({ default: 587 }),
  SMTP_USER:            str({ default: '' }),
  SMTP_PASS:            str({ default: '' }),
  EMAIL_FROM:           str({ default: 'noreply@purenest.com' }),
  PAYMENT_MODE:         str({ choices: ['demo', 'stripe', 'spg'], default: 'demo' }),
  STRIPE_SECRET_KEY:    str({ default: '' }),
  STRIPE_PUBLISHABLE_KEY: str({ default: '' }),
  STRIPE_WEBHOOK_SECRET: str({ default: '' }),
  SPG_BASE_URL:         str({ default: '' }),
  SPG_ACCOUNT_NO:       str({ default: '' }),
  SPG_API_KEY:          str({ default: '' }),
  // --- SPG integration (added) ---
  // Auth scheme/format is NOT confirmed by the provider doc excerpt we were given;
  // 'Bearer' is the most common default for an Authorization header. Confirm with
  // the gateway provider and adjust SPG_AUTH_SCHEME if it's e.g. a raw key or Basic.
  SPG_AUTH_SCHEME:      str({ default: 'Bearer' }),
  SPG_TRAN_MODE:        str({ default: 'TRN' }),
  // Heading "3.2 Redirect to Gateway" did not give a literal path in the doc
  // excerpt we received — confirm the exact redirect endpoint with the provider.
  SPG_REDIRECT_PATH:    str({ default: '/api/v3/RedirectToGateway' }),
  SPG_IPN_USERNAME:     str({ default: '' }),
  SPG_IPN_PASSWORD:     str({ default: '' }),
  // Shared secret we invent ourselves to protect the public invoice-lookup
  // endpoint the gateway's support team needs (doc section "Requirements From You").
  SPG_LOOKUP_SECRET:    str({ default: '' }),
  // Optional JSON array to override the default single full-amount leg, e.g.
  // '[{"account":"...","amount":500,"tranMode":"TRN"},{"account":"...","amount":1000,"tranMode":"ACHL"}]'
  // Leave blank unless your merchant agreement requires a split settlement.
  SPG_CREDIT_LEGS:      str({ default: '' }),
  GOOGLE_CLIENT_ID:     str({ default: '' }),
  GOOGLE_CLIENT_SECRET: str({ default: '' }),
  WEBHOOK_IPS:          str({ default: '127.0.0.1,::1' }),
  TEST_MODE:            bool({ default: true })
});
