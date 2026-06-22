// SPG payment gateway integration.
//
// Flow (per provider docs):
//   3.1  POST  {SPG_BASE_URL}/api/v3/CreatePaymentRequest   -> { Token, ... }
//   3.2  GET-redirect the browser to the gateway using that Token (NOT an API call)
//   3.3  Gateway redirects back to our ResponseUrl with ?Token=...&Mode=...
//   3.4  POST  {SPG_BASE_URL}/api/v3/TransactionVerificationWithToken -> outcome
//   3.5  Gateway calls OUR IPN endpoint independently (handled in routes/payment.js)
//
// ASSUMPTIONS flagged for the merchant to confirm with the provider before going live
// (the doc excerpt we were given doesn't spell these out -- see inline comments):
//   - Authorization header scheme (SPG_AUTH_SCHEME, default 'Bearer')
//   - The literal redirect path (SPG_REDIRECT_PATH) for step 3.2
//   - Exact response field names from CreatePaymentRequest / VerifyTransaction
//     (we defensively check several plausible names and log the raw response)
const env    = require('../config/validation');
const logger = require('../logger');

function authHeader() {
  return `${env.SPG_AUTH_SCHEME} ${env.SPG_API_KEY}`;
}

// Builds the CreditInformations array. Defaults to ONE leg covering the full
// amount against SPG_ACCOUNT_NO. If SPG_CREDIT_LEGS is set (JSON array), it is
// used instead -- needed only if your merchant agreement requires a split
// settlement across multiple accounts/challan numbers (see doc note: each
// CrAccountOrChallanNo must be unique across legs).
function buildCreditInformations(totalAmount, onBehalf) {
  if (env.SPG_CREDIT_LEGS) {
    try {
      const legs = JSON.parse(env.SPG_CREDIT_LEGS);
      return legs.map((leg, i) => ({
        SerialNo: i + 1,
        CrAccountOrChallanNo: leg.account,
        CrAmount: leg.amount,
        TranMode: leg.tranMode || env.SPG_TRAN_MODE,
        Onbehalf: leg.onBehalf || onBehalf
      }));
    } catch (err) {
      logger.error(`SPG_CREDIT_LEGS is set but not valid JSON, falling back to single leg: ${err.message}`);
    }
  }
  return [{
    SerialNo: 1,
    CrAccountOrChallanNo: env.SPG_ACCOUNT_NO,
    CrAmount: totalAmount,
    TranMode: env.SPG_TRAN_MODE,
    Onbehalf: onBehalf
  }];
}

// step 3.1
async function createPaymentRequest({ invoiceNo, invoiceDate, totalAmount, customerName, customerContact, customerAddress, email }) {
  const payload = {
    InvoiceNo: invoiceNo,
    InvoiceDate: invoiceDate,
    RequestTotalAmount: totalAmount,
    CustomerName: customerName,
    CustomerContactNo: customerContact || '',
    CustomerAddress: customerAddress || '',
    Email: email || '',
    ResponseUrl: `${env.APP_URL}/api/payment/spg/callback`,
    // Default to 'N' (reject duplicate invoice/date) rather than the doc's
    // example 'Y' -- safer default since our invoice numbers are already
    // globally unique (see models/Order.js), so duplicates would indicate a bug.
    AllowDuplicateInvoiceNoDate: 'N',
    CreditInformations: buildCreditInformations(totalAmount, customerName)
  };

  const res = await fetch(`${env.SPG_BASE_URL}/api/v3/CreatePaymentRequest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: authHeader() },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  logger.info(`SPG CreatePaymentRequest [${res.status}] for ${invoiceNo}: ${JSON.stringify(data)}`);
  if (!res.ok) {
    throw new Error(`SPG CreatePaymentRequest failed (HTTP ${res.status}): ${data.Message || data.message || 'unknown error'}`);
  }
  // Field name for the token is not confirmed in the doc excerpt -- check the
  // common variants and surface a clear error if none match so this fails
  // loudly during integration testing rather than silently passing undefined.
  const token = data.Token || data.token || data.RequestToken;
  if (!token) {
    throw new Error(`SPG CreatePaymentRequest succeeded but no Token found in response: ${JSON.stringify(data)}`);
  }
  return { token, raw: data };
}

// step 3.2 -- not an API call, just the URL to redirect the browser to.
// Confirm SPG_REDIRECT_PATH with the provider; the doc heading only names the
// step ("RedirectToGateway"), not a literal path.
function buildRedirectUrl(token) {
  return `${env.SPG_BASE_URL}${env.SPG_REDIRECT_PATH}?Token=${encodeURIComponent(token)}`;
}

// step 3.4
async function verifyTransaction(token) {
  const res = await fetch(`${env.SPG_BASE_URL}/api/v3/TransactionVerificationWithToken`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: authHeader() },
    body: JSON.stringify({ Token: token })
  });
  const data = await res.json().catch(() => ({}));
  logger.info(`SPG TransactionVerificationWithToken [${res.status}] for token ${token}: ${JSON.stringify(data)}`);
  if (!res.ok) {
    return { success: false, transactionId: null, raw: data };
  }
  // Status/success field name is not confirmed either -- check common variants.
  // Treat anything not explicitly successful as failed (fail closed).
  const statusField = data.Status || data.status || data.TransactionStatus || '';
  const success = data.Success === true
    || /success|complete|approved/i.test(String(statusField));
  const transactionId = data.TransactionId || data.transactionId || data.TranId || null;
  return { success, transactionId, raw: data };
}

module.exports = { createPaymentRequest, buildRedirectUrl, verifyTransaction };
