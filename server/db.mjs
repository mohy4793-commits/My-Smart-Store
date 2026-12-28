import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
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
  whatsapp_cloud_verify_token: 'wasita_verify_2026',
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
  const existing = db.prepare('SELECT COUNT(*) AS c FROM customers').get();
  if (Number(existing?.c || 0) > 0) return;

  const b1 = db
    .prepare("INSERT INTO batches (name, source_type, supplier_name, status, coupon_discount_sar, extra_shipping_sar, notes, is_demo) VALUES (?, 'shein', 'SHEIN', 'arrived', 45, 25, 'وصلت الشحنة وجاهزة للفرز بالكاميرا', 1)")
    .run('دفعة شي إن #1 (وصلت للفرز)').lastInsertRowid;

  const b2 = db
    .prepare("INSERT INTO batches (name, source_type, supplier_name, status, is_demo) VALUES (?, 'shein', 'SHEIN', 'collecting', 1)")
    .run('دفعة شي إن #2 (جاري التجميع)').lastInsertRowid;

  const b3 = db
    .prepare("INSERT INTO batches (name, source_type, supplier_name, status, is_demo) VALUES (?, 'supplier', 'تاجر أدوات المنزل والتجميل', 'collecting', 1)")
    .run('دفعة التجار المحليين #1').lastInsertRowid;

  const c1 = db
    .prepare("INSERT INTO customers (phone, jid, name, bag_number, city, notes, ai_enabled, is_demo) VALUES ('967771234501', '967771234501@s.whatsapp.net', 'أم سارة الحمادي', 1, 'صنعاء', 'زبونة دائمة - تفضل الدفع بالريال اليمني', 1, 1)")
    .run().lastInsertRowid;

  const c2 = db
    .prepare("INSERT INTO customers (phone, jid, name, bag_number, city, notes, ai_enabled, is_demo) VALUES ('967772345602', '967772345602@s.whatsapp.net', 'نورة الأصبحي', 2, 'عدن', 'تفضل الدفع بالريال السعودي', 1, 1)")
    .run().lastInsertRowid;

  const c3 = db
    .prepare("INSERT INTO customers (phone, jid, name, bag_number, city, notes, ai_enabled, is_demo) VALUES ('967773456703', '967773456703@s.whatsapp.net', 'أم عبدالله', 3, 'مأرب', 'تطلب أدوات منزلية ومستحضرات تجميل', 1, 1)")
    .run().lastInsertRowid;

  // Demo wholesaler catalog items (homeware & cosmetics)
  const insertCat = db.prepare(`
    INSERT INTO catalog_items (title, category, supplier_name, supplier_phone, sku, cost_sar, sell_sar, cost_yer, sell_yer, image_url, keywords, in_stock, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 1, 1)
  `);
  insertCat.run('طقم منظمات مطبخ أكريليك 6 قطع', 'أدوات منزلية', 'مؤسسة البيت الأنيق', '967770001111', 'HM-101', 42, 55, 22260, 29200, 'منظمات,مطبخ,أكريليك,علب,بهارات');
  insertCat.run('مقلاة هوائية سيراميك غير لاصقة 28 سم', 'أدوات منزلية', 'مؤسسة البيت الأنيق', '967770001111', 'HM-102', 65, 82, 34450, 43500, 'مقلاة,طاوة,سيراميك,طبخ,مطبخ');
  insertCat.run('سيروم فيتامين سي الأصلي لتفتيح البشرة 30 مل', 'أدوات تجميل', 'تاجر الجمال للتجميل', '967770002222', 'BT-201', 28, 38, 14840, 20100, 'سيروم,فيتامين سي,بشرة,تفتيح,تجميل');
  insertCat.run('طقم أرواج مات ثابتة 6 ألوان نود', 'أدوات تجميل', 'تاجر الجمال للتجميل', '967770002222', 'BT-202', 35, 48, 18550, 25400, 'روج,أرواج,مكياج,شفاه,نود,تجميل');
  insertCat.run('مرطب وملمع شفاه كوري بالكولاجين', 'عطور وعناية', 'تاجر الجمال للتجميل', '967770002222', 'BT-203', 18, 25, 9540, 13300, 'مرطب,شفاه,كوري,كولاجين,قلوس');

  // Demo order items (some arrived ready for barcode sorting, some collecting!)
  const insertItem = db.prepare(`
    INSERT INTO order_items (
      customer_id, batch_id, source_type, supplier_name, title, sku, product_url, image_url,
      size, color, quantity, original_price_sar, red_price_sar, commission_sar, shipping_sar,
      unit_cost_sar, unit_sell_sar, unit_sell_yer, total_sell_sar, total_sell_yer, status, notes, is_demo
    ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  insertItem.run(
    c1, b1, 'shein', 'SHEIN', 'فستان سهرة ناعم بكسرات - شي إن', 'sz240815482910',
    'https://ar.shein.com/item-sz240815482910.html', 'M', 'بيج فاتح', 1,
    110, 78, 11.7, 8, 78, 97.7, 51800, 97.7, 51800, 'arrived', 'جاهز للفرز - جربي مسح الكود sz240815482910'
  );
  insertItem.run(
    c1, b1, 'shein', 'SHEIN', 'حقيبة يد جلدية أنيقة مع سلسلة ذهبية', 'sg240902119384',
    'https://ar.shein.com/item-sg240902119384.html', 'مقاس واحد', 'أسود', 1,
    68, 49, 7.35, 8, 49, 64.35, 34100, 64.35, 34100, 'arrived', 'جاهز للفرز - كود sg240902119384'
  );
  insertItem.run(
    c2, b1, 'shein', 'SHEIN', 'طقم بيجامة قطن نسائي مريح قطعتين', 'si241011774520',
    'https://ar.shein.com/item-si241011774520.html', 'L', 'وردي هادئ', 2,
    85, 58, 8.7, 8, 58, 74.7, 39600, 149.4, 79200, 'arrived', 'قطعتان لنورة - كود si241011774520'
  );
  insertItem.run(
    c2, b2, 'shein', 'SHEIN', 'حذاء رياضي نسائي خفيف للمشي', 'sx241120334812',
    'https://ar.shein.com/item-sx241120334812.html', '38', 'أبيض', 1,
    120, 84, 12.6, 8, 84, 104.6, 55400, 104.6, 55400, 'confirmed', 'ضمن الدفعة الجديدة'
  );
  insertItem.run(
    c3, b3, 'supplier', 'مؤسسة البيت الأنيق', 'طقم منظمات مطبخ أكريليك 6 قطع', 'HM-101',
    '', 'قياسي', 'شفاف', 2,
    55, 42, 13, 0, 42, 55, 29200, 110, 58400, 'confirmed', 'طلب تاجر محلي'
  );
  insertItem.run(
    c3, b3, 'supplier', 'تاجر الجمال للتجميل', 'سيروم فيتامين سي الأصلي لتفتيح البشرة 30 مل', 'BT-201',
    '', '30ml', '-', 1,
    38, 28, 10, 0, 28, 38, 20100, 38, 20100, 'confirmed', 'طلب أدوات تجميل'
  );

  // Demo deposit payments
  const insertPay = db.prepare(`
    INSERT INTO payments (customer_id, amount_sar, amount_yer, currency, method, note, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `);
  insertPay.run(c1, 94.34, 50000, 'YER', 'كريمي', 'عربون مقدم عبر الكريمي');
  insertPay.run(c2, 100, 53000, 'SAR', 'حوالة', 'عربون بالريال السعودي');

  // Demo WhatsApp messages (including a pending AI draft ready for wife's 1-click approval!)
  const insertMsg = db.prepare(`
    INSERT INTO messages (customer_id, direction, body, media_type, ai_analysis_json, status, is_ai, is_demo)
    VALUES (?, ?, ?, 'text', ?, ?, ?, 1)
  `);
  insertMsg.run(c1, 'in', 'السلام عليكم يا أختي، كم وصل إجمالي حسابي مع العربون؟', '', 'received', 0);
  insertMsg.run(
    c1,
    'out',
    'وعليكم السلام أهلاً أم سارة 🌸\nإجمالي طلباتك: 162.05 ر.س (85,900 ر.ي)\nالمدفوع (عربون): 50,000 ر.ي (94.34 ر.س)\nالمتبقي عليكِ: 35,900 ر.ي (67.71 ر.س)\nوطلباتك وصلت وجاري فرزها الآن ✨',
    JSON.stringify({ intent: 'check_balance', confidence: 0.98 }),
    'draft',
    1
  );
  insertMsg.run(c3, 'in', 'أبغى أضيف كمان طقم أرواج مات نود لطلبي بكم سعره؟', '', 'received', 0);
  insertMsg.run(
    c3,
    'out',
    'أهلاً أم عبدالله 🌸\nطقم أرواج مات ثابتة 6 ألوان نود (من تاجر الجمال للتجميل):\nالسعر: 48 ر.س (25,400 ر.ي)\nإذا تحبي أضيفه لسلتك ردي بـ «اعتمدي» 💄✨',
    JSON.stringify({ intent: 'price_inquiry', matched_catalog_sku: 'BT-202', sell_sar: 48, sell_yer: 25400 }),
    'draft',
    1
  );
}

export function clearDemoData() {
  db.exec('DELETE FROM messages WHERE is_demo = 1;');
  db.exec('DELETE FROM payments WHERE is_demo = 1;');
  db.exec('DELETE FROM order_items WHERE is_demo = 1;');
  db.exec('DELETE FROM catalog_items WHERE is_demo = 1;');
  db.exec('DELETE FROM batches WHERE is_demo = 1;');
  db.exec('DELETE FROM customers WHERE is_demo = 1;');
}

seedDemoDataIfEmpty();
