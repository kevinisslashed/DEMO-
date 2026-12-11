import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'store.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL,
      region TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      contact_channel TEXT NOT NULL,
      lead_time_days INTEGER NOT NULL DEFAULT 3,
      fulfillment_rate REAL NOT NULL DEFAULT 98.0,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      sku TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('Audio', 'Keyboards', 'Power', 'Accessories')),
      short_description TEXT NOT NULL,
      description TEXT NOT NULL,
      specs_json TEXT NOT NULL,
      variants_json TEXT NOT NULL,
      price_bdt INTEGER NOT NULL,
      compare_at_bdt INTEGER,
      cost_bdt INTEGER NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0,
      image_url TEXT NOT NULL DEFAULT '',
      supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
      featured INTEGER NOT NULL DEFAULT 1,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT UNIQUE NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      district TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      order_notes TEXT NOT NULL DEFAULT '',
      payment_method TEXT NOT NULL CHECK (payment_method IN ('bKash', 'Nagad', 'COD')),
      payment_status TEXT NOT NULL CHECK (payment_status IN ('unpaid', 'pending_verification', 'verified', 'failed')),
      payment_sender TEXT NOT NULL DEFAULT '',
      payment_trx_id TEXT NOT NULL DEFAULT '',
      subtotal_bdt INTEGER NOT NULL,
      delivery_fee_bdt INTEGER NOT NULL,
      total_bdt INTEGER NOT NULL,
      total_cost_bdt INTEGER NOT NULL,
      order_status TEXT NOT NULL CHECK (order_status IN ('pending', 'confirmed', 'dispatched', 'shipped', 'delivered', 'cancelled')),
      supplier_dispatch_ref TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      product_name TEXT NOT NULL,
      sku TEXT NOT NULL,
      variant TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price_bdt INTEGER NOT NULL,
      unit_cost_bdt INTEGER NOT NULL,
      supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS admin_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_orders_code_phone ON orders(order_code, customer_phone);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(order_status);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category, active);
  `);

  seedInitialData(db);
  dbInstance = db;
  return db;
}

function seedInitialData(db: DatabaseSync): void {
  const existingConfig = db.prepare('SELECT COUNT(*) as count FROM admin_config').get() as { count: number };
  if (existingConfig.count === 0) {
    const insertCfg = db.prepare('INSERT OR IGNORE INTO admin_config (key, value) VALUES (?, ?)');
    insertCfg.run('bkash_merchant', '01711-004820');
    insertCfg.run('nagad_merchant', '01819-004820');
  }

  const supplierCount = db.prepare('SELECT COUNT(*) as count FROM suppliers').get() as { count: number };
  if (supplierCount.count > 0) return;

  const now = new Date().toISOString();

  const insertSupplier = db.prepare(`
    INSERT INTO suppliers (
      name, code, region, contact_name, contact_channel,
      lead_time_days, fulfillment_rate, status, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const sup1 = insertSupplier.run(
    'Shenzhen Acoustic Labs',
    'SUP-SZ-01',
    'Shenzhen, CN -> Dhaka Air Hub',
    'Wei Chen',
    'WeChat / Portal API',
    3,
    99.1,
    'active',
    'Primary ANC audio OEM with pre-cleared Dhaka bonded stock.',
    now,
  ).lastInsertRowid as number;

  const sup2 = insertSupplier.run(
    'Keyworks CNC Precision',
    'SUP-HK-02',
    'Hong Kong, HK -> Dhaka Express',
    'Marcus Lam',
    'B2B Order Webhook',
    4,
    98.4,
    'active',
    'Custom aluminum keyboard chassis & PBT keycap fulfillment.',
    now,
  ).lastInsertRowid as number;

  const sup3 = insertSupplier.run(
    'Dhaka Direct Tech Hub',
    'SUP-DHK-03',
    'Banani, Dhaka, BD',
    'Tariq Hasan',
    'Local Courier & WhatsApp',
    1,
    99.6,
    'active',
    'Same-day Dhaka staging warehouse for GaN power & Qi2 stock.',
    now,
  ).lastInsertRowid as number;

  const insertProduct = db.prepare(`
    INSERT INTO products (
      slug, sku, name, category, short_description, description,
      specs_json, variants_json, price_bdt, compare_at_bdt, cost_bdt,
      stock, image_url, supplier_id, featured, active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const p1 = insertProduct.run(
    'vektor-studio-anc-01',
    'VKT-AUD-001',
    'Studio ANC-01 Wireless Headphones',
    'Audio',
    '45dB hybrid active noise cancellation with CNC brushed aluminum yokes and 60-hour battery.',
    'Engineered for uninterrupted focus across Dhaka commutes and studio sessions. Custom 40mm beryllium-coated drivers deliver balanced reference acoustics, paired with memory-protein ear cushions and dual-device Bluetooth 5.4 multipoint.',
    JSON.stringify([
      { label: 'Drivers', value: '40mm Dynamic Beryllium' },
      { label: 'Noise Cancellation', value: '45dB Hybrid ANC + Transparency' },
      { label: 'Battery Life', value: '60 Hours (USB-C Fast Charge)' },
      { label: 'Connectivity', value: 'Bluetooth 5.4 / USB-C Lossless' },
      { label: 'Weight', value: '264g Anodized Aluminum' },
    ]),
    JSON.stringify(['Matte Obsidian', 'Brushed Titanium']),
    8450,
    9600,
    5400,
    24,
    '/src/assets/images/product_anc_headphones_1796979843793.jpg',
    sup1,
    1,
    1,
    now,
  ).lastInsertRowid as number;

  const p2 = insertProduct.run(
    'vektor-k75-cnc-keyboard',
    'VKT-KEY-002',
    'K75 Pro CNC Mechanical Keyboard',
    'Keyboards',
    '75% gasket-mounted anodized aluminum chassis, hot-swappable tactile switches, tri-mode wireless.',
    'Machined from solid 6063 aluminum with internal Poron acoustic dampening. Ships with factory-lubed linear switches, dye-sub PBT monochrome keycaps, and seamless switching across macOS, Windows, and Linux.',
    JSON.stringify([
      { label: 'Chassis', value: '6063 CNC Anodized Aluminum' },
      { label: 'Layout', value: '75% Compact (82 Keys)' },
      { label: 'Mounting', value: 'Silicone Gasket + Poron Foam' },
      { label: 'Battery', value: '4000mAh Tri-Mode Wireless' },
      { label: 'Keycaps', value: '1.5mm Double-Shot PBT' },
    ]),
    JSON.stringify(['Slate / Chalk PBT', 'Obsidian Dark']),
    11200,
    12500,
    7300,
    14,
    '/src/assets/images/product_mech_keyboard_1796979846024.jpg',
    sup2,
    1,
    1,
    now,
  ).lastInsertRowid as number;

  const p3 = insertProduct.run(
    'vektor-volt-140w-gan',
    'VKT-PWR-003',
    'Volt 140W GaN Desktop Station',
    'Power',
    '5-port PD 3.1 Gallium Nitride power hub in brushed alloy with dynamic thermal load balancing.',
    'Replace bulky laptop bricks with one cool-running desktop power unit. Capable of charging a MacBook Pro 16" at full 140W PD 3.1 alongside phones, tablets, and wireless audio simultaneously with surge protection tuned for local voltage.',
    JSON.stringify([
      { label: 'Max Output', value: '140W PD 3.1 Total' },
      { label: 'Ports', value: '4x USB-C + 1x USB-A' },
      { label: 'Architecture', value: 'Navitas GaN II High-Efficiency' },
      { label: 'Input Range', value: '100V–240V (Surge Protected)' },
      { label: 'Enclosure', value: 'Brushed Titanium Alloy' },
    ]),
    JSON.stringify(['Brushed Titanium', 'Anodized Charcoal']),
    4650,
    5200,
    2850,
    38,
    '/src/assets/images/product_gan_charger_1796979845121.jpg',
    sup3,
    1,
    1,
    now,
  ).lastInsertRowid as number;

  const p4 = insertProduct.run(
    'vektor-pulse-buds-anc',
    'VKT-AUD-004',
    'Pulse Buds Titanium ANC',
    'Audio',
    'Pocket aluminum charging case, LDAC hi-res audio, and 6-mic wind-cut call clarity.',
    'Built for crisp voice calls and studio clarity on the move. Features an aerospace-grade milled aluminum charging cradle, IPX5 sweat resistance, and low-latency mode for mobile gaming and video editing.',
    JSON.stringify([
      { label: 'Codecs', value: 'LDAC / AAC / SBC' },
      { label: 'Microphones', value: '6-Mic AI Wind Reduction' },
      { label: 'Playtime', value: '8h Buds + 28h Aluminum Case' },
      { label: 'Protection', value: 'IPX5 Water Resistant' },
      { label: 'Charging', value: 'USB-C & Qi Wireless' },
    ]),
    JSON.stringify(['Matte Charcoal']),
    3950,
    4500,
    2350,
    42,
    '/src/assets/images/product_earbuds_pro_1796979846077.jpg',
    sup1,
    1,
    1,
    now,
  ).lastInsertRowid as number;

  const p5 = insertProduct.run(
    'vektor-magcore-10k-qi2',
    'VKT-PWR-005',
    'MagCore 10K Qi2 Power Bank',
    'Power',
    'Ultra-thin 11mm CNC aluminum 10,000mAh magnetic wireless battery pack with 30W USB-C.',
    'Snaps securely onto Qi2 and MagSafe devices with N52 neodymium magnets while staying pocket-slim. Integrated graphene heat spreader keeps temperatures low during 15W magnetic fast charging.',
    JSON.stringify([
      { label: 'Capacity', value: '10,000mAh High-Density Li-Poly' },
      { label: 'Wireless Output', value: '15W Certified Qi2 Magnetic' },
      { label: 'Wired Output', value: '30W USB-C Bi-Directional PD' },
      { label: 'Thickness', value: '11.4mm Milled Aluminum' },
      { label: 'Indicators', value: '4-LED Precision Battery Array' },
    ]),
    JSON.stringify(['Natural Titanium', 'Obsidian Gray']),
    3490,
    3990,
    2100,
    31,
    '/src/assets/images/product_mag_powerbank_1796979846057.jpg',
    sup3,
    1,
    1,
    now,
  ).lastInsertRowid as number;

  // Seed 4 realistic historical Bangladesh orders across bKash, Nagad, and COD
  const insertOrder = db.prepare(`
    INSERT INTO orders (
      order_code, customer_name, customer_phone, district, delivery_address,
      order_notes, payment_method, payment_status, payment_sender, payment_trx_id,
      subtotal_bdt, delivery_fee_bdt, total_bdt, total_cost_bdt,
      order_status, supplier_dispatch_ref, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertOrderItem = db.prepare(`
    INSERT INTO order_items (
      order_id, product_id, product_name, sku, variant,
      quantity, unit_price_bdt, unit_cost_bdt, supplier_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const d1 = new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString();
  const o1 = insertOrder.run(
    'VKT-1038',
    'Rafiqul Islam',
    '01712884410',
    'Dhaka',
    'House 18, Road 11, Banani, Dhaka 1213',
    'Call 15 mins before arrival.',
    'bKash',
    'verified',
    '01712884410',
    'BL94K82MX1',
    8450,
    0,
    8450,
    5400,
    'delivered',
    'SZ-AIR-88412',
    d1,
    d1,
  ).lastInsertRowid as number;
  insertOrderItem.run(o1, p1, 'Studio ANC-01 Wireless Headphones', 'VKT-AUD-001', 'Matte Obsidian', 1, 8450, 5400, sup1);

  const d2 = new Date(Date.now() - 1000 * 60 * 60 * 22).toISOString();
  const o2 = insertOrder.run(
    'VKT-1039',
    'Nusrat Jahan',
    '01845992103',
    'Chattogram',
    'Flat 4B, Nasirabad Housing Society, Chattogram',
    '',
    'Nagad',
    'pending_verification',
    '01845992103',
    '7192845501',
    4650,
    120,
    4770,
    2850,
    'pending',
    '',
    d2,
    d2,
  ).lastInsertRowid as number;
  insertOrderItem.run(o2, p3, 'Volt 140W GaN Desktop Station', 'VKT-PWR-003', 'Brushed Titanium', 1, 4650, 2850, sup3);

  const d3 = new Date(Date.now() - 1000 * 60 * 60 * 10).toISOString();
  const o3 = insertOrder.run(
    'VKT-1040',
    'Tanvir Ahmed',
    '01911334455',
    'Dhaka',
    'Apt 7A, Dhanmondi 27, Dhaka 1209',
    'Deliver after 4 PM.',
    'COD',
    'unpaid',
    '',
    '',
    11200,
    0,
    11200,
    7300,
    'dispatched',
    'HK-EXP-44901',
    d3,
    d3,
  ).lastInsertRowid as number;
  insertOrderItem.run(o3, p2, 'K75 Pro CNC Mechanical Keyboard', 'VKT-KEY-002', 'Slate / Chalk PBT', 1, 11200, 7300, sup2);

  const d4 = new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString();
  const o4 = insertOrder.run(
    'VKT-1041',
    'Farhana Kabir',
    '01678221190',
    'Sylhet',
    'Zindabazar Main Road, Block C, Sylhet',
    '',
    'bKash',
    'verified',
    '01678221190',
    'CK21P90ZT4',
    7440,
    0,
    7440,
    4450,
    'confirmed',
    'DHK-HUB-119',
    d4,
    d4,
  ).lastInsertRowid as number;
  insertOrderItem.run(o4, p4, 'Pulse Buds Titanium ANC', 'VKT-AUD-004', 'Matte Charcoal', 1, 3950, 2350, sup1);
  insertOrderItem.run(o4, p5, 'MagCore 10K Qi2 Power Bank', 'VKT-PWR-005', 'Natural Titanium', 1, 3490, 2100, sup3);
}
