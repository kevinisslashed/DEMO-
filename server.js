// server.ts
import "dotenv/config";
import express from "express";
import fs2 from "node:fs";
import path2 from "node:path";
import { createServer as createViteServer } from "vite";

// src/lib/commerce.ts
var FREE_SHIPPING_THRESHOLD_BDT = 5e3;
var DHAKA_DELIVERY_FEE_BDT = 60;
var OUTSIDE_DHAKA_DELIVERY_FEE_BDT = 120;
function normalizeBdPhone(raw) {
  const cleaned = raw.replace(/[\s\-()]/g, "");
  if (cleaned.startsWith("+880")) {
    return `0${cleaned.slice(4)}`;
  }
  if (cleaned.startsWith("880") && cleaned.length === 13) {
    return `0${cleaned.slice(3)}`;
  }
  return cleaned;
}
function validateBdPhone(raw) {
  const normalized = normalizeBdPhone(raw);
  return /^01[3-9]\d{8}$/.test(normalized);
}
function calculateDeliveryFee(district, subtotalBdt) {
  if (subtotalBdt <= 0) return 0;
  if (subtotalBdt >= FREE_SHIPPING_THRESHOLD_BDT) return 0;
  const normalized = district.trim().toLowerCase();
  if (normalized === "dhaka") {
    return DHAKA_DELIVERY_FEE_BDT;
  }
  return OUTSIDE_DHAKA_DELIVERY_FEE_BDT;
}
function calculateOrderTotals(items, district) {
  const subtotalBdt = items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.unitPriceBdt)) * Math.max(0, Math.round(item.quantity)),
    0
  );
  const totalCostBdt = items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.unitCostBdt)) * Math.max(0, Math.round(item.quantity)),
    0
  );
  const deliveryFeeBdt = calculateDeliveryFee(district, subtotalBdt);
  const totalBdt = subtotalBdt + deliveryFeeBdt;
  const estimatedProfitBdt = subtotalBdt - totalCostBdt;
  return {
    subtotalBdt,
    deliveryFeeBdt,
    totalBdt,
    totalCostBdt,
    estimatedProfitBdt
  };
}
function validatePaymentInput(method, senderNumber, trxId) {
  if (method === "COD") {
    return { valid: true };
  }
  if (!validateBdPhone(senderNumber)) {
    return {
      valid: false,
      error: `Enter a valid ${method} Bangladesh mobile number (e.g. 017XXXXXXXX).`
    };
  }
  const cleanTrx = trxId.trim().toUpperCase();
  if (!/^[A-Z0-9]{6,16}$/.test(cleanTrx)) {
    return {
      valid: false,
      error: `Enter a valid ${method} Transaction ID (6\u201316 letters or digits).`
    };
  }
  return { valid: true };
}
function calculateMarginPercent(priceBdt, costBdt) {
  if (priceBdt <= 0) return 0;
  return Math.round((priceBdt - costBdt) / priceBdt * 1e3) / 10;
}
var VALID_TRANSITIONS = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["dispatched", "shipped", "cancelled"],
  dispatched: ["shipped", "delivered", "cancelled"],
  shipped: ["delivered", "cancelled"],
  delivered: [],
  cancelled: []
};
function canTransitionOrderStatus(from, to) {
  if (from === to) return true;
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

// src/server/auth.ts
import crypto from "node:crypto";

// src/server/db.ts
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
var DATA_DIR = path.resolve(process.cwd(), "data");
var DB_PATH = path.join(DATA_DIR, "store.db");
var dbInstance = null;
function getDb() {
  if (dbInstance) return dbInstance;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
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
function seedInitialData(db) {
  const existingConfig = db.prepare("SELECT COUNT(*) as count FROM admin_config").get();
  if (existingConfig.count === 0) {
    const insertCfg = db.prepare("INSERT OR IGNORE INTO admin_config (key, value) VALUES (?, ?)");
    insertCfg.run("bkash_merchant", "01711-004820");
    insertCfg.run("nagad_merchant", "01819-004820");
  }
  const supplierCount = db.prepare("SELECT COUNT(*) as count FROM suppliers").get();
  if (supplierCount.count > 0) return;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const insertSupplier = db.prepare(`
    INSERT INTO suppliers (
      name, code, region, contact_name, contact_channel,
      lead_time_days, fulfillment_rate, status, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const sup1 = insertSupplier.run(
    "Shenzhen Acoustic Labs",
    "SUP-SZ-01",
    "Shenzhen, CN -> Dhaka Air Hub",
    "Wei Chen",
    "WeChat / Portal API",
    3,
    99.1,
    "active",
    "Primary ANC audio OEM with pre-cleared Dhaka bonded stock.",
    now
  ).lastInsertRowid;
  const sup2 = insertSupplier.run(
    "Keyworks CNC Precision",
    "SUP-HK-02",
    "Hong Kong, HK -> Dhaka Express",
    "Marcus Lam",
    "B2B Order Webhook",
    4,
    98.4,
    "active",
    "Custom aluminum keyboard chassis & PBT keycap fulfillment.",
    now
  ).lastInsertRowid;
  const sup3 = insertSupplier.run(
    "Dhaka Direct Tech Hub",
    "SUP-DHK-03",
    "Banani, Dhaka, BD",
    "Tariq Hasan",
    "Local Courier & WhatsApp",
    1,
    99.6,
    "active",
    "Same-day Dhaka staging warehouse for GaN power & Qi2 stock.",
    now
  ).lastInsertRowid;
  const insertProduct = db.prepare(`
    INSERT INTO products (
      slug, sku, name, category, short_description, description,
      specs_json, variants_json, price_bdt, compare_at_bdt, cost_bdt,
      stock, image_url, supplier_id, featured, active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const p1 = insertProduct.run(
    "vektor-studio-anc-01",
    "VKT-AUD-001",
    "Studio ANC-01 Wireless Headphones",
    "Audio",
    "45dB hybrid active noise cancellation with CNC brushed aluminum yokes and 60-hour battery.",
    "Engineered for uninterrupted focus across Dhaka commutes and studio sessions. Custom 40mm beryllium-coated drivers deliver balanced reference acoustics, paired with memory-protein ear cushions and dual-device Bluetooth 5.4 multipoint.",
    JSON.stringify([
      { label: "Drivers", value: "40mm Dynamic Beryllium" },
      { label: "Noise Cancellation", value: "45dB Hybrid ANC + Transparency" },
      { label: "Battery Life", value: "60 Hours (USB-C Fast Charge)" },
      { label: "Connectivity", value: "Bluetooth 5.4 / USB-C Lossless" },
      { label: "Weight", value: "264g Anodized Aluminum" }
    ]),
    JSON.stringify(["Matte Obsidian", "Brushed Titanium"]),
    8450,
    9600,
    5400,
    24,
    "/src/assets/images/product_anc_headphones_1796979843793.jpg",
    sup1,
    1,
    1,
    now
  ).lastInsertRowid;
  const p2 = insertProduct.run(
    "vektor-k75-cnc-keyboard",
    "VKT-KEY-002",
    "K75 Pro CNC Mechanical Keyboard",
    "Keyboards",
    "75% gasket-mounted anodized aluminum chassis, hot-swappable tactile switches, tri-mode wireless.",
    "Machined from solid 6063 aluminum with internal Poron acoustic dampening. Ships with factory-lubed linear switches, dye-sub PBT monochrome keycaps, and seamless switching across macOS, Windows, and Linux.",
    JSON.stringify([
      { label: "Chassis", value: "6063 CNC Anodized Aluminum" },
      { label: "Layout", value: "75% Compact (82 Keys)" },
      { label: "Mounting", value: "Silicone Gasket + Poron Foam" },
      { label: "Battery", value: "4000mAh Tri-Mode Wireless" },
      { label: "Keycaps", value: "1.5mm Double-Shot PBT" }
    ]),
    JSON.stringify(["Slate / Chalk PBT", "Obsidian Dark"]),
    11200,
    12500,
    7300,
    14,
    "/src/assets/images/product_mech_keyboard_1796979846024.jpg",
    sup2,
    1,
    1,
    now
  ).lastInsertRowid;
  const p3 = insertProduct.run(
    "vektor-volt-140w-gan",
    "VKT-PWR-003",
    "Volt 140W GaN Desktop Station",
    "Power",
    "5-port PD 3.1 Gallium Nitride power hub in brushed alloy with dynamic thermal load balancing.",
    'Replace bulky laptop bricks with one cool-running desktop power unit. Capable of charging a MacBook Pro 16" at full 140W PD 3.1 alongside phones, tablets, and wireless audio simultaneously with surge protection tuned for local voltage.',
    JSON.stringify([
      { label: "Max Output", value: "140W PD 3.1 Total" },
      { label: "Ports", value: "4x USB-C + 1x USB-A" },
      { label: "Architecture", value: "Navitas GaN II High-Efficiency" },
      { label: "Input Range", value: "100V\u2013240V (Surge Protected)" },
      { label: "Enclosure", value: "Brushed Titanium Alloy" }
    ]),
    JSON.stringify(["Brushed Titanium", "Anodized Charcoal"]),
    4650,
    5200,
    2850,
    38,
    "/src/assets/images/product_gan_charger_1796979845121.jpg",
    sup3,
    1,
    1,
    now
  ).lastInsertRowid;
  const p4 = insertProduct.run(
    "vektor-pulse-buds-anc",
    "VKT-AUD-004",
    "Pulse Buds Titanium ANC",
    "Audio",
    "Pocket aluminum charging case, LDAC hi-res audio, and 6-mic wind-cut call clarity.",
    "Built for crisp voice calls and studio clarity on the move. Features an aerospace-grade milled aluminum charging cradle, IPX5 sweat resistance, and low-latency mode for mobile gaming and video editing.",
    JSON.stringify([
      { label: "Codecs", value: "LDAC / AAC / SBC" },
      { label: "Microphones", value: "6-Mic AI Wind Reduction" },
      { label: "Playtime", value: "8h Buds + 28h Aluminum Case" },
      { label: "Protection", value: "IPX5 Water Resistant" },
      { label: "Charging", value: "USB-C & Qi Wireless" }
    ]),
    JSON.stringify(["Matte Charcoal"]),
    3950,
    4500,
    2350,
    42,
    "/src/assets/images/product_earbuds_pro_1796979846077.jpg",
    sup1,
    1,
    1,
    now
  ).lastInsertRowid;
  const p5 = insertProduct.run(
    "vektor-magcore-10k-qi2",
    "VKT-PWR-005",
    "MagCore 10K Qi2 Power Bank",
    "Power",
    "Ultra-thin 11mm CNC aluminum 10,000mAh magnetic wireless battery pack with 30W USB-C.",
    "Snaps securely onto Qi2 and MagSafe devices with N52 neodymium magnets while staying pocket-slim. Integrated graphene heat spreader keeps temperatures low during 15W magnetic fast charging.",
    JSON.stringify([
      { label: "Capacity", value: "10,000mAh High-Density Li-Poly" },
      { label: "Wireless Output", value: "15W Certified Qi2 Magnetic" },
      { label: "Wired Output", value: "30W USB-C Bi-Directional PD" },
      { label: "Thickness", value: "11.4mm Milled Aluminum" },
      { label: "Indicators", value: "4-LED Precision Battery Array" }
    ]),
    JSON.stringify(["Natural Titanium", "Obsidian Gray"]),
    3490,
    3990,
    2100,
    31,
    "/src/assets/images/product_mag_powerbank_1796979846057.jpg",
    sup3,
    1,
    1,
    now
  ).lastInsertRowid;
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
  const d1 = new Date(Date.now() - 1e3 * 60 * 60 * 48).toISOString();
  const o1 = insertOrder.run(
    "VKT-1038",
    "Rafiqul Islam",
    "01712884410",
    "Dhaka",
    "House 18, Road 11, Banani, Dhaka 1213",
    "Call 15 mins before arrival.",
    "bKash",
    "verified",
    "01712884410",
    "BL94K82MX1",
    8450,
    0,
    8450,
    5400,
    "delivered",
    "SZ-AIR-88412",
    d1,
    d1
  ).lastInsertRowid;
  insertOrderItem.run(o1, p1, "Studio ANC-01 Wireless Headphones", "VKT-AUD-001", "Matte Obsidian", 1, 8450, 5400, sup1);
  const d2 = new Date(Date.now() - 1e3 * 60 * 60 * 22).toISOString();
  const o2 = insertOrder.run(
    "VKT-1039",
    "Nusrat Jahan",
    "01845992103",
    "Chattogram",
    "Flat 4B, Nasirabad Housing Society, Chattogram",
    "",
    "Nagad",
    "pending_verification",
    "01845992103",
    "7192845501",
    4650,
    120,
    4770,
    2850,
    "pending",
    "",
    d2,
    d2
  ).lastInsertRowid;
  insertOrderItem.run(o2, p3, "Volt 140W GaN Desktop Station", "VKT-PWR-003", "Brushed Titanium", 1, 4650, 2850, sup3);
  const d3 = new Date(Date.now() - 1e3 * 60 * 60 * 10).toISOString();
  const o3 = insertOrder.run(
    "VKT-1040",
    "Tanvir Ahmed",
    "01911334455",
    "Dhaka",
    "Apt 7A, Dhanmondi 27, Dhaka 1209",
    "Deliver after 4 PM.",
    "COD",
    "unpaid",
    "",
    "",
    11200,
    0,
    11200,
    7300,
    "dispatched",
    "HK-EXP-44901",
    d3,
    d3
  ).lastInsertRowid;
  insertOrderItem.run(o3, p2, "K75 Pro CNC Mechanical Keyboard", "VKT-KEY-002", "Slate / Chalk PBT", 1, 11200, 7300, sup2);
  const d4 = new Date(Date.now() - 1e3 * 60 * 60 * 3).toISOString();
  const o4 = insertOrder.run(
    "VKT-1041",
    "Farhana Kabir",
    "01678221190",
    "Sylhet",
    "Zindabazar Main Road, Block C, Sylhet",
    "",
    "bKash",
    "verified",
    "01678221190",
    "CK21P90ZT4",
    7440,
    0,
    7440,
    4450,
    "confirmed",
    "DHK-HUB-119",
    d4,
    d4
  ).lastInsertRowid;
  insertOrderItem.run(o4, p4, "Pulse Buds Titanium ANC", "VKT-AUD-004", "Matte Charcoal", 1, 3950, 2350, sup1);
  insertOrderItem.run(o4, p5, "MagCore 10K Qi2 Power Bank", "VKT-PWR-005", "Natural Titanium", 1, 3490, 2100, sup3);
}

// src/server/auth.ts
var SESSION_TTL_MS = 1e3 * 60 * 60 * 12;
var EPHEMERAL_SECRET = crypto.randomBytes(32).toString("hex");
function getSigningSecret() {
  const envSecret = process.env.SESSION_SECRET?.trim();
  return envSecret && envSecret.length >= 16 ? envSecret : EPHEMERAL_SECRET;
}
function getEnvPasscode() {
  const passcode = process.env.ADMIN_PASSCODE?.trim();
  return passcode && passcode.length > 0 ? passcode : null;
}
function getStoredPasswordHash() {
  const db = getDb();
  const row = db.prepare("SELECT value FROM admin_config WHERE key = ?").get("admin_password_hash");
  return row?.value || null;
}
function getAdminAuthMode() {
  if (getEnvPasscode()) {
    return { configured: true, source: "env" };
  }
  if (getStoredPasswordHash()) {
    return { configured: true, source: "database" };
  }
  return { configured: false, source: "unclaimed" };
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyScryptHash(password, stored) {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}
function verifyAdminPasscode(input) {
  const envPasscode = getEnvPasscode();
  if (envPasscode) {
    const a = crypto.createHash("sha256").update(input).digest();
    const b = crypto.createHash("sha256").update(envPasscode).digest();
    return crypto.timingSafeEqual(a, b);
  }
  const storedHash = getStoredPasswordHash();
  if (!storedHash) return false;
  return verifyScryptHash(input, storedHash);
}
function claimInitialAdminPassword(password) {
  const mode = getAdminAuthMode();
  if (mode.configured) {
    return { ok: false, error: "Admin password is already configured." };
  }
  if (password.length < 8) {
    return { ok: false, error: "Password must be at least 8 characters." };
  }
  const db = getDb();
  const hash = hashPassword(password);
  const result = db.prepare("INSERT OR IGNORE INTO admin_config (key, value) VALUES (?, ?)").run("admin_password_hash", hash);
  if (result.changes === 0) {
    return { ok: false, error: "Admin password was already claimed." };
  }
  return { ok: true };
}
function issueSessionToken() {
  const payload = Buffer.from(
    JSON.stringify({
      role: "admin",
      exp: Date.now() + SESSION_TTL_MS,
      nonce: crypto.randomBytes(8).toString("hex")
    })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", getSigningSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
function verifySessionToken(token) {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;
  const expectedSig = crypto.createHmac("sha256", getSigningSecret()).update(payload).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (parsed.role !== "admin") return false;
    if (typeof parsed.exp !== "number" || parsed.exp < Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}
function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Admin authentication required." });
    return;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!verifySessionToken(token)) {
    res.status(401).json({ error: "Session expired or invalid. Please sign in again." });
    return;
  }
  next();
}

// server.ts
var PORT = Number(process.env.PORT) || 3e3;
var VALID_CATEGORIES = ["Audio", "Keyboards", "Power", "Accessories"];
var VALID_PAYMENT_METHODS = ["bKash", "Nagad", "COD"];
var VALID_PAYMENT_STATUSES = ["unpaid", "pending_verification", "verified", "failed"];
var VALID_ORDER_STATUSES = [
  "pending",
  "confirmed",
  "dispatched",
  "shipped",
  "delivered",
  "cancelled"
];
function safeParseJson(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
function slugify(text) {
  return text.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
}
function formatOrderRow(db, row, includeCost = false) {
  const items = db.prepare(
    `SELECT id, product_id, product_name, sku, variant, quantity, unit_price_bdt, unit_cost_bdt, supplier_id
       FROM order_items WHERE order_id = ?`
  ).all(row.id);
  return {
    id: row.id,
    orderCode: row.order_code,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    district: row.district,
    deliveryAddress: row.delivery_address,
    orderNotes: row.order_notes,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    paymentSender: row.payment_sender,
    paymentTrxId: row.payment_trx_id,
    subtotalBdt: row.subtotal_bdt,
    deliveryFeeBdt: row.delivery_fee_bdt,
    totalBdt: row.total_bdt,
    ...includeCost ? { totalCostBdt: row.total_cost_bdt } : {},
    orderStatus: row.order_status,
    supplierDispatchRef: row.supplier_dispatch_ref,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: items.map((item) => ({
      id: item.id,
      productId: item.product_id,
      productName: item.product_name,
      sku: item.sku,
      variant: item.variant,
      quantity: item.quantity,
      unitPriceBdt: item.unit_price_bdt,
      ...includeCost ? { unitCostBdt: item.unit_cost_bdt, supplierId: item.supplier_id } : {}
    }))
  };
}
async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "1mb" }));
  const db = getDb();
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "vektor-bd" });
  });
  app.get("/api/store/config", (_req, res) => {
    const bkashRow = db.prepare("SELECT value FROM admin_config WHERE key = ?").get("bkash_merchant");
    const nagadRow = db.prepare("SELECT value FROM admin_config WHERE key = ?").get("nagad_merchant");
    res.json({
      brandName: "Vektor BD",
      bkashMerchant: process.env.BKASH_MERCHANT_NUMBER || bkashRow?.value || "01711-004820",
      nagadMerchant: process.env.NAGAD_MERCHANT_NUMBER || nagadRow?.value || "01819-004820",
      freeShippingThresholdBdt: FREE_SHIPPING_THRESHOLD_BDT,
      dhakaDeliveryFeeBdt: DHAKA_DELIVERY_FEE_BDT,
      outsideDhakaDeliveryFeeBdt: OUTSIDE_DHAKA_DELIVERY_FEE_BDT
    });
  });
  app.get("/api/products", (req, res) => {
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
    const search = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const rows = db.prepare(
      `SELECT p.id, p.slug, p.sku, p.name, p.category, p.short_description, p.description,
                p.specs_json, p.variants_json, p.price_bdt, p.compare_at_bdt, p.stock,
                p.image_url, p.featured,
                COALESCE(s.lead_time_days, 3) as lead_time_days,
                COALESCE(s.region, 'Dhaka Hub, BD') as supplier_region
         FROM products p
         LEFT JOIN suppliers s ON p.supplier_id = s.id
         WHERE p.active = 1
         ORDER BY p.featured DESC, p.id ASC`
    ).all();
    const products = rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      sku: r.sku,
      name: r.name,
      category: r.category,
      shortDescription: r.short_description,
      description: r.description,
      specs: safeParseJson(r.specs_json, []),
      variants: safeParseJson(r.variants_json, ["Standard"]),
      priceBdt: r.price_bdt,
      compareAtBdt: r.compare_at_bdt ?? null,
      stock: r.stock,
      imageUrl: r.image_url,
      leadTimeDays: r.lead_time_days,
      supplierRegion: r.supplier_region,
      featured: Boolean(r.featured)
    })).filter((p) => {
      if (category && category !== "All" && p.category !== category) return false;
      if (search && !p.name.toLowerCase().includes(search) && !p.shortDescription.toLowerCase().includes(search) && !p.category.toLowerCase().includes(search)) {
        return false;
      }
      return true;
    });
    res.json({ products });
  });
  app.post("/api/orders", (req, res) => {
    const body = req.body;
    const customerName = typeof body.customerName === "string" ? body.customerName.trim() : "";
    const customerPhoneRaw = typeof body.customerPhone === "string" ? body.customerPhone.trim() : "";
    const district = typeof body.district === "string" ? body.district.trim() : "";
    const deliveryAddress = typeof body.deliveryAddress === "string" ? body.deliveryAddress.trim() : "";
    const orderNotes = typeof body.orderNotes === "string" ? body.orderNotes.trim().slice(0, 400) : "";
    const paymentMethod = body.paymentMethod;
    const paymentSenderRaw = typeof body.paymentSender === "string" ? body.paymentSender.trim() : "";
    const paymentTrxIdRaw = typeof body.paymentTrxId === "string" ? body.paymentTrxId.trim().toUpperCase() : "";
    const itemsInput = Array.isArray(body.items) ? body.items : [];
    if (customerName.length < 2 || customerName.length > 100) {
      res.status(400).json({ error: "Please enter a valid full name." });
      return;
    }
    if (!validateBdPhone(customerPhoneRaw)) {
      res.status(400).json({ error: "Please enter a valid 11-digit Bangladesh mobile number (e.g. 017XXXXXXXX)." });
      return;
    }
    if (district.length < 2 || district.length > 60) {
      res.status(400).json({ error: "Please select a delivery district." });
      return;
    }
    if (deliveryAddress.length < 8 || deliveryAddress.length > 300) {
      res.status(400).json({ error: "Please enter your complete street/house delivery address." });
      return;
    }
    if (!VALID_PAYMENT_METHODS.includes(paymentMethod)) {
      res.status(400).json({ error: "Unsupported payment method." });
      return;
    }
    const payCheck = validatePaymentInput(paymentMethod, paymentSenderRaw, paymentTrxIdRaw);
    if (!payCheck.valid) {
      res.status(400).json({ error: payCheck.error });
      return;
    }
    if (itemsInput.length === 0 || itemsInput.length > 20) {
      res.status(400).json({ error: "Cart is empty or exceeds item limit." });
      return;
    }
    const customerPhone = normalizeBdPhone(customerPhoneRaw);
    const paymentSender = paymentMethod === "COD" ? "" : normalizeBdPhone(paymentSenderRaw);
    const paymentTrxId = paymentMethod === "COD" ? "" : paymentTrxIdRaw;
    try {
      db.exec("BEGIN IMMEDIATE");
      const resolvedItems = [];
      for (const rawItem of itemsInput) {
        const item = rawItem;
        const productId = Number(item.productId);
        const quantity = Math.floor(Number(item.quantity));
        const variant = typeof item.variant === "string" && item.variant.trim() ? item.variant.trim().slice(0, 60) : "Standard";
        if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity) || quantity <= 0 || quantity > 10) {
          throw new Error("VALIDATION:Invalid item quantity or product reference.");
        }
        const product = db.prepare(
          `SELECT id, sku, name, price_bdt, cost_bdt, stock, supplier_id, active
             FROM products WHERE id = ?`
        ).get(productId);
        if (!product || product.active !== 1) {
          throw new Error("VALIDATION:One or more selected products are no longer available.");
        }
        if (product.stock < quantity) {
          throw new Error(`VALIDATION:Insufficient stock for ${product.name} (${product.stock} left).`);
        }
        db.prepare("UPDATE products SET stock = stock - ? WHERE id = ?").run(quantity, product.id);
        resolvedItems.push({
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          variant,
          quantity,
          unitPriceBdt: product.price_bdt,
          unitCostBdt: product.cost_bdt,
          supplierId: product.supplier_id
        });
      }
      const totals = calculateOrderTotals(resolvedItems, district);
      const maxIdRow = db.prepare("SELECT COALESCE(MAX(id), 0) as maxId FROM orders").get();
      const nextCodeNum = 1038 + maxIdRow.maxId + 1;
      const orderCode = `VKT-${nextCodeNum}`;
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const paymentStatus = paymentMethod === "COD" ? "unpaid" : "pending_verification";
      const orderResult = db.prepare(
        `INSERT INTO orders (
            order_code, customer_name, customer_phone, district, delivery_address,
            order_notes, payment_method, payment_status, payment_sender, payment_trx_id,
            subtotal_bdt, delivery_fee_bdt, total_bdt, total_cost_bdt,
            order_status, supplier_dispatch_ref, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', ?, ?)`
      ).run(
        orderCode,
        customerName,
        customerPhone,
        district,
        deliveryAddress,
        orderNotes,
        paymentMethod,
        paymentStatus,
        paymentSender,
        paymentTrxId,
        totals.subtotalBdt,
        totals.deliveryFeeBdt,
        totals.totalBdt,
        totals.totalCostBdt,
        now,
        now
      );
      const orderId = orderResult.lastInsertRowid;
      const insertItemStmt = db.prepare(
        `INSERT INTO order_items (
          order_id, product_id, product_name, sku, variant,
          quantity, unit_price_bdt, unit_cost_bdt, supplier_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const line of resolvedItems) {
        insertItemStmt.run(
          orderId,
          line.productId,
          line.productName,
          line.sku,
          line.variant,
          line.quantity,
          line.unitPriceBdt,
          line.unitCostBdt,
          line.supplierId
        );
      }
      db.exec("COMMIT");
      const createdRow = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
      res.status(201).json({ order: formatOrderRow(db, createdRow, false) });
    } catch (err) {
      try {
        db.exec("ROLLBACK");
      } catch {
      }
      const message = err instanceof Error ? err.message : "Unable to place order.";
      if (message.startsWith("VALIDATION:")) {
        res.status(400).json({ error: message.replace("VALIDATION:", "") });
        return;
      }
      res.status(500).json({ error: "Unable to complete checkout. Please try again." });
    }
  });
  app.get("/api/orders/track", (req, res) => {
    const orderCode = typeof req.query.orderCode === "string" ? req.query.orderCode.trim().toUpperCase() : "";
    const phoneRaw = typeof req.query.phone === "string" ? req.query.phone.trim() : "";
    if (!orderCode || !validateBdPhone(phoneRaw)) {
      res.status(400).json({ error: "Enter a valid Order Code (e.g. VKT-1041) and 11-digit BD phone number." });
      return;
    }
    const phone = normalizeBdPhone(phoneRaw);
    const row = db.prepare("SELECT * FROM orders WHERE UPPER(order_code) = ? AND customer_phone = ?").get(orderCode, phone);
    if (!row) {
      res.status(404).json({ error: "No matching order found for that code and mobile number." });
      return;
    }
    res.json({ order: formatOrderRow(db, row, false) });
  });
  app.get("/api/admin/auth-status", (req, res) => {
    const mode = getAdminAuthMode();
    const authHeader = req.headers.authorization;
    const authenticated = Boolean(authHeader && authHeader.startsWith("Bearer ")) && verifySessionToken(authHeader.slice("Bearer ".length).trim());
    res.json({
      configured: mode.configured,
      source: mode.source,
      authenticated
    });
  });
  app.post("/api/admin/claim", (req, res) => {
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const result = claimInitialAdminPassword(password);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const token = issueSessionToken();
    res.status(201).json({ token });
  });
  app.post("/api/admin/login", (req, res) => {
    const mode = getAdminAuthMode();
    if (!mode.configured) {
      res.status(400).json({ error: "Admin password has not been claimed yet." });
      return;
    }
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!password || !verifyAdminPasscode(password)) {
      res.status(401).json({ error: "Invalid admin password." });
      return;
    }
    const token = issueSessionToken();
    res.json({ token });
  });
  app.get("/api/admin/overview", requireAdmin, (_req, res) => {
    const allOrders = db.prepare("SELECT * FROM orders ORDER BY id DESC").all();
    let grossRevenueBdt = 0;
    let totalCostBdt = 0;
    let pendingOrders = 0;
    let pendingVerifications = 0;
    const methodMap = {
      bKash: { count: 0, revenueBdt: 0 },
      Nagad: { count: 0, revenueBdt: 0 },
      COD: { count: 0, revenueBdt: 0 }
    };
    for (const o of allOrders) {
      const status = o.order_status;
      const method = o.payment_method;
      const payStatus = o.payment_status;
      const subtotal = Number(o.subtotal_bdt) || 0;
      const total = Number(o.total_bdt) || 0;
      const cost = Number(o.total_cost_bdt) || 0;
      if (status !== "cancelled") {
        grossRevenueBdt += total;
        totalCostBdt += cost;
        methodMap[method].count += 1;
        methodMap[method].revenueBdt += total;
      }
      if (status === "pending" || status === "confirmed") {
        pendingOrders += 1;
      }
      if (payStatus === "pending_verification") {
        pendingVerifications += 1;
      }
    }
    const deliveryTotal = allOrders.filter((o) => o.order_status !== "cancelled").reduce((acc, o) => acc + (Number(o.delivery_fee_bdt) || 0), 0);
    const netProfitBdt = grossRevenueBdt - deliveryTotal - totalCostBdt;
    const supStats = db.prepare("SELECT COUNT(*) as count FROM suppliers WHERE status = 'active'").get();
    const lowStock = db.prepare("SELECT COUNT(*) as count FROM products WHERE active = 1 AND stock <= 10").get();
    res.json({
      overview: {
        grossRevenueBdt,
        netProfitBdt,
        totalOrders: allOrders.length,
        pendingOrders,
        pendingVerifications,
        activeSuppliers: supStats.count,
        lowStockProducts: lowStock.count,
        paymentBreakdown: ["bKash", "Nagad", "COD"].map((method) => ({
          method,
          count: methodMap[method].count,
          revenueBdt: methodMap[method].revenueBdt
        })),
        recentOrders: allOrders.slice(0, 5).map((r) => formatOrderRow(db, r, true))
      }
    });
  });
  app.get("/api/admin/orders", requireAdmin, (req, res) => {
    const statusFilter = typeof req.query.status === "string" ? req.query.status.trim() : "";
    const paymentFilter = typeof req.query.paymentMethod === "string" ? req.query.paymentMethod.trim() : "";
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const rows = db.prepare("SELECT * FROM orders ORDER BY id DESC").all();
    const orders = rows.map((r) => formatOrderRow(db, r, true)).filter((o) => {
      if (statusFilter && statusFilter !== "all" && o.orderStatus !== statusFilter) return false;
      if (paymentFilter && paymentFilter !== "all" && o.paymentMethod !== paymentFilter) return false;
      if (q && !String(o.orderCode).toLowerCase().includes(q) && !String(o.customerName).toLowerCase().includes(q) && !String(o.customerPhone).toLowerCase().includes(q) && !String(o.paymentTrxId).toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    res.json({ orders });
  });
  app.patch("/api/admin/orders/:id", requireAdmin, (req, res) => {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      res.status(400).json({ error: "Invalid order ID." });
      return;
    }
    const existing = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
    if (!existing) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const body = req.body;
    const nextOrderStatus = typeof body.orderStatus === "string" ? body.orderStatus : existing.order_status;
    const nextPaymentStatus = typeof body.paymentStatus === "string" ? body.paymentStatus : existing.payment_status;
    const nextDispatchRef = typeof body.supplierDispatchRef === "string" ? body.supplierDispatchRef.trim().slice(0, 80) : existing.supplier_dispatch_ref;
    if (!VALID_ORDER_STATUSES.includes(nextOrderStatus)) {
      res.status(400).json({ error: "Invalid order status." });
      return;
    }
    if (!VALID_PAYMENT_STATUSES.includes(nextPaymentStatus)) {
      res.status(400).json({ error: "Invalid payment status." });
      return;
    }
    if (!canTransitionOrderStatus(existing.order_status, nextOrderStatus)) {
      res.status(400).json({
        error: `Cannot transition order from ${existing.order_status} to ${nextOrderStatus}.`
      });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.exec("BEGIN IMMEDIATE");
    try {
      if (existing.order_status !== "cancelled" && nextOrderStatus === "cancelled") {
        const items = db.prepare("SELECT product_id, quantity FROM order_items WHERE order_id = ?").all(orderId);
        const restockStmt = db.prepare("UPDATE products SET stock = stock + ? WHERE id = ?");
        for (const item of items) {
          restockStmt.run(item.quantity, item.product_id);
        }
      }
      db.prepare(
        `UPDATE orders
         SET order_status = ?, payment_status = ?, supplier_dispatch_ref = ?, updated_at = ?
         WHERE id = ?`
      ).run(nextOrderStatus, nextPaymentStatus, nextDispatchRef, now, orderId);
      db.exec("COMMIT");
      const updated = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
      res.json({ order: formatOrderRow(db, updated, true) });
    } catch {
      try {
        db.exec("ROLLBACK");
      } catch {
      }
      res.status(500).json({ error: "Failed to update order." });
    }
  });
  app.get("/api/admin/products", requireAdmin, (_req, res) => {
    const rows = db.prepare(
      `SELECT p.*, s.name as supplier_name, COALESCE(s.lead_time_days, 3) as lead_time_days,
                COALESCE(s.region, 'Unassigned') as supplier_region
         FROM products p
         LEFT JOIN suppliers s ON p.supplier_id = s.id
         ORDER BY p.id DESC`
    ).all();
    const products = rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      sku: r.sku,
      name: r.name,
      category: r.category,
      shortDescription: r.short_description,
      description: r.description,
      specs: safeParseJson(r.specs_json, []),
      variants: safeParseJson(r.variants_json, ["Standard"]),
      priceBdt: r.price_bdt,
      compareAtBdt: r.compare_at_bdt ?? null,
      costBdt: r.cost_bdt,
      marginPercent: calculateMarginPercent(Number(r.price_bdt), Number(r.cost_bdt)),
      stock: r.stock,
      imageUrl: r.image_url,
      supplierId: r.supplier_id ?? null,
      supplierName: r.supplier_name ?? null,
      leadTimeDays: r.lead_time_days,
      supplierRegion: r.supplier_region,
      featured: Boolean(r.featured),
      active: Boolean(r.active),
      createdAt: r.created_at
    }));
    res.json({ products });
  });
  app.post("/api/admin/products", requireAdmin, (req, res) => {
    const body = req.body;
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const sku = typeof body.sku === "string" ? body.sku.trim().toUpperCase() : "";
    const category = body.category;
    const shortDescription = typeof body.shortDescription === "string" ? body.shortDescription.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : shortDescription;
    const priceBdt = Math.round(Number(body.priceBdt));
    const costBdt = Math.round(Number(body.costBdt));
    const compareAtBdt = body.compareAtBdt ? Math.round(Number(body.compareAtBdt)) : null;
    const stock = Math.max(0, Math.round(Number(body.stock ?? 0)));
    const supplierId = body.supplierId ? Number(body.supplierId) : null;
    const imageUrl = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";
    const variants = Array.isArray(body.variants) && body.variants.length > 0 ? body.variants.map((v) => String(v).trim()).filter(Boolean) : ["Standard"];
    const specs = Array.isArray(body.specs) ? body.specs : [];
    if (name.length < 2 || sku.length < 3) {
      res.status(400).json({ error: "Product name and SKU are required." });
      return;
    }
    if (!VALID_CATEGORIES.includes(category)) {
      res.status(400).json({ error: "Invalid product category." });
      return;
    }
    if (!Number.isFinite(priceBdt) || priceBdt <= 0 || !Number.isFinite(costBdt) || costBdt < 0) {
      res.status(400).json({ error: "Valid BDT retail price and landed cost are required." });
      return;
    }
    if (imageUrl && !imageUrl.startsWith("/src/assets/") && !imageUrl.startsWith("https://")) {
      res.status(400).json({ error: "Image URL must be a valid local asset path or HTTPS URL." });
      return;
    }
    const baseSlug = slugify(name) || `product-${Date.now()}`;
    const existingSlug = db.prepare("SELECT id FROM products WHERE slug = ?").get(baseSlug);
    const slug = existingSlug ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    try {
      const result = db.prepare(
        `INSERT INTO products (
            slug, sku, name, category, short_description, description,
            specs_json, variants_json, price_bdt, compare_at_bdt, cost_bdt,
            stock, image_url, supplier_id, featured, active, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`
      ).run(
        slug,
        sku,
        name,
        category,
        shortDescription || `${name} precision hardware.`,
        description || shortDescription || `${name} precision hardware.`,
        JSON.stringify(specs),
        JSON.stringify(variants),
        priceBdt,
        compareAtBdt,
        costBdt,
        stock,
        imageUrl,
        supplierId,
        now
      );
      res.status(201).json({ id: result.lastInsertRowid });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("UNIQUE")) {
        res.status(400).json({ error: "A product with this SKU already exists." });
        return;
      }
      res.status(500).json({ error: "Unable to create product." });
    }
  });
  app.patch("/api/admin/products/:id", requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid product ID." });
      return;
    }
    const existing = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
    if (!existing) {
      res.status(404).json({ error: "Product not found." });
      return;
    }
    const body = req.body;
    const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : existing.name;
    const category = typeof body.category === "string" && VALID_CATEGORIES.includes(body.category) ? body.category : existing.category;
    const shortDescription = typeof body.shortDescription === "string" ? body.shortDescription.trim() : existing.short_description;
    const priceBdt = body.priceBdt !== void 0 ? Math.round(Number(body.priceBdt)) : existing.price_bdt;
    const costBdt = body.costBdt !== void 0 ? Math.round(Number(body.costBdt)) : existing.cost_bdt;
    const stock = body.stock !== void 0 ? Math.max(0, Math.round(Number(body.stock))) : existing.stock;
    const supplierId = body.supplierId !== void 0 ? body.supplierId === null ? null : Number(body.supplierId) : existing.supplier_id;
    const active = body.active !== void 0 ? body.active ? 1 : 0 : existing.active;
    if (!Number.isFinite(priceBdt) || priceBdt <= 0 || !Number.isFinite(costBdt) || costBdt < 0) {
      res.status(400).json({ error: "Invalid price or cost values." });
      return;
    }
    db.prepare(
      `UPDATE products
       SET name = ?, category = ?, short_description = ?, price_bdt = ?, cost_bdt = ?,
           stock = ?, supplier_id = ?, active = ?
       WHERE id = ?`
    ).run(name, category, shortDescription, priceBdt, costBdt, stock, supplierId, active, id);
    res.json({ ok: true });
  });
  app.delete("/api/admin/products/:id", requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid product ID." });
      return;
    }
    const orderRef = db.prepare("SELECT COUNT(*) as count FROM order_items WHERE product_id = ?").get(id);
    if (orderRef.count > 0) {
      db.prepare("UPDATE products SET active = 0 WHERE id = ?").run(id);
      res.json({ ok: true, archived: true });
      return;
    }
    db.prepare("DELETE FROM products WHERE id = ?").run(id);
    res.json({ ok: true, archived: false });
  });
  app.get("/api/admin/suppliers", requireAdmin, (_req, res) => {
    const rows = db.prepare(
      `SELECT s.*, COUNT(p.id) as product_count
         FROM suppliers s
         LEFT JOIN products p ON p.supplier_id = s.id AND p.active = 1
         GROUP BY s.id
         ORDER BY s.id ASC`
    ).all();
    const suppliers = rows.map((r) => ({
      id: r.id,
      name: r.name,
      code: r.code,
      region: r.region,
      contactName: r.contact_name,
      contactChannel: r.contact_channel,
      leadTimeDays: r.lead_time_days,
      fulfillmentRate: r.fulfillment_rate,
      status: r.status,
      notes: r.notes,
      productCount: r.product_count,
      createdAt: r.created_at
    }));
    res.json({ suppliers });
  });
  app.post("/api/admin/suppliers", requireAdmin, (req, res) => {
    const body = req.body;
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
    const region = typeof body.region === "string" ? body.region.trim() : "";
    const contactName = typeof body.contactName === "string" ? body.contactName.trim() : "";
    const contactChannel = typeof body.contactChannel === "string" ? body.contactChannel.trim() : "";
    const leadTimeDays = Math.max(1, Math.min(60, Math.round(Number(body.leadTimeDays ?? 3))));
    const fulfillmentRate = Math.max(50, Math.min(100, Number(body.fulfillmentRate ?? 98.5)));
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 300) : "";
    if (name.length < 2 || code.length < 3 || region.length < 2 || contactName.length < 2) {
      res.status(400).json({ error: "Supplier name, code, region, and contact person are required." });
      return;
    }
    try {
      const result = db.prepare(
        `INSERT INTO suppliers (
            name, code, region, contact_name, contact_channel,
            lead_time_days, fulfillment_rate, status, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
      ).run(
        name,
        code,
        region,
        contactName,
        contactChannel || "Portal / WhatsApp",
        leadTimeDays,
        fulfillmentRate,
        notes,
        (/* @__PURE__ */ new Date()).toISOString()
      );
      res.status(201).json({ id: result.lastInsertRowid });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("UNIQUE")) {
        res.status(400).json({ error: "Supplier code already exists." });
        return;
      }
      res.status(500).json({ error: "Failed to create supplier." });
    }
  });
  app.patch("/api/admin/suppliers/:id", requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid supplier ID." });
      return;
    }
    const existing = db.prepare("SELECT * FROM suppliers WHERE id = ?").get(id);
    if (!existing) {
      res.status(404).json({ error: "Supplier not found." });
      return;
    }
    const body = req.body;
    const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : existing.name;
    const region = typeof body.region === "string" && body.region.trim() ? body.region.trim() : existing.region;
    const contactName = typeof body.contactName === "string" && body.contactName.trim() ? body.contactName.trim() : existing.contact_name;
    const contactChannel = typeof body.contactChannel === "string" && body.contactChannel.trim() ? body.contactChannel.trim() : existing.contact_channel;
    const leadTimeDays = body.leadTimeDays !== void 0 ? Math.max(1, Math.min(60, Math.round(Number(body.leadTimeDays)))) : existing.lead_time_days;
    const fulfillmentRate = body.fulfillmentRate !== void 0 ? Math.max(50, Math.min(100, Number(body.fulfillmentRate))) : existing.fulfillment_rate;
    const status = body.status === "active" || body.status === "paused" ? body.status : existing.status;
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 300) : existing.notes;
    db.prepare(
      `UPDATE suppliers
       SET name = ?, region = ?, contact_name = ?, contact_channel = ?,
           lead_time_days = ?, fulfillment_rate = ?, status = ?, notes = ?
       WHERE id = ?`
    ).run(name, region, contactName, contactChannel, leadTimeDays, fulfillmentRate, status, notes, id);
    res.json({ ok: true });
  });
  app.delete("/api/admin/suppliers/:id", requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid supplier ID." });
      return;
    }
    db.prepare("DELETE FROM suppliers WHERE id = ?").run(id);
    res.json({ ok: true });
  });
  app.patch("/api/admin/settings", requireAdmin, (req, res) => {
    const body = req.body;
    const bkash = typeof body.bkashMerchant === "string" ? body.bkashMerchant.trim() : "";
    const nagad = typeof body.nagadMerchant === "string" ? body.nagadMerchant.trim() : "";
    if (bkash) {
      db.prepare("INSERT OR REPLACE INTO admin_config (key, value) VALUES (?, ?)").run("bkash_merchant", bkash);
    }
    if (nagad) {
      db.prepare("INSERT OR REPLACE INTO admin_config (key, value) VALUES (?, ?)").run("nagad_merchant", nagad);
    }
    res.json({ ok: true });
  });
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path2.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexFile = path2.join(distDir, "index.html");
      if (fs2.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build output not found.");
      }
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Vektor BD server running at http://localhost:${PORT}`);
  });
}
startServer();
