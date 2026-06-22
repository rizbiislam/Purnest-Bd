const env = require('../config/validation');
const logger = require('../logger');
const whitelist = env.WEBHOOK_IPS.split(',').map(ip => ip.trim());

const ipWhitelist = (req, res, next) => {
  const clientIp = req.ip || req.connection.remoteAddress;
  if (env.TEST_MODE || whitelist.includes(clientIp) || whitelist.includes('*')) return next();
  logger.warn(`Blocked webhook from IP: ${clientIp}`);
  res.status(403).json({ error: 'Forbidden' });
};
module.exports = ipWhitelist;
