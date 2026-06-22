USE test_e_purenest_db;

CREATE OR REPLACE VIEW v_product_stock AS
SELECT product_id, product_name, stock_quantity,
  CASE WHEN stock_quantity <= 0 THEN 'out'
       WHEN stock_quantity < 10 THEN 'low'
       ELSE 'ok' END AS stock_status
FROM products;

CREATE OR REPLACE VIEW v_order_summary AS
SELECT o.order_id, o.total_amount, o.status, o.created_at,
       u.email, u.first_name, u.last_name
FROM orders o JOIN users u ON o.user_id = u.user_id;
