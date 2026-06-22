CREATE DATABASE IF NOT EXISTS test_e_purenest_db;
USE test_e_purenest_db;

CREATE TABLE IF NOT EXISTS roles (
  role_id   INT AUTO_INCREMENT PRIMARY KEY,
  role_name VARCHAR(50) UNIQUE NOT NULL,
  permissions JSON
);

CREATE TABLE IF NOT EXISTS vendors (
  vendor_id     INT AUTO_INCREMENT PRIMARY KEY,
  vendor_name   VARCHAR(100) NOT NULL,
  contact_email VARCHAR(100),
  contact_phone VARCHAR(20),
  address       TEXT,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
  user_id       INT AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255),
  google_id     VARCHAR(255) UNIQUE,
  role_id       INT,
  vendor_id     INT,
  first_name    VARCHAR(50),
  last_name     VARCHAR(50),
  phone         VARCHAR(20),
  address       TEXT,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (role_id)   REFERENCES roles(role_id),
  FOREIGN KEY (vendor_id) REFERENCES vendors(vendor_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS categories (
  category_id   INT AUTO_INCREMENT PRIMARY KEY,
  category_name VARCHAR(50) UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  product_id     CHAR(36) PRIMARY KEY,
  vendor_id      INT NOT NULL,
  category_id    INT,
  product_name   VARCHAR(255) NOT NULL,
  description    TEXT,
  price          DECIMAL(10,2) NOT NULL,
  stock_quantity INT NOT NULL DEFAULT 0,
  images         JSON,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (vendor_id)   REFERENCES vendors(vendor_id),
  FOREIGN KEY (category_id) REFERENCES categories(category_id)
);

CREATE TABLE IF NOT EXISTS cart_items (
  cart_item_id INT AUTO_INCREMENT PRIMARY KEY,
  cart_id      CHAR(36) NOT NULL,
  user_id      INT NULL,
  product_id   CHAR(36) NOT NULL,
  quantity     INT NOT NULL DEFAULT 1,
  added_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(product_id),
  INDEX idx_cart_id (cart_id),
  INDEX idx_user_id (user_id)
);

CREATE TABLE IF NOT EXISTS vouchers (
  voucher_id         INT AUTO_INCREMENT PRIMARY KEY,
  code               VARCHAR(50) UNIQUE NOT NULL,
  discount_type      ENUM('percentage','fixed','free_shipping') NOT NULL,
  discount_value     DECIMAL(10,2) NOT NULL,
  min_order_amount   DECIMAL(10,2) DEFAULT 0,
  max_uses           INT DEFAULT 1,
  used_count         INT DEFAULT 0,
  expiry_date        DATE,
  is_active          BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS orders (
  order_id         CHAR(36) PRIMARY KEY,
  user_id          INT NOT NULL,
  vendor_id        INT NOT NULL,
  invoice_no       VARCHAR(50) UNIQUE,
  total_amount     DECIMAL(10,2) NOT NULL,
  discount_amount  DECIMAL(10,2) DEFAULT 0,
  voucher_code     VARCHAR(50),
  payment_method   VARCHAR(50),
  shipping_address TEXT,
  status           ENUM('pending','processing','shipped','delivered','cancelled') DEFAULT 'pending',
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id)   REFERENCES users(user_id),
  FOREIGN KEY (vendor_id) REFERENCES vendors(vendor_id),
  INDEX idx_orders_user    (user_id),
  INDEX idx_orders_vendor  (vendor_id),
  INDEX idx_orders_status  (status),
  INDEX idx_orders_created (created_at)
);

CREATE TABLE IF NOT EXISTS order_items (
  order_item_id INT AUTO_INCREMENT PRIMARY KEY,
  order_id      CHAR(36) NOT NULL,
  product_id    CHAR(36) NOT NULL,
  quantity      INT NOT NULL,
  price         DECIMAL(10,2) NOT NULL,
  FOREIGN KEY (order_id)   REFERENCES orders(order_id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(product_id)
);

CREATE TABLE IF NOT EXISTS payments (
  payment_id       INT AUTO_INCREMENT PRIMARY KEY,
  order_id         CHAR(36) NOT NULL,
  amount           DECIMAL(10,2) NOT NULL,
  payment_method   VARCHAR(50),
  status           ENUM('pending','completed','failed','refunded') DEFAULT 'pending',
  transaction_id   VARCHAR(255),
  gateway_token    VARCHAR(255),
  gateway_response JSON,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(order_id),
  INDEX idx_payments_token (gateway_token)
);

CREATE TABLE IF NOT EXISTS cstock_logs (
  log_id          INT AUTO_INCREMENT PRIMARY KEY,
  product_id      CHAR(36) NOT NULL,
  quantity_change INT NOT NULL,
  reason          VARCHAR(255),
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(product_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  audit_id   INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT,
  action     VARCHAR(255),
  ip_address VARCHAR(45),
  user_agent TEXT,
  details    JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL
);
