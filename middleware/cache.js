const logger = require('../logger');
const cache = (keyPrefix, ttl = 300) => (req, res, next) => {
  logger.debug(`Cache passthrough: ${req.originalUrl}`);
  next();
};
const clearCache = async (pattern) => {
  logger.debug(`Cache clearCache no-op: ${pattern}`);
};
module.exports = { cache, clearCache };
