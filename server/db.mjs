import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = process.env.WASITA_DATA_DIR || path.join(ROOT_DIR, 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const WA_AUTH_DIR = path.join(DATA_DIR, 'wa-auth');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(WA_AUTH_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'wasita.db'));
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT UNIQUE NOT NULL,
  jid TEXT,
  name TEXT NOT NULL,
  bag_number INTEGER UNIQUE,
  city TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  ai_enabled INTEGER DEFAULT 1,
  is_demo INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now','localtime')),
  updated_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS catalog_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT DEFAULT 'أدوات منزلية',
  supplier_name TEXT DEFAULT 'تاجر محلي',
  supplier_phone TEXT DEFAULT '',
  sku TEXT DEFAULT '',
  cost_sar REAL DEFAULT 0,
  sell_sar REAL DEFAULT 0,
  cost_yer REAL DEFAULT 0,
  sell_yer REAL DEFAULT 0,
  image_url TEXT DEFAULT '',
  keywords TEXT DEFAULT '',
  in_stock INTEGER DEFAULT 1,
  is_demo INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  source_type TEXT DEFAULT 'shein',
  supplier_name TEXT DEFAULT 'SHEIN',
  status TEXT DEFAULT 'collecting',
  coupon_discount_sar REAL DEFAULT 0,
  extra_shipping_sar REAL DEFAULT 0,
  notes TEXT DEFAULT '',
  is_demo INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  batch_id INTEGER REFERENCES batches(id) ON DELETE SET NULL,
  source_type TEXT DEFAULT 'shein',
  supplier_name TEXT DEFAULT 'SHEIN',
  title TEXT NOT NULL,
  sku TEXT DEFAULT '',
  product_url TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  size TEXT DEFAULT '',
  color TEXT DEFAULT '',
  quantity INTEGER DEFAULT 1,
  original_price_sar REAL DEFAULT 0,
  red_price_sar REAL DEFAULT 0,
  commission_sar REAL DEFAULT 0,
  shipping_sar REAL DEFAULT 0,
  unit_cost_sar REAL DEFAULT 0,
  unit_sell_sar REAL DEFAULT 0,
  unit_sell_yer REAL DEFAULT 0,
  total_sell_sar REAL DEFAULT 0,
  total_sell_yer REAL DEFAULT 0,
  status TEXT DEFAULT 'confirmed',
  sorted_at TEXT,
  notes TEXT DEFAULT '',
  is_demo INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  amount_sar REAL DEFAULT 0,
  amount_yer REAL DEFAULT 0,
  currency TEXT DEFAULT 'SAR',
  method TEXT DEFAULT 'كريمي',
  note TEXT DEFAULT '',
  is_demo INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  direction TEXT NOT NULL,
  body TEXT DEFAULT '',
  media_url TEXT DEFAULT '',
  media_type TEXT DEFAULT 'text',
  ai_analysis_json TEXT DEFAULT '',
  status TEXT DEFAULT 'received',
  is_ai INTEGER DEFAULT 0,
  is_demo INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);
`);

export const DEFAULT_SETTINGS = {
  store_name: 'متجري الذكي',
  sar_to_yer_rate: '530',
  usd_to_sar_rate: '3.75',
  shein_commission_type: 'percent',
  shein_commission_value: '15',
  shein_shipping_per_item_sar: '8',
  round_yer_to: '100',
  default_display_currency: 'BOTH',
  bot_mode: 'approve', // 'auto' | 'approve' | 'manual'
  whatsapp_provider: 'baileys', // 'baileys' | 'cloud_api'
  whatsapp_cloud_token: '',
  whatsapp_cloud_phone_id: '',
  whatsapp_cloud_verify_token: 'my_smart_store_verify',
  gemini_api_key: '',
  gemini_model: 'gemini-helium',
  bot_greeting:
    'أهلاً بكِ يا غالية 🌸 أرسلي لي صورة أو رابط المنتج من شي إن (أو أي منتج منزلي أو تجميل) مع المقاس المطلوب، وسأحسب لكِ السعر النهائي بالريال السعودي واليمني فوراً.',
};

const insertSettingStmt = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
  insertSettingStmt.run(k, String(v));
}

export function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const map = { ...DEFAULT_SETTINGS };
  for (const r of rows) map[r.key] = r.value;
  return map;
}

export function updateSettings(updates) {
  const stmt = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const [k, v] of Object.entries(updates)) {
    if (v !== undefined && v !== null) {
      stmt.run(k, String(v));
    }
  }
  return getSettings();
}

export function normalizePhone(raw) {
  if (!raw) return '';
  let digits = String(raw).replace(/@.*$/, '').replace(/\D+/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  return digits;
}

export function getNextBagNumber() {
  const row = db.prepare('SELECT COALESCE(MAX(bag_number), 0) AS max_bag FROM customers').get();
  return Number(row?.max_bag || 0) + 1;
}

export function findOrCreateCustomer({ phone, jid, name }) {
  const cleanPhone = normalizePhone(phone || jid);
  let customer = db.prepare('SELECT * FROM customers WHERE phone = ?').get(cleanPhone);
  if (!customer) {
    const bagNumber = getNextBagNumber();
    const displayName = name?.trim() || `زبونة #${bagNumber}`;
    const res = db
      .prepare('INSERT INTO customers (phone, jid, name, bag_number) VALUES (?, ?, ?, ?)')
      .run(cleanPhone, jid || `${cleanPhone}@s.whatsapp.net`, displayName, bagNumber);
    customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(res.lastInsertRowid);
  } else if (name && name.trim() && customer.name.startsWith('زبونة #')) {
    db.prepare("UPDATE customers SET name = ?, updated_at = datetime('now','localtime') WHERE id = ?").run(name.trim(), customer.id);
    customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customer.id);
  }
  return customer;
}

export function getActiveBatch(sourceType = 'shein', supplierName = 'SHEIN') {
  let batch = db
    .prepare("SELECT * FROM batches WHERE source_type = ? AND status = 'collecting' ORDER BY id DESC LIMIT 1")
    .get(sourceType);
  if (!batch) {
    const countRow = db.prepare('SELECT COUNT(*) AS c FROM batches').get();
    const num = Number(countRow?.c || 0) + 1;
    const title = sourceType === 'shein' ? `دفعة شي إن #${num}` : `دفعة ${supplierName} #${num}`;
    const res = db
      .prepare('INSERT INTO batches (name, source_type, supplier_name, status) VALUES (?, ?, ?, ?)')
      .run(title, sourceType, supplierName, 'collecting');
    batch = db.prepare('SELECT * FROM batches WHERE id = ?').get(res.lastInsertRowid);
  }
  return batch;
}

export function getCustomerSummary(customerId) {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
  if (!customer) return null;

  const items = db
    .prepare("SELECT * FROM order_items WHERE customer_id = ? AND status != 'cancelled' ORDER BY id DESC")
    .all(customerId);

  const payments = db
    .prepare('SELECT * FROM payments WHERE customer_id = ? ORDER BY id DESC')
    .all(customerId);

  const settings = getSettings();
  const rate = Number(settings.sar_to_yer_rate || 530);

  let totalSar = 0;
  let totalYer = 0;
  let confirmedCount = 0;
  let sortedCount = 0;
  for (const it of items) {
    if (it.status !== 'quoted') {
      totalSar += Number(it.total_sell_sar || 0);
      totalYer += Number(it.total_sell_yer || 0);
      confirmedCount += Number(it.quantity || 1);
      if (it.status === 'sorted' || it.status === 'delivered') {
        sortedCount += Number(it.quantity || 1);
      }
    }
  }

  let paidSar = 0;
  let paidYer = 0;
  for (const p of payments) {
    paidSar += Number(p.amount_sar || 0);
    paidYer += Number(p.amount_yer || 0);
  }

  const remainingSar = Math.max(0, Number((totalSar - paidSar).toFixed(2)));
  const remainingYer = Math.max(0, Math.round(totalYer - paidYer));

  return {
    ...customer,
    items,
    payments,
    totals: {
      confirmed_count: confirmedCount,
      sorted_count: sortedCount,
      total_sar: Number(totalSar.toFixed(2)),
      total_yer: Math.round(totalYer),
      paid_sar: Number(paidSar.toFixed(2)),
      paid_yer: Math.round(paidYer),
      remaining_sar: remainingSar,
      remaining_yer: remainingYer,
      sar_to_yer_rate: rate,
    },
  };
}

export function seedDemoDataIfEmpty() {
  // Production mode: start clean with zero fake customers, messages, or orders.
}

export function clearDemoData() {
  db.exec('DELETE FROM messages WHERE is_demo = 1;');
  db.exec('DELETE FROM payments WHERE is_demo = 1;');
  db.exec('DELETE FROM order_items WHERE is_demo = 1;');
  db.exec('DELETE FROM catalog_items WHERE is_demo = 1;');
  db.exec('DELETE FROM batches WHERE is_demo = 1;');
  db.exec('DELETE FROM customers WHERE is_demo = 1;');
}

export function resetAllStoreData() {
  db.exec('DELETE FROM messages;');
  db.exec('DELETE FROM payments;');
  db.exec('DELETE FROM order_items;');
  db.exec('DELETE FROM catalog_items;');
  db.exec('DELETE FROM batches;');
  db.exec('DELETE FROM customers;');
}
