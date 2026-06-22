const nodemailer = require('nodemailer');
const env = require('../config/validation');
const logger = require('../logger');

let transporter = null;
if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST, port: env.SMTP_PORT, secure: false,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS }
  });
}

exports.sendOrderConfirmation = async (email, orderId) => {
  if (!transporter) { logger.warn('Email not configured – skipping confirmation'); return; }
  try {
    await transporter.sendMail({
      from: env.EMAIL_FROM, to: email,
      subject: `Order #${orderId.slice(0,8)} confirmed – PureNest`,
      html: `<h2>Thank you for your order!</h2><p>Order ID: <strong>${orderId}</strong></p><p>We'll update you when it ships.</p>`
    });
  } catch (err) {
    logger.error(`Email error: ${err.message}`);
  }
};
