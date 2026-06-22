require('dotenv').config();
const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');
const logger = require('../logger');

const PRODUCTS = [
  ['Organic Almonds',   'Premium California almonds, rich in vitamin E',          12.99, 100, 1],
  ['Cashew Nuts',       'Buttery whole cashews, lightly oven-roasted',            15.49,  80, 1],
  ['Walnuts',           'Heart-healthy halved walnuts',                           10.99,  60, 1],
  ['Pistachios',        'Roasted salted pistachios, high in protein',             18.49,  70, 1],
  ['Dried Apricots',    'Sun-dried apricots, no added sugar',                      9.99,  90, 1],
  ['Dried Cranberries', 'Sweetened dried cranberries',                             8.49, 110, 1],
  ['Chia Seeds',        'Organic black chia seeds, high in omega-3',               8.99, 120, 2],
  ['Flax Seeds',        'Cold-milled brown flax seeds',                            6.49, 150, 2],
  ['Pumpkin Seeds',     'Raw hulled pumpkin seeds, rich in magnesium',             7.99, 130, 2],
  ['Cinnamon Sticks',   'Ceylon cinnamon sticks, 100% pure',                       5.99, 200, 3],
  ['Turmeric Powder',   'Organic ground turmeric, 3%+ curcumin',                   7.99,  90, 3],
  ['Black Pepper',      'Whole Malabar black peppercorns',                         6.99, 160, 3],
];

async function seed() {
  try {
    const [rows] = await db.query('SELECT COUNT(*) AS count FROM products');
    if (rows[0].count > 0) { logger.info('Already seeded'); process.exit(0); }
    for (const [name, desc, price, stock, catId] of PRODUCTS) {
      await db.query(
        'INSERT INTO products (product_id,vendor_id,category_id,product_name,description,price,stock_quantity,images) VALUES (?,1,?,?,?,?,?,?)',
        [uuidv4(), catId, name, desc, price, stock, JSON.stringify([])]
      );
    }
    logger.info(`Seeded ${PRODUCTS.length} products`);
  } catch (err) { logger.error('Seed error:', err.message); process.exit(1); }
  process.exit(0);
}
seed();
