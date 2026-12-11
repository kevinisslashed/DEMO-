import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  calculateMarginPercent,
  calculateOrderTotals,
  canTransitionOrderStatus,
  DHAKA_DELIVERY_FEE_BDT,
  FREE_SHIPPING_THRESHOLD_BDT,
  normalizeBdPhone,
  OUTSIDE_DHAKA_DELIVERY_FEE_BDT,
  validateBdPhone,
  validatePaymentInput,
} from './src/lib/commerce';
import {
  claimInitialAdminPassword,
  getAdminAuthMode,
  issueSessionToken,
  requireAdmin,
  verifyAdminPasscode,
  verifySessionToken,
} from './src/server/auth';
import { getDb } from './src/server/db';
import type { OrderStatus, PaymentMethod, PaymentStatus, ProductCategory } from './src/types';

const PORT = Number(process.env.PORT) || 3000;
const VALID_CATEGORIES: ProductCategory[] = ['Audio', 'Keyboards', 'Power', 'Accessories'];
const VALID_PAYMENT_METHODS: PaymentMethod[] = ['bKash', 'Nagad', 'COD'];
const VALID_PAYMENT_STATUSES: PaymentStatus[] = ['unpaid', 'pending_verification', 'verified', 'failed'];
const VALID_ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'dispatched',
  'shipped',
  'delivered',
  'cancelled',
];

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function formatOrderRow(db: ReturnType<typeof getDb>, row: Record<string, unknown>, includeCost = false) {
  const items = db
    .prepare(
      `SELECT id, product_id, product_name, sku, variant, quantity, unit_price_bdt, unit_cost_bdt, supplier_id
       FROM order_items WHERE order_id = ?`,
    )
    .all(row.id as number) as Record<string, unknown>[];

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
    ...(includeCost ? { totalCostBdt: row.total_cost_bdt } : {}),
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
      ...(includeCost ? { unitCostBdt: item.unit_cost_bdt, supplierId: item.supplier_id } : {}),
    })),
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  const db = getDb();

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'vektor-bd' });
  });

  // Public Store Configuration
  app.get('/api/store/config', (_req, res) => {
    const bkashRow = db.prepare('SELECT value FROM admin_config WHERE key = ?').get('bkash_merchant') as
      | { value: string }
      | undefined;
    const nagadRow = db.prepare('SELECT value FROM admin_config WHERE key = ?').get('nagad_merchant') as
      | { value: string }
      | undefined;

    res.json({
      brandName: 'Vektor BD',
      bkashMerchant: process.env.BKASH_MERCHANT_NUMBER || bkashRow?.value || '01711-004820',
      nagadMerchant: process.env.NAGAD_MERCHANT_NUMBER || nagadRow?.value || '01819-004820',
      freeShippingThresholdBdt: FREE_SHIPPING_THRESHOLD_BDT,
      dhakaDeliveryFeeBdt: DHAKA_DELIVERY_FEE_BDT,
      outsideDhakaDeliveryFeeBdt: OUTSIDE_DHAKA_DELIVERY_FEE_BDT,
    });
  });

  // Public Product Catalog (excludes cost_bdt & private supplier details)
  app.get('/api/products', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const rows = db
      .prepare(
        `SELECT p.id, p.slug, p.sku, p.name, p.category, p.short_description, p.description,
                p.specs_json, p.variants_json, p.price_bdt, p.compare_at_bdt, p.stock,
                p.image_url, p.featured,
                COALESCE(s.lead_time_days, 3) as lead_time_days,
                COALESCE(s.region, 'Dhaka Hub, BD') as supplier_region
         FROM products p
         LEFT JOIN suppliers s ON p.supplier_id = s.id
         WHERE p.active = 1
         ORDER BY p.featured DESC, p.id ASC`,
      )
      .all() as Record<string, unknown>[];

    const products = rows
      .map((r) => ({
        id: r.id as number,
        slug: r.slug as string,
        sku: r.sku as string,
        name: r.name as string,
        category: r.category as ProductCategory,
        shortDescription: r.short_description as string,
        description: r.description as string,
        specs: safeParseJson(r.specs_json as string, []),
        variants: safeParseJson(r.variants_json as string, ['Standard']),
        priceBdt: r.price_bdt as number,
        compareAtBdt: (r.compare_at_bdt as number | null) ?? null,
        stock: r.stock as number,
        imageUrl: r.image_url as string,
        leadTimeDays: r.lead_time_days as number,
        supplierRegion: r.supplier_region as string,
        featured: Boolean(r.featured),
      }))
      .filter((p) => {
        if (category && category !== 'All' && p.category !== category) return false;
        if (
          search &&
          !p.name.toLowerCase().includes(search) &&
          !p.shortDescription.toLowerCase().includes(search) &&
          !p.category.toLowerCase().includes(search)
        ) {
          return false;
        }
        return true;
      });

    res.json({ products });
  });

  // Public Order Placement (server-authoritative pricing & atomic stock check)
  app.post('/api/orders', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const customerPhoneRaw = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';
    const district = typeof body.district === 'string' ? body.district.trim() : '';
    const deliveryAddress = typeof body.deliveryAddress === 'string' ? body.deliveryAddress.trim() : '';
    const orderNotes = typeof body.orderNotes === 'string' ? body.orderNotes.trim().slice(0, 400) : '';
    const paymentMethod = body.paymentMethod as PaymentMethod;
    const paymentSenderRaw = typeof body.paymentSender === 'string' ? body.paymentSender.trim() : '';
    const paymentTrxIdRaw = typeof body.paymentTrxId === 'string' ? body.paymentTrxId.trim().toUpperCase() : '';
    const itemsInput = Array.isArray(body.items) ? body.items : [];

    if (customerName.length < 2 || customerName.length > 100) {
      res.status(400).json({ error: 'Please enter a valid full name.' });
      return;
    }
    if (!validateBdPhone(customerPhoneRaw)) {
      res.status(400).json({ error: 'Please enter a valid 11-digit Bangladesh mobile number (e.g. 017XXXXXXXX).' });
      return;
    }
    if (district.length < 2 || district.length > 60) {
      res.status(400).json({ error: 'Please select a delivery district.' });
      return;
    }
    if (deliveryAddress.length < 8 || deliveryAddress.length > 300) {
      res.status(400).json({ error: 'Please enter your complete street/house delivery address.' });
      return;
    }
    if (!VALID_PAYMENT_METHODS.includes(paymentMethod)) {
      res.status(400).json({ error: 'Unsupported payment method.' });
      return;
    }

    const payCheck = validatePaymentInput(paymentMethod, paymentSenderRaw, paymentTrxIdRaw);
    if (!payCheck.valid) {
      res.status(400).json({ error: payCheck.error });
      return;
    }
    if (itemsInput.length === 0 || itemsInput.length > 20) {
      res.status(400).json({ error: 'Cart is empty or exceeds item limit.' });
      return;
    }

    const customerPhone = normalizeBdPhone(customerPhoneRaw);
    const paymentSender = paymentMethod === 'COD' ? '' : normalizeBdPhone(paymentSenderRaw);
    const paymentTrxId = paymentMethod === 'COD' ? '' : paymentTrxIdRaw;

    try {
      db.exec('BEGIN IMMEDIATE');

      const resolvedItems: {
        productId: number;
        productName: string;
        sku: string;
        variant: string;
        quantity: number;
        unitPriceBdt: number;
        unitCostBdt: number;
        supplierId: number | null;
      }[] = [];

      for (const rawItem of itemsInput) {
        const item = rawItem as Record<string, unknown>;
        const productId = Number(item.productId);
        const quantity = Math.floor(Number(item.quantity));
        const variant = typeof item.variant === 'string' && item.variant.trim() ? item.variant.trim().slice(0, 60) : 'Standard';

        if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity) || quantity <= 0 || quantity > 10) {
          throw new Error('VALIDATION:Invalid item quantity or product reference.');
        }

        const product = db
          .prepare(
            `SELECT id, sku, name, price_bdt, cost_bdt, stock, supplier_id, active
             FROM products WHERE id = ?`,
          )
          .get(productId) as
          | {
              id: number;
              sku: string;
              name: string;
              price_bdt: number;
              cost_bdt: number;
              stock: number;
              supplier_id: number | null;
              active: number;
            }
          | undefined;

        if (!product || product.active !== 1) {
          throw new Error('VALIDATION:One or more selected products are no longer available.');
        }
        if (product.stock < quantity) {
          throw new Error(`VALIDATION:Insufficient stock for ${product.name} (${product.stock} left).`);
        }

        db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(quantity, product.id);

        resolvedItems.push({
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          variant,
          quantity,
          unitPriceBdt: product.price_bdt,
          unitCostBdt: product.cost_bdt,
          supplierId: product.supplier_id,
        });
      }

      const totals = calculateOrderTotals(resolvedItems, district);
      const maxIdRow = db.prepare('SELECT COALESCE(MAX(id), 0) as maxId FROM orders').get() as { maxId: number };
      const nextCodeNum = 1038 + maxIdRow.maxId + 1;
      const orderCode = `VKT-${nextCodeNum}`;
      const now = new Date().toISOString();
      const paymentStatus: PaymentStatus = paymentMethod === 'COD' ? 'unpaid' : 'pending_verification';

      const orderResult = db
        .prepare(
          `INSERT INTO orders (
            order_code, customer_name, customer_phone, district, delivery_address,
            order_notes, payment_method, payment_status, payment_sender, payment_trx_id,
            subtotal_bdt, delivery_fee_bdt, total_bdt, total_cost_bdt,
            order_status, supplier_dispatch_ref, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', ?, ?)`,
        )
        .run(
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
          now,
        );

      const orderId = orderResult.lastInsertRowid as number;
      const insertItemStmt = db.prepare(
        `INSERT INTO order_items (
          order_id, product_id, product_name, sku, variant,
          quantity, unit_price_bdt, unit_cost_bdt, supplier_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
          line.supplierId,
        );
      }

      db.exec('COMMIT');

      const createdRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>;
      res.status(201).json({ order: formatOrderRow(db, createdRow, false) });
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Ignore rollback if transaction not active
      }
      const message = err instanceof Error ? err.message : 'Unable to place order.';
      if (message.startsWith('VALIDATION:')) {
        res.status(400).json({ error: message.replace('VALIDATION:', '') });
        return;
      }
      res.status(500).json({ error: 'Unable to complete checkout. Please try again.' });
    }
  });

  // Public Order Tracking (requires both Order Code and matching BD Phone)
  app.get('/api/orders/track', (req, res) => {
    const orderCode = typeof req.query.orderCode === 'string' ? req.query.orderCode.trim().toUpperCase() : '';
    const phoneRaw = typeof req.query.phone === 'string' ? req.query.phone.trim() : '';

    if (!orderCode || !validateBdPhone(phoneRaw)) {
      res.status(400).json({ error: 'Enter a valid Order Code (e.g. VKT-1041) and 11-digit BD phone number.' });
      return;
    }

    const phone = normalizeBdPhone(phoneRaw);
    const row = db
      .prepare('SELECT * FROM orders WHERE UPPER(order_code) = ? AND customer_phone = ?')
      .get(orderCode, phone) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'No matching order found for that code and mobile number.' });
      return;
    }

    res.json({ order: formatOrderRow(db, row, false) });
  });

  // ===========================================================================
  // ADMIN AUTH ROUTES
  // ===========================================================================
  app.get('/api/admin/auth-status', (req, res) => {
    const mode = getAdminAuthMode();
    const authHeader = req.headers.authorization;
    const authenticated =
      Boolean(authHeader && authHeader.startsWith('Bearer ')) &&
      verifySessionToken(authHeader!.slice('Bearer '.length).trim());

    res.json({
      configured: mode.configured,
      source: mode.source,
      authenticated,
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const result = claimInitialAdminPassword(password);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const token = issueSessionToken();
    res.status(201).json({ token });
  });

  app.post('/api/admin/login', (req, res) => {
    const mode = getAdminAuthMode();
    if (!mode.configured) {
      res.status(400).json({ error: 'Admin password has not been claimed yet.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password || !verifyAdminPasscode(password)) {
      res.status(401).json({ error: 'Invalid admin password.' });
      return;
    }
    const token = issueSessionToken();
    res.json({ token });
  });

  // ===========================================================================
  // PROTECTED ADMIN ROUTES
  // ===========================================================================
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const allOrders = db
      .prepare('SELECT * FROM orders ORDER BY id DESC')
      .all() as Record<string, unknown>[];

    let grossRevenueBdt = 0;
    let totalCostBdt = 0;
    let pendingOrders = 0;
    let pendingVerifications = 0;

    const methodMap: Record<PaymentMethod, { count: number; revenueBdt: number }> = {
      bKash: { count: 0, revenueBdt: 0 },
      Nagad: { count: 0, revenueBdt: 0 },
      COD: { count: 0, revenueBdt: 0 },
    };

    for (const o of allOrders) {
      const status = o.order_status as OrderStatus;
      const method = o.payment_method as PaymentMethod;
      const payStatus = o.payment_status as PaymentStatus;
      const subtotal = Number(o.subtotal_bdt) || 0;
      const total = Number(o.total_bdt) || 0;
      const cost = Number(o.total_cost_bdt) || 0;

      if (status !== 'cancelled') {
        grossRevenueBdt += total;
        totalCostBdt += cost;
        methodMap[method].count += 1;
        methodMap[method].revenueBdt += total;
      }
      if (status === 'pending' || status === 'confirmed') {
        pendingOrders += 1;
      }
      if (payStatus === 'pending_verification') {
        pendingVerifications += 1;
      }
    }

    const deliveryTotal = allOrders
      .filter((o) => o.order_status !== 'cancelled')
      .reduce((acc, o) => acc + (Number(o.delivery_fee_bdt) || 0), 0);
    const netProfitBdt = grossRevenueBdt - deliveryTotal - totalCostBdt;

    const supStats = db
      .prepare("SELECT COUNT(*) as count FROM suppliers WHERE status = 'active'")
      .get() as { count: number };
    const lowStock = db
      .prepare('SELECT COUNT(*) as count FROM products WHERE active = 1 AND stock <= 10')
      .get() as { count: number };

    res.json({
      overview: {
        grossRevenueBdt,
        netProfitBdt,
        totalOrders: allOrders.length,
        pendingOrders,
        pendingVerifications,
        activeSuppliers: supStats.count,
        lowStockProducts: lowStock.count,
        paymentBreakdown: (['bKash', 'Nagad', 'COD'] as PaymentMethod[]).map((method) => ({
          method,
          count: methodMap[method].count,
          revenueBdt: methodMap[method].revenueBdt,
        })),
        recentOrders: allOrders.slice(0, 5).map((r) => formatOrderRow(db, r, true)),
      },
    });
  });

  // Admin Orders Management
  app.get('/api/admin/orders', requireAdmin, (req, res) => {
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const paymentFilter = typeof req.query.paymentMethod === 'string' ? req.query.paymentMethod.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const rows = db.prepare('SELECT * FROM orders ORDER BY id DESC').all() as Record<string, unknown>[];
    const orders = rows
      .map((r) => formatOrderRow(db, r, true))
      .filter((o) => {
        if (statusFilter && statusFilter !== 'all' && o.orderStatus !== statusFilter) return false;
        if (paymentFilter && paymentFilter !== 'all' && o.paymentMethod !== paymentFilter) return false;
        if (
          q &&
          !String(o.orderCode).toLowerCase().includes(q) &&
          !String(o.customerName).toLowerCase().includes(q) &&
          !String(o.customerPhone).toLowerCase().includes(q) &&
          !String(o.paymentTrxId).toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });

    res.json({ orders });
  });

  app.patch('/api/admin/orders/:id', requireAdmin, (req, res) => {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }

    const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const nextOrderStatus =
      typeof body.orderStatus === 'string' ? (body.orderStatus as OrderStatus) : (existing.order_status as OrderStatus);
    const nextPaymentStatus =
      typeof body.paymentStatus === 'string'
        ? (body.paymentStatus as PaymentStatus)
        : (existing.payment_status as PaymentStatus);
    const nextDispatchRef =
      typeof body.supplierDispatchRef === 'string'
        ? body.supplierDispatchRef.trim().slice(0, 80)
        : (existing.supplier_dispatch_ref as string);

    if (!VALID_ORDER_STATUSES.includes(nextOrderStatus)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }
    if (!VALID_PAYMENT_STATUSES.includes(nextPaymentStatus)) {
      res.status(400).json({ error: 'Invalid payment status.' });
      return;
    }
    if (!canTransitionOrderStatus(existing.order_status as OrderStatus, nextOrderStatus)) {
      res.status(400).json({
        error: `Cannot transition order from ${existing.order_status} to ${nextOrderStatus}.`,
      });
      return;
    }

    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      // Restock items if cancelling an active order
      if (existing.order_status !== 'cancelled' && nextOrderStatus === 'cancelled') {
        const items = db
          .prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?')
          .all(orderId) as { product_id: number; quantity: number }[];
        const restockStmt = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?');
        for (const item of items) {
          restockStmt.run(item.quantity, item.product_id);
        }
      }

      db.prepare(
        `UPDATE orders
         SET order_status = ?, payment_status = ?, supplier_dispatch_ref = ?, updated_at = ?
         WHERE id = ?`,
      ).run(nextOrderStatus, nextPaymentStatus, nextDispatchRef, now, orderId);

      db.exec('COMMIT');
      const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>;
      res.json({ order: formatOrderRow(db, updated, true) });
    } catch {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Ignore rollback failure
      }
      res.status(500).json({ error: 'Failed to update order.' });
    }
  });

  // Admin Products Management
  app.get('/api/admin/products', requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        `SELECT p.*, s.name as supplier_name, COALESCE(s.lead_time_days, 3) as lead_time_days,
                COALESCE(s.region, 'Unassigned') as supplier_region
         FROM products p
         LEFT JOIN suppliers s ON p.supplier_id = s.id
         ORDER BY p.id DESC`,
      )
      .all() as Record<string, unknown>[];

    const products = rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      sku: r.sku,
      name: r.name,
      category: r.category,
      shortDescription: r.short_description,
      description: r.description,
      specs: safeParseJson(r.specs_json as string, []),
      variants: safeParseJson(r.variants_json as string, ['Standard']),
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
      createdAt: r.created_at,
    }));

    res.json({ products });
  });

  app.post('/api/admin/products', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const sku = typeof body.sku === 'string' ? body.sku.trim().toUpperCase() : '';
    const category = body.category as ProductCategory;
    const shortDescription = typeof body.shortDescription === 'string' ? body.shortDescription.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : shortDescription;
    const priceBdt = Math.round(Number(body.priceBdt));
    const costBdt = Math.round(Number(body.costBdt));
    const compareAtBdt = body.compareAtBdt ? Math.round(Number(body.compareAtBdt)) : null;
    const stock = Math.max(0, Math.round(Number(body.stock ?? 0)));
    const supplierId = body.supplierId ? Number(body.supplierId) : null;
    const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
    const variants = Array.isArray(body.variants) && body.variants.length > 0
      ? body.variants.map((v) => String(v).trim()).filter(Boolean)
      : ['Standard'];
    const specs = Array.isArray(body.specs) ? body.specs : [];

    if (name.length < 2 || sku.length < 3) {
      res.status(400).json({ error: 'Product name and SKU are required.' });
      return;
    }
    if (!VALID_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Invalid product category.' });
      return;
    }
    if (!Number.isFinite(priceBdt) || priceBdt <= 0 || !Number.isFinite(costBdt) || costBdt < 0) {
      res.status(400).json({ error: 'Valid BDT retail price and landed cost are required.' });
      return;
    }
    if (imageUrl && !imageUrl.startsWith('/src/assets/') && !imageUrl.startsWith('https://')) {
      res.status(400).json({ error: 'Image URL must be a valid local asset path or HTTPS URL.' });
      return;
    }

    const baseSlug = slugify(name) || `product-${Date.now()}`;
    const existingSlug = db.prepare('SELECT id FROM products WHERE slug = ?').get(baseSlug);
    const slug = existingSlug ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;
    const now = new Date().toISOString();

    try {
      const result = db
        .prepare(
          `INSERT INTO products (
            slug, sku, name, category, short_description, description,
            specs_json, variants_json, price_bdt, compare_at_bdt, cost_bdt,
            stock, image_url, supplier_id, featured, active, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`,
        )
        .run(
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
          now,
        );

      res.status(201).json({ id: result.lastInsertRowid });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE')) {
        res.status(400).json({ error: 'A product with this SKU already exists.' });
        return;
      }
      res.status(500).json({ error: 'Unable to create product.' });
    }
  });

  app.patch('/api/admin/products/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }

    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : (existing.name as string);
    const category =
      typeof body.category === 'string' && VALID_CATEGORIES.includes(body.category as ProductCategory)
        ? (body.category as ProductCategory)
        : (existing.category as ProductCategory);
    const shortDescription =
      typeof body.shortDescription === 'string'
        ? body.shortDescription.trim()
        : (existing.short_description as string);
    const priceBdt =
      body.priceBdt !== undefined ? Math.round(Number(body.priceBdt)) : (existing.price_bdt as number);
    const costBdt =
      body.costBdt !== undefined ? Math.round(Number(body.costBdt)) : (existing.cost_bdt as number);
    const stock =
      body.stock !== undefined ? Math.max(0, Math.round(Number(body.stock))) : (existing.stock as number);
    const supplierId =
      body.supplierId !== undefined
        ? body.supplierId === null
          ? null
          : Number(body.supplierId)
        : (existing.supplier_id as number | null);
    const active = body.active !== undefined ? (body.active ? 1 : 0) : (existing.active as number);

    if (!Number.isFinite(priceBdt) || priceBdt <= 0 || !Number.isFinite(costBdt) || costBdt < 0) {
      res.status(400).json({ error: 'Invalid price or cost values.' });
      return;
    }

    db.prepare(
      `UPDATE products
       SET name = ?, category = ?, short_description = ?, price_bdt = ?, cost_bdt = ?,
           stock = ?, supplier_id = ?, active = ?
       WHERE id = ?`,
    ).run(name, category, shortDescription, priceBdt, costBdt, stock, supplierId, active, id);

    res.json({ ok: true });
  });

  app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const orderRef = db.prepare('SELECT COUNT(*) as count FROM order_items WHERE product_id = ?').get(id) as {
      count: number;
    };
    if (orderRef.count > 0) {
      // Soft-archive products that belong to existing order history
      db.prepare('UPDATE products SET active = 0 WHERE id = ?').run(id);
      res.json({ ok: true, archived: true });
      return;
    }
    db.prepare('DELETE FROM products WHERE id = ?').run(id);
    res.json({ ok: true, archived: false });
  });

  // Admin Suppliers Management
  app.get('/api/admin/suppliers', requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        `SELECT s.*, COUNT(p.id) as product_count
         FROM suppliers s
         LEFT JOIN products p ON p.supplier_id = s.id AND p.active = 1
         GROUP BY s.id
         ORDER BY s.id ASC`,
      )
      .all() as Record<string, unknown>[];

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
      createdAt: r.created_at,
    }));

    res.json({ suppliers });
  });

  app.post('/api/admin/suppliers', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const region = typeof body.region === 'string' ? body.region.trim() : '';
    const contactName = typeof body.contactName === 'string' ? body.contactName.trim() : '';
    const contactChannel = typeof body.contactChannel === 'string' ? body.contactChannel.trim() : '';
    const leadTimeDays = Math.max(1, Math.min(60, Math.round(Number(body.leadTimeDays ?? 3))));
    const fulfillmentRate = Math.max(50, Math.min(100, Number(body.fulfillmentRate ?? 98.5)));
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : '';

    if (name.length < 2 || code.length < 3 || region.length < 2 || contactName.length < 2) {
      res.status(400).json({ error: 'Supplier name, code, region, and contact person are required.' });
      return;
    }

    try {
      const result = db
        .prepare(
          `INSERT INTO suppliers (
            name, code, region, contact_name, contact_channel,
            lead_time_days, fulfillment_rate, status, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .run(
          name,
          code,
          region,
          contactName,
          contactChannel || 'Portal / WhatsApp',
          leadTimeDays,
          fulfillmentRate,
          notes,
          new Date().toISOString(),
        );
      res.status(201).json({ id: result.lastInsertRowid });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE')) {
        res.status(400).json({ error: 'Supplier code already exists.' });
        return;
      }
      res.status(500).json({ error: 'Failed to create supplier.' });
    }
  });

  app.patch('/api/admin/suppliers/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid supplier ID.' });
      return;
    }
    const existing = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Supplier not found.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : (existing.name as string);
    const region =
      typeof body.region === 'string' && body.region.trim() ? body.region.trim() : (existing.region as string);
    const contactName =
      typeof body.contactName === 'string' && body.contactName.trim()
        ? body.contactName.trim()
        : (existing.contact_name as string);
    const contactChannel =
      typeof body.contactChannel === 'string' && body.contactChannel.trim()
        ? body.contactChannel.trim()
        : (existing.contact_channel as string);
    const leadTimeDays =
      body.leadTimeDays !== undefined
        ? Math.max(1, Math.min(60, Math.round(Number(body.leadTimeDays))))
        : (existing.lead_time_days as number);
    const fulfillmentRate =
      body.fulfillmentRate !== undefined
        ? Math.max(50, Math.min(100, Number(body.fulfillmentRate)))
        : (existing.fulfillment_rate as number);
    const status =
      body.status === 'active' || body.status === 'paused' ? body.status : (existing.status as string);
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : (existing.notes as string);

    db.prepare(
      `UPDATE suppliers
       SET name = ?, region = ?, contact_name = ?, contact_channel = ?,
           lead_time_days = ?, fulfillment_rate = ?, status = ?, notes = ?
       WHERE id = ?`,
    ).run(name, region, contactName, contactChannel, leadTimeDays, fulfillmentRate, status, notes, id);

    res.json({ ok: true });
  });

  app.delete('/api/admin/suppliers/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid supplier ID.' });
      return;
    }
    db.prepare('DELETE FROM suppliers WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // Admin Store Payment Wallet Settings
  app.patch('/api/admin/settings', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const bkash = typeof body.bkashMerchant === 'string' ? body.bkashMerchant.trim() : '';
    const nagad = typeof body.nagadMerchant === 'string' ? body.nagadMerchant.trim() : '';

    if (bkash) {
      db.prepare('INSERT OR REPLACE INTO admin_config (key, value) VALUES (?, ?)').run('bkash_merchant', bkash);
    }
    if (nagad) {
      db.prepare('INSERT OR REPLACE INTO admin_config (key, value) VALUES (?, ?)').run('nagad_merchant', nagad);
    }
    res.json({ ok: true });
  });

  // ===========================================================================
  // VITE / STATIC SERVING
  // ===========================================================================
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vektor BD server running at http://localhost:${PORT}`);
  });
}

startServer();
