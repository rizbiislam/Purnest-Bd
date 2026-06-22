USE test_e_purenest_db;

INSERT IGNORE INTO roles (role_name, permissions) VALUES
  ('admin',    '{"all": true}'),
  ('shop',     '{"products": "rw", "orders": "rw"}'),
  ('customer', '{"products": "r"}');

INSERT IGNORE INTO vendors (vendor_id, vendor_name, contact_email) VALUES
  (1, 'PureNest Main', 'info@purenest.com');

-- Admin user: admin@purenest.com / admin123
-- (hash regenerated -- the original placeholder hash here did not actually
-- match "admin123", so the documented default admin login never worked)
INSERT IGNORE INTO users (email, password_hash, role_id, vendor_id, first_name, last_name) VALUES
  ('admin@purenest.com',
   '$2a$12$PP409ZSCKxVCLf49mzlP6uv0Qj.B94tua5IN5GQbjtxwKPQqyHufq',
   1, 1, 'Admin', 'User');

INSERT IGNORE INTO categories (category_id, category_name) VALUES
  (1, 'Dry Fruits'), (2, 'Seeds'), (3, 'Spices');

-- Sample products (INSERT IGNORE so re-runs are safe)
INSERT IGNORE INTO products (product_id, vendor_id, category_id, product_name, description, price, stock_quantity, images) VALUES
  (UUID(), 1, 1, 'Organic Almonds',   'Premium California almonds, rich in vitamin E',          12.99, 100, '[]'),
  (UUID(), 1, 1, 'Cashew Nuts',        'Buttery whole cashews, lightly oven-roasted',            15.49,  80, '[]'),
  (UUID(), 1, 1, 'Walnuts',            'Heart-healthy halved walnuts',                           10.99,  60, '[]'),
  (UUID(), 1, 1, 'Pistachios',         'Roasted salted pistachios, high in protein',             18.49,  70, '[]'),
  (UUID(), 1, 1, 'Dried Apricots',     'Sun-dried apricots, no added sugar',                      9.99,  90, '[]'),
  (UUID(), 1, 1, 'Dried Cranberries',  'Sweetened dried cranberries for salads & trail mix',     8.49, 110, '[]'),
  (UUID(), 1, 2, 'Chia Seeds',         'Organic black chia seeds, high in omega-3',               8.99, 120, '[]'),
  (UUID(), 1, 2, 'Flax Seeds',         'Cold-milled brown flax seeds',                            6.49, 150, '[]'),
  (UUID(), 1, 2, 'Pumpkin Seeds',      'Raw hulled pumpkin seeds, rich in magnesium',             7.99, 130, '[]'),
  (UUID(), 1, 3, 'Cinnamon Sticks',    'Ceylon cinnamon sticks, 100% pure',                       5.99, 200, '[]'),
  (UUID(), 1, 3, 'Turmeric Powder',    'Organic ground turmeric, 3%+ curcumin',                   7.99,  90, '[]'),
  (UUID(), 1, 3, 'Black Pepper',       'Whole Malabar black peppercorns',                         6.99, 160, '[]');

-- Demo voucher
INSERT IGNORE INTO vouchers (code, discount_type, discount_value, min_order_amount, max_uses) VALUES
  ('WELCOME10', 'percentage', 10.00, 20.00, 100);
