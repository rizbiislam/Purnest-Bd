require('dotenv').config();
const fs    = require('fs');
const path  = require('path');
const mysql = require('mysql2/promise');
const env   = require('../config/validation');
const logger = require('../logger');

async function runSQLFile(connection, filename) {
  const sql = fs.readFileSync(path.join(__dirname, filename), 'utf8');
  try {
    await connection.query(sql);
    logger.info(`✔  ${filename}`);
  } catch (err) {
    logger.error(`✘  ${filename}: ${err.message}`);
    throw err;
  }
}

async function setup() {
  // Connect without a database first so DDL can CREATE DATABASE
  const connection = await mysql.createConnection({
    host:               env.DB_HOST,
    user:               env.DB_USER,
    password:           env.DB_PASS,
    multipleStatements: true
  });
  try {
    await runSQLFile(connection, 'ddl.sql');
    await runSQLFile(connection, 'dml.sql');
    await runSQLFile(connection, 'dql.sql');
    logger.info('Database setup complete ✅');
  } catch (err) {
    logger.error('Setup failed:', err.message);
    process.exit(1);
  } finally {
    await connection.end();
  }
}

setup();
