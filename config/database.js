const mysql = require('mysql2/promise');
const env = require('./validation');
const logger = require('../logger');

const pool = mysql.createPool({
  host: env.DB_HOST,
  user: env.DB_USER,
  password: env.DB_PASS,
  database: env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

pool.getConnection()
  .then(conn => {
    logger.info('MySQL pool connected successfully');
    conn.release();
  })
  .catch(err => {
    logger.error('MySQL pool connection failed:', err.message);
  });

module.exports = pool;
