import {
  Batch,
  CatalogItem,
  ChatMessage,
  Customer,
  DashboardData,
  OrderItem,
  Payment,
  SettingsMap,
  WhatsAppStatus,
} from './types';

const STORAGE_KEY = 'my_smart_store_demo_v1';

interface DemoState {
  nextId: number;
  settings: SettingsMap;
  customers: Customer[];
  catalog: CatalogItem[];
  batches: Batch[];
  items: OrderItem[];
  payments: Payment[];
  messages: ChatMessage[];
}

function nowStr() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function createInitialState(): DemoState {
  return {
    nextId: 100,
    settings: {
      store_name: 'متجري الذكي',
      sar_to_yer_rate: '530',
      usd_to_sar_rate: '3.75',
      shein_commission_type: 'percent',
      shein_commission_value: '15',
      shein_shipping_per_item_sar: '8',
      round_yer_to: '100',
      default_display_currency: 'BOTH',
      bot_mode: 'approve',
      whatsapp_provider: 'baileys',
      whatsapp_cloud_token: '',
      whatsapp_cloud_phone_id: '',
      whatsapp_cloud_verify_token: 'wasita_verify_2026',
      gemini_api_key: '',
      gemini_model: 'gemini-helium',
      bot_greeting:
        'أهلاً بكِ يا غالية 🌸 أرسلي لي صورة أو رابط المنتج من شي إن (أو أي منتج منزلي أو تجميل) مع المقاس المطلوب، وسأحسب لكِ السعر النهائي بالريال السعودي واليمني فوراً.',
    },
    customers: [
      {
        id: 1,
        phone: '967771234501',
        jid: '967771234501@s.whatsapp.net',
        name: 'أم سارة الحمادي',
        bag_number: 1,
        city: 'صنعاء',
        notes: 'زبونة دائمة - تفضل الدفع بالريال اليمني',
        ai_enabled: 1,
        created_at: nowStr(),
        updated_at: nowStr(),
      },
      {
        id: 2,
        phone: '967772345602',
        jid: '967772345602@s.whatsapp.net',
        name: 'نورة الأصبحي',
        bag_number: 2,
        city: 'عدن',
        notes: 'تفضل الدفع بالريال السعودي',
        ai_enabled: 1,
        created_at: nowStr(),
        updated_at: nowStr(),
      },
      {
        id: 3,
        phone: '967773456703',
        jid: '967773456703@s.whatsapp.net',
        name: 'أم عبدالله',
        bag_number: 3,
        city: 'مأرب',
        notes: 'تطلب أدوات منزلية ومستحضرات تجميل',
        ai_enabled: 1,
        created_at: nowStr(),
        updated_at: nowStr(),
      },
    ],
    catalog: [
      {
        id: 1,
        title: 'طقم منظمات مطبخ أكريليك 6 قطع',
        category: 'أدوات منزلية',
        supplier_name: 'مؤسسة البيت الأنيق',
        supplier_phone: '967770001111',
        sku: 'HM-101',
        cost_sar: 42,
        sell_sar: 55,
        cost_yer: 22260,
        sell_yer: 29200,
        image_url: '',
        keywords: 'منظمات,مطبخ,أكريليك,علب,بهارات',
        in_stock: 1,
      },
      {
        id: 2,
        title: 'مقلاة هوائية سيراميك غير لاصقة 28 سم',
        category: 'أدوات منزلية',
        supplier_name: 'مؤسسة البيت الأنيق',
        supplier_phone: '967770001111',
        sku: 'HM-102',
        cost_sar: 65,
        sell_sar: 82,
        cost_yer: 34450,
        sell_yer: 43500,
        image_url: '',
        keywords: 'مقلاة,طاوة,سيراميك,طبخ,مطبخ',
        in_stock: 1,
      },
      {
        id: 3,
        title: 'سيروم فيتامين سي الأصلي لتفتيح البشرة 30 مل',
        category: 'أدوات تجميل',
        supplier_name: 'تاجر الجمال للتجميل',
        supplier_phone: '967770002222',
        sku: 'BT-201',
        cost_sar: 28,
        sell_sar: 38,
        cost_yer: 14840,
        sell_yer: 20100,
        image_url: '',
        keywords: 'سيروم,فيتامين سي,بشرة,تفتيح,تجميل',
        in_stock: 1,
      },
      {
        id: 4,
        title: 'طقم أرواج مات ثابتة 6 ألوان نود',
        category: 'أدوات تجميل',
        supplier_name: 'تاجر الجمال للتجميل',
        supplier_phone: '967770002222',
        sku: 'BT-202',
        cost_sar: 35,
        sell_sar: 48,
        cost_yer: 18550,
        sell_yer: 25400,
        image_url: '',
        keywords: 'روج,أرواج,مكياج,شفاه,نود,تجميل',
        in_stock: 1,
      },
    ],
    batches: [
      {
        id: 1,
        name: 'دفعة شي إن #1 (وصلت للفرز)',
        source_type: 'shein',
        supplier_name: 'SHEIN',
        status: 'arrived',
        coupon_discount_sar: 45,
        extra_shipping_sar: 25,
        notes: 'وصلت الشحنة وجاهزة للفرز بالكاميرا',
        created_at: nowStr(),
        items: [],
        metrics: { pieces: 0, sortedPieces: 0, totalSellSar: 0, totalSellYer: 0, totalCostSar: 0, netProfitSar: 0, netProfitYer: 0 },
      },
      {
        id: 2,
        name: 'دفعة شي إن #2 (جاري التجميع)',
        source_type: 'shein',
        supplier_name: 'SHEIN',
        status: 'collecting',
        coupon_discount_sar: 0,
        extra_shipping_sar: 0,
        notes: '',
        created_at: nowStr(),
        items: [],
        metrics: { pieces: 0, sortedPieces: 0, totalSellSar: 0, totalSellYer: 0, totalCostSar: 0, netProfitSar: 0, netProfitYer: 0 },
      },
      {
        id: 3,
        name: 'دفعة التجار المحليين #1',
        source_type: 'supplier',
        supplier_name: 'تاجر أدوات المنزل والتجميل',
        status: 'collecting',
        coupon_discount_sar: 0,
        extra_shipping_sar: 0,
        notes: '',
        created_at: nowStr(),
        items: [],
        metrics: { pieces: 0, sortedPieces: 0, totalSellSar: 0, totalSellYer: 0, totalCostSar: 0, netProfitSar: 0, netProfitYer: 0 },
      },
    ],
    items: [
      {
        id: 1,
        customer_id: 1,
        batch_id: 1,
        source_type: 'shein',
        supplier_name: 'SHEIN',
        title: 'فستان سهرة ناعم بكسرات - شي إن',
        sku: 'sz240815482910',
        product_url: 'https://ar.shein.com/item-sz240815482910.html',
        image_url: '',
        size: 'M',
        color: 'بيج فاتح',
        quantity: 1,
        original_price_sar: 110,
        red_price_sar: 78,
        commission_sar: 11.7,
        shipping_sar: 8,
        unit_cost_sar: 78,
        unit_sell_sar: 97.7,
        unit_sell_yer: 51800,
        total_sell_sar: 97.7,
        total_sell_yer: 51800,
        status: 'arrived',
        sorted_at: null,
        notes: 'جربي مسح الكود sz240815482910 في ماسح الفرز',
        created_at: nowStr(),
      },
      {
        id: 2,
        customer_id: 1,
        batch_id: 1,
        source_type: 'shein',
        supplier_name: 'SHEIN',
        title: 'حقيبة يد جلدية أنيقة مع سلسلة ذهبية',
        sku: 'sg240902119384',
        product_url: 'https://ar.shein.com/item-sg240902119384.html',
        image_url: '',
        size: 'مقاس واحد',
        color: 'أسود',
        quantity: 1,
        original_price_sar: 68,
        red_price_sar: 49,
        commission_sar: 7.35,
        shipping_sar: 8,
        unit_cost_sar: 49,
        unit_sell_sar: 64.35,
        unit_sell_yer: 34100,
        total_sell_sar: 64.35,
        total_sell_yer: 34100,
        status: 'arrived',
        sorted_at: null,
        notes: '',
        created_at: nowStr(),
      },
      {
        id: 3,
        customer_id: 2,
        batch_id: 1,
        source_type: 'shein',
        supplier_name: 'SHEIN',
        title: 'طقم بيجامة قطن نسائي مريح قطعتين',
        sku: 'si241011774520',
        product_url: 'https://ar.shein.com/item-si241011774520.html',
        image_url: '',
        size: 'L',
        color: 'وردي هادئ',
        quantity: 2,
        original_price_sar: 85,
        red_price_sar: 58,
        commission_sar: 8.7,
        shipping_sar: 8,
        unit_cost_sar: 58,
        unit_sell_sar: 74.7,
        unit_sell_yer: 39600,
        total_sell_sar: 149.4,
        total_sell_yer: 79200,
        status: 'arrived',
        sorted_at: null,
        notes: '',
        created_at: nowStr(),
      },
      {
        id: 4,
        customer_id: 2,
        batch_id: 2,
        source_type: 'shein',
        supplier_name: 'SHEIN',
        title: 'حذاء رياضي نسائي خفيف للمشي',
        sku: 'sx241120334812',
        product_url: 'https://ar.shein.com/item-sx241120334812.html',
        image_url: '',
        size: '38',
        color: 'أبيض',
        quantity: 1,
        original_price_sar: 120,
        red_price_sar: 84,
        commission_sar: 12.6,
        shipping_sar: 8,
        unit_cost_sar: 84,
        unit_sell_sar: 104.6,
        unit_sell_yer: 55400,
        total_sell_sar: 104.6,
        total_sell_yer: 55400,
        status: 'confirmed',
        sorted_at: null,
        notes: '',
        created_at: nowStr(),
      },
      {
        id: 5,
        customer_id: 3,
        batch_id: 3,
        source_type: 'supplier',
        supplier_name: 'مؤسسة البيت الأنيق',
        title: 'طقم منظمات مطبخ أكريليك 6 قطع',
        sku: 'HM-101',
        product_url: '',
        image_url: '',
        size: 'قياسي',
        color: 'شفاف',
        quantity: 2,
        original_price_sar: 55,
        red_price_sar: 42,
        commission_sar: 13,
        shipping_sar: 0,
        unit_cost_sar: 42,
        unit_sell_sar: 55,
        unit_sell_yer: 29200,
        total_sell_sar: 110,
        total_sell_yer: 58400,
        status: 'confirmed',
        sorted_at: null,
        notes: '',
        created_at: nowStr(),
      },
      {
        id: 6,
        customer_id: 3,
        batch_id: 3,
        source_type: 'supplier',
        supplier_name: 'تاجر الجمال للتجميل',
        title: 'سيروم فيتامين سي الأصلي لتفتيح البشرة 30 مل',
        sku: 'BT-201',
        product_url: '',
        image_url: '',
        size: '30ml',
        color: '-',
        quantity: 1,
        original_price_sar: 38,
        red_price_sar: 28,
        commission_sar: 10,
        shipping_sar: 0,
        unit_cost_sar: 28,
        unit_sell_sar: 38,
        unit_sell_yer: 20100,
        total_sell_sar: 38,
        total_sell_yer: 20100,
        status: 'confirmed',
        sorted_at: null,
        notes: '',
        created_at: nowStr(),
      },
    ],
    payments: [
      { id: 1, customer_id: 1, amount_sar: 94.34, amount_yer: 50000, currency: 'YER', method: 'كريمي', note: 'عربون مقدم عبر الكريمي', created_at: nowStr() },
      { id: 2, customer_id: 2, amount_sar: 100, amount_yer: 53000, currency: 'SAR', method: 'حوالة', note: 'عربون بالريال السعودي', created_at: nowStr() },
    ],
    messages: [
      { id: 1, customer_id: 1, direction: 'in', body: 'السلام عليكم يا أختي، كم وصل إجمالي حسابي مع العربون؟', media_url: '', media_type: 'text', ai_analysis_json: '', status: 'received', is_ai: 0, created_at: nowStr() },
      {
        id: 2,
        customer_id: 1,
        direction: 'out',
        body: 'وعليكم السلام أهلاً أم سارة 🌸\nإجمالي طلباتك: 162.05 ر.س (85,900 ر.ي)\nالمدفوع (عربون): 50,000 ر.ي (94.34 ر.س)\nالمتبقي عليكِ: 35,900 ر.ي (67.71 ر.س)\nوطلباتك وصلت وجاري فرزها الآن ✨',
        media_url: '',
        media_type: 'text',
        ai_analysis_json: '{"intent":"check_balance"}',
        status: 'draft',
        is_ai: 1,
        created_at: nowStr(),
      },
      { id: 3, customer_id: 3, direction: 'in', body: 'أبغى أضيف كمان طقم أرواج مات نود لطلبي بكم سعره؟', media_url: '', media_type: 'text', ai_analysis_json: '', status: 'received', is_ai: 0, created_at: nowStr() },
      {
        id: 4,
        customer_id: 3,
        direction: 'out',
        body: 'أهلاً أم عبدالله 🌸\nطقم أرواج مات ثابتة 6 ألوان نود (من تاجر الجمال للتجميل):\nالسعر: 48 ر.س (25,400 ر.ي)\nإذا تحبي أضيفه لسلتك ردي بـ «اعتمدي» 💄✨',
        media_url: '',
        media_type: 'text',
        ai_analysis_json: '{"intent":"price_inquiry","matched_catalog_sku":"BT-202"}',
        status: 'draft',
        is_ai: 1,
        created_at: nowStr(),
      },
    ],
  };
}

function loadState(): DemoState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  const init = createInitialState();
  saveState(init);
  return init;
}

function saveState(st: DemoState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
  } catch {
    // ignore
  }
}

function roundYer(amount: number, step: number) {
  if (step <= 1) return Math.round(amount);
  return Math.round(amount / step) * step;
}

function calcPricing(st: DemoState, redPrice: number, sourceCurrency = 'SAR', quantity = 1) {
  const s = st.settings;
  const sarToYer = Number(s.sar_to_yer_rate || 530);
  const usdToSar = Number(s.usd_to_sar_rate || 3.75);
  const commVal = Number(s.shein_commission_value || 15);
  const shipping = Number(s.shein_shipping_per_item_sar || 8);
  const step = Number(s.round_yer_to || 100);
  const redSar = sourceCurrency === 'USD' ? redPrice * usdToSar : redPrice;
  const commSar = s.shein_commission_type === 'fixed' ? commVal : (redSar * commVal) / 100;
  const unitSellSar = Number((redSar + commSar + shipping).toFixed(2));
  const unitSellYer = roundYer(unitSellSar * sarToYer, step);
  const qty = Math.max(1, quantity);
  return {
    original_price_sar: Number(redSar.toFixed(2)),
    red_price_sar: Number(redSar.toFixed(2)),
    commission_sar: Number(commSar.toFixed(2)),
    shipping_sar: shipping,
    unit_cost_sar: Number(redSar.toFixed(2)),
    unit_sell_sar: unitSellSar,
    unit_sell_yer: unitSellYer,
    total_sell_sar: Number((unitSellSar * qty).toFixed(2)),
    total_sell_yer: roundYer(unitSellSar * qty * sarToYer, step),
    net_profit_sar: Number((commSar * qty).toFixed(2)),
    net_profit_yer: roundYer(commSar * qty * sarToYer, step),
    quantity: qty,
  };
}

function customerSummary(st: DemoState, id: number): Customer | null {
  const c = st.customers.find((x) => x.id === id);
  if (!c) return null;
  const items = st.items.filter((i) => i.customer_id === id && i.status !== 'cancelled').sort((a, b) => b.id - a.id);
  const payments = st.payments.filter((p) => p.customer_id === id).sort((a, b) => b.id - a.id);
  const active = items.filter((i) => i.status !== 'quoted');
  const totalSar = active.reduce((s, i) => s + Number(i.total_sell_sar || 0), 0);
  const totalYer = active.reduce((s, i) => s + Number(i.total_sell_yer || 0), 0);
  const paidSar = payments.reduce((s, p) => s + Number(p.amount_sar || 0), 0);
  const paidYer = payments.reduce((s, p) => s + Number(p.amount_yer || 0), 0);
  return {
    ...c,
    items,
    payments,
    totals: {
      confirmed_count: active.reduce((s, i) => s + i.quantity, 0),
      sorted_count: active.filter((i) => i.status === 'sorted' || i.status === 'delivered').reduce((s, i) => s + i.quantity, 0),
      total_sar: Number(totalSar.toFixed(2)),
      total_yer: Math.round(totalYer),
      paid_sar: Number(paidSar.toFixed(2)),
      paid_yer: Math.round(paidYer),
      remaining_sar: Math.max(0, Number((totalSar - paidSar).toFixed(2))),
      remaining_yer: Math.max(0, Math.round(totalYer - paidYer)),
      sar_to_yer_rate: Number(st.settings.sar_to_yer_rate || 530),
    },
  };
}

function readBody(options: RequestInit): Record<string, any> {
  if (!options.body) return {};
  if (options.body instanceof FormData) {
    const obj: Record<string, any> = {};
    options.body.forEach((v, k) => {
      if (typeof v === 'string') obj[k] = v;
    });
    return obj;
  }
  try {
    return JSON.parse(String(options.body));
  } catch {
    return {};
  }
}

export async function handleDemoRequest(url: string, options: RequestInit = {}): Promise<any> {
  const method = (options.method || 'GET').toUpperCase();
  const [pathname, qs] = url.split('?');
  const params = new URLSearchParams(qs || '');
  const body = readBody(options);
  const st = loadState();
  const rate = Number(st.settings.sar_to_yer_rate || 530);

  const waStatus: WhatsAppStatus = {
    provider: st.settings.whatsapp_provider,
    status: 'disconnected',
    qrDataUrl: '',
    phoneInfo: null,
    lastError: 'أنتِ في وضع المعاينة التفاعلية عبر المتصفح (GitHub Pages). لتفعيل الربط الحقيقي بواتساب بمسح QR، حمّلي المشروع وشغّلي «تشغيل_متجري_الذكي.bat» على الكمبيوتر.',
    botMode: st.settings.bot_mode,
  };

  if (pathname === '/api/dashboard') {
    const active = st.items.filter((i) => i.status !== 'quoted' && i.status !== 'cancelled');
    const revSar = active.reduce((s, i) => s + i.total_sell_sar, 0);
    const revYer = active.reduce((s, i) => s + i.total_sell_yer, 0);
    const costSar = active.reduce((s, i) => s + i.unit_cost_sar * i.quantity, 0);
    const profitSar = active.reduce((s, i) => s + i.commission_sar * i.quantity, 0);
    const paidSar = st.payments.reduce((s, p) => s + p.amount_sar, 0);
    const paidYer = st.payments.reduce((s, p) => s + p.amount_yer, 0);
    const drafts = st.messages
      .filter((m) => m.status === 'draft')
      .sort((a, b) => b.id - a.id)
      .map((m) => {
        const c = st.customers.find((x) => x.id === m.customer_id);
        return { ...m, customer_name: c?.name, customer_phone: c?.phone, bag_number: c?.bag_number };
      });
    const out: DashboardData = {
      whatsapp: waStatus,
      settings: {
        store_name: st.settings.store_name,
        sar_to_yer_rate: rate,
        bot_mode: st.settings.bot_mode,
        has_gemini_key: Boolean(st.settings.gemini_api_key),
      },
      stats: {
        customersCount: st.customers.length,
        totalPieces: active.reduce((s, i) => s + i.quantity, 0),
        pendingDrafts: drafts.length,
        quotedItems: st.items.filter((i) => i.status === 'quoted').length,
        awaitingSort: active.filter((i) => i.status === 'arrived').reduce((s, i) => s + i.quantity, 0),
        sortedItems: active.filter((i) => i.status === 'sorted' || i.status === 'delivered').reduce((s, i) => s + i.quantity, 0),
        catalogCount: st.catalog.length,
        batchesCount: st.batches.length,
        totalRevenueSar: Number(revSar.toFixed(2)),
        totalRevenueYer: Math.round(revYer),
        totalCostSar: Number(costSar.toFixed(2)),
        totalProfitSar: Number(profitSar.toFixed(2)),
        totalProfitYer: Math.round(profitSar * rate),
        totalPaidSar: Number(paidSar.toFixed(2)),
        totalPaidYer: Math.round(paidYer),
        totalRemainingSar: Math.max(0, Number((revSar - paidSar).toFixed(2))),
        totalRemainingYer: Math.max(0, Math.round(revYer - paidYer)),
      },
      recentDrafts: drafts.slice(0, 10),
    };
    return out;
  }

  if (pathname === '/api/whatsapp/status' || pathname === '/api/whatsapp/connect' || pathname === '/api/whatsapp/disconnect') {
    return waStatus;
  }

  if (pathname === '/api/settings') {
    if (method === 'PUT') {
      st.settings = { ...st.settings, ...body };
      saveState(st);
    }
    return st.settings;
  }

  if (pathname === '/api/demo/clear') {
    st.customers = [];
    st.items = [];
    st.payments = [];
    st.messages = [];
    st.catalog = [];
    st.batches = [];
    saveState(st);
    return { ok: true };
  }

  if (pathname === '/api/demo/restore') {
    const fresh = createInitialState();
    saveState(fresh);
    return { ok: true };
  }

  if (pathname === '/api/shein/lookup') {
    const red = Number(body.manualRedPrice || 0);
    const pricing = red > 0 ? calcPricing(st, red, body.sourceCurrency || 'SAR', Number(body.quantity || 1)) : null;
    const suggestedReply = pricing
      ? `أهلاً بكِ يا غالية 🌸\n❤️ السعر الأحمر بالموقع: ${pricing.red_price_sar} ر.س\n💰 السعر النهائي شامل العمولة والشحن: *${pricing.unit_sell_sar} ر.س (${pricing.unit_sell_yer.toLocaleString('en-US')} ر.ي)*\n\nإذا تحبي أضيفه لسلتك ردي بـ *«اعتمدي»* مع المقاس واللون ✨`
      : '';
    return {
      info: {
        ok: red > 0,
        url: body.url || '',
        sku: body.sku || '',
        title: body.sku ? `منتج شي إن (${body.sku})` : 'منتج شي إن',
        redPrice: red,
        error: red <= 0 ? 'في وضع المعاينة بالمتصفح أدخلي السعر الأحمر مباشرة لحسابه بالريال السعودي واليمني فوراً.' : undefined,
      },
      pricing,
      suggestedReply,
    };
  }

  if (pathname === '/api/chats') {
    return st.customers.map((c) => {
      const msgs = st.messages.filter((m) => m.customer_id === c.id);
      const last = msgs[msgs.length - 1];
      return {
        ...c,
        last_message: last?.body || '',
        last_message_at: last?.created_at || c.updated_at,
        draft_count: msgs.filter((m) => m.status === 'draft').length,
      };
    });
  }

  const chatMsgsMatch = pathname.match(/^\/api\/chats\/(\d+)\/messages$/);
  if (chatMsgsMatch) {
    const cid = Number(chatMsgsMatch[1]);
    return {
      customer: customerSummary(st, cid),
      messages: st.messages.filter((m) => m.customer_id === cid),
    };
  }

  const chatSendMatch = pathname.match(/^\/api\/chats\/(\d+)\/send$/);
  if (chatSendMatch && method === 'POST') {
    const cid = Number(chatSendMatch[1]);
    const msg: ChatMessage = {
      id: ++st.nextId,
      customer_id: cid,
      direction: 'out',
      body: body.body || '',
      media_url: '',
      media_type: 'text',
      ai_analysis_json: '',
      status: 'sent',
      is_ai: 0,
      created_at: nowStr(),
    };
    st.messages.push(msg);
    saveState(st);
    return { ok: true, message: msg, delivery: { delivered: false, channel: 'demo' } };
  }

  if (pathname === '/api/whatsapp/simulate' && method === 'POST') {
    let c = st.customers.find((x) => x.phone === body.phone || x.name === body.name);
    if (!c) {
      const bag = Math.max(0, ...st.customers.map((x) => x.bag_number)) + 1;
      c = {
        id: ++st.nextId,
        phone: body.phone || `96777000${bag}`,
        jid: `${body.phone}@s.whatsapp.net`,
        name: body.name || `زبونة #${bag}`,
        bag_number: bag,
        city: '',
        notes: '',
        ai_enabled: 1,
        created_at: nowStr(),
        updated_at: nowStr(),
      };
      st.customers.push(c);
    }
    const text = String(body.body || '');
    st.messages.push({
      id: ++st.nextId,
      customer_id: c.id,
      direction: 'in',
      body: text || '[صورة منتج]',
      media_url: '',
      media_type: 'text',
      ai_analysis_json: '',
      status: 'received',
      is_ai: 0,
      created_at: nowStr(),
    });

    let reply = st.settings.bot_greeting;
    const cat = st.catalog.find((item) =>
      `${item.title} ${item.keywords} ${item.sku}`
        .toLowerCase()
        .split(/[\s,،]+/)
        .some((w) => w.length >= 3 && text.toLowerCase().includes(w))
    );
    if (/(كم حساب|فاتور|الباقي|المتبقي)/.test(text)) {
      const sum = customerSummary(st, c.id)!;
      reply = `🧾 حسابك يا ${c.name} (كيس #${c.bag_number}):\nالإجمالي: ${sum.totals!.total_sar} ر.س (${sum.totals!.total_yer.toLocaleString('en-US')} ر.ي)\nالمدفوع: ${sum.totals!.paid_sar} ر.س\nالمتبقي: *${sum.totals!.remaining_sar} ر.س (${sum.totals!.remaining_yer.toLocaleString('en-US')} ر.ي)* 🌸`;
    } else if (/(وين طلب|متى توصل|حالة)/.test(text)) {
      reply = `أهلاً ${c.name} 🌸 طلباتك مسجلة في الكيس رقم #${c.bag_number} وجاري متابعتها وتحديث حالتها أولاً بأول ✨`;
    } else if (cat) {
      reply = `أهلاً بكِ يا غالية 🌸\n🛍️ ${cat.title} (${cat.supplier_name})\n💰 السعر: *${cat.sell_sar} ر.س (${cat.sell_yer.toLocaleString('en-US')} ر.ي)*\nردي بـ «اعتمدي» لإضافته لسلتك فوراً ✨`;
    } else if (/(اعتمد|أضيف|ضيفي)/.test(text)) {
      reply = `تم تأكيد الإضافة لسلتك يا ${c.name} ✅🌸 (كيس #${c.bag_number})`;
    }

    const outMsg: ChatMessage = {
      id: ++st.nextId,
      customer_id: c.id,
      direction: 'out',
      body: reply,
      media_url: '',
      media_type: 'text',
      ai_analysis_json: '{}',
      status: st.settings.bot_mode === 'auto' ? 'sent' : 'draft',
      is_ai: 1,
      created_at: nowStr(),
    };
    st.messages.push(outMsg);
    saveState(st);
    return { ok: true, customer: c, outcome: { handled: true, message: outMsg } };
  }

  const msgApprove = pathname.match(/^\/api\/messages\/(\d+)\/approve$/);
  if (msgApprove) {
    const m = st.messages.find((x) => x.id === Number(msgApprove[1]));
    if (m) {
      if (body.body) m.body = body.body;
      m.status = 'sent';
      saveState(st);
    }
    return { ok: true };
  }

  const msgReject = pathname.match(/^\/api\/messages\/(\d+)\/reject$/);
  if (msgReject) {
    const m = st.messages.find((x) => x.id === Number(msgReject[1]));
    if (m) {
      m.status = 'rejected';
      saveState(st);
    }
    return { ok: true };
  }

  if (pathname === '/api/customers') {
    if (method === 'POST') {
      const bag = Math.max(0, ...st.customers.map((x) => x.bag_number)) + 1;
      const c: Customer = {
        id: ++st.nextId,
        phone: body.phone,
        jid: `${body.phone}@s.whatsapp.net`,
        name: body.name,
        bag_number: bag,
        city: body.city || '',
        notes: body.notes || '',
        ai_enabled: 1,
        created_at: nowStr(),
        updated_at: nowStr(),
      };
      st.customers.push(c);
      saveState(st);
      return customerSummary(st, c.id);
    }
    return st.customers.map((c) => customerSummary(st, c.id));
  }

  const custPatch = pathname.match(/^\/api\/customers\/(\d+)$/);
  if (custPatch && method === 'PATCH') {
    const c = st.customers.find((x) => x.id === Number(custPatch[1]));
    if (c) {
      if (body.ai_enabled !== undefined) c.ai_enabled = body.ai_enabled ? 1 : 0;
      if (body.name) c.name = body.name;
      saveState(st);
    }
    return customerSummary(st, Number(custPatch[1]));
  }

  const custPay = pathname.match(/^\/api\/customers\/(\d+)\/payments$/);
  if (custPay && method === 'POST') {
    const cid = Number(custPay[1]);
    const amt = Number(body.amount || 0);
    const curr = body.currency === 'YER' ? 'YER' : 'SAR';
    st.payments.push({
      id: ++st.nextId,
      customer_id: cid,
      amount_sar: curr === 'SAR' ? amt : Number((amt / rate).toFixed(2)),
      amount_yer: curr === 'YER' ? Math.round(amt) : Math.round(amt * rate),
      currency: curr,
      method: body.method || 'كريمي',
      note: body.note || '',
      created_at: nowStr(),
    });
    saveState(st);
    return customerSummary(st, cid);
  }

  const custInvoice = pathname.match(/^\/api\/customers\/(\d+)\/send-invoice$/);
  if (custInvoice && method === 'POST') {
    const sum = customerSummary(st, Number(custInvoice[1]))!;
    const txt = `🧾 فاتورة ${st.settings.store_name} — ${sum.name} (كيس #${sum.bag_number})\nالإجمالي: ${sum.totals!.total_sar} ر.س (${sum.totals!.total_yer.toLocaleString('en-US')} ر.ي)\nالمتبقي: ${sum.totals!.remaining_sar} ر.س (${sum.totals!.remaining_yer.toLocaleString('en-US')} ر.ي)`;
    return { ok: true, invoiceText: txt, delivery: { delivered: false, channel: 'demo' } };
  }

  if (pathname === '/api/order-items') {
    if (method === 'POST') {
      const qty = Math.max(1, Number(body.quantity || 1));
      const isShein = body.source_type !== 'supplier';
      const p = isShein
        ? calcPricing(st, Number(body.red_price_sar || 0), body.source_currency || 'SAR', qty)
        : {
            original_price_sar: Number(body.unit_sell_sar || 0),
            red_price_sar: Number(body.red_price_sar || 0),
            commission_sar: Number(body.unit_sell_sar || 0) - Number(body.red_price_sar || 0),
            shipping_sar: 0,
            unit_cost_sar: Number(body.red_price_sar || 0),
            unit_sell_sar: Number(body.unit_sell_sar || 0),
            unit_sell_yer: Math.round(Number(body.unit_sell_sar || 0) * rate),
            total_sell_sar: Number((Number(body.unit_sell_sar || 0) * qty).toFixed(2)),
            total_sell_yer: Math.round(Number(body.unit_sell_sar || 0) * qty * rate),
          };
      const item: OrderItem = {
        id: ++st.nextId,
        customer_id: Number(body.customer_id),
        batch_id: isShein ? 2 : 3,
        source_type: isShein ? 'shein' : 'supplier',
        supplier_name: body.supplier_name || (isShein ? 'SHEIN' : 'تاجر محلي'),
        title: body.title || 'منتج جديد',
        sku: body.sku || '',
        product_url: body.product_url || '',
        image_url: body.image_url || '',
        size: body.size || '',
        color: body.color || '',
        quantity: qty,
        ...p,
        status: (body.status || 'confirmed') as OrderItem['status'],
        sorted_at: null,
        notes: body.notes || '',
        created_at: nowStr(),
      };
      st.items.push(item);
      saveState(st);
      return { ok: true, item };
    }
    const statusFilter = params.get('status');
    return st.items
      .filter((i) => (!statusFilter ? true : i.status === statusFilter))
      .map((i) => {
        const c = st.customers.find((x) => x.id === i.customer_id);
        return { ...i, customer_name: c?.name, customer_phone: c?.phone, bag_number: c?.bag_number };
      });
  }

  const itemMatch = pathname.match(/^\/api\/order-items\/(\d+)$/);
  if (itemMatch) {
    const id = Number(itemMatch[1]);
    if (method === 'DELETE') {
      st.items = st.items.filter((x) => x.id !== id);
      saveState(st);
      return { ok: true };
    }
    if (method === 'PATCH') {
      const it = st.items.find((x) => x.id === id);
      if (it) {
        if (body.status) it.status = body.status;
        if (body.red_price_sar !== undefined) {
          const p = calcPricing(st, Number(body.red_price_sar), 'SAR', it.quantity);
          Object.assign(it, p);
        }
        saveState(st);
      }
      return it;
    }
  }

  if (pathname === '/api/catalog') {
    if (method === 'POST') {
      const costSar = Number(body.cost_sar || 0);
      const sellSar = Number(body.sell_sar || 0);
      const item: CatalogItem = {
        id: ++st.nextId,
        title: body.title || 'منتج جديد',
        category: body.category || 'أدوات منزلية',
        supplier_name: body.supplier_name || 'تاجر محلي',
        supplier_phone: body.supplier_phone || '',
        sku: body.sku || `PRD-${st.nextId}`,
        cost_sar: costSar,
        sell_sar: sellSar,
        cost_yer: Math.round(costSar * rate),
        sell_yer: Math.round(sellSar * rate),
        image_url: '',
        keywords: body.keywords || '',
        in_stock: 1,
      };
      st.catalog.unshift(item);
      saveState(st);
      return item;
    }
    return st.catalog;
  }

  const catDel = pathname.match(/^\/api\/catalog\/(\d+)$/);
  if (catDel && method === 'DELETE') {
    st.catalog = st.catalog.filter((x) => x.id !== Number(catDel[1]));
    saveState(st);
    return { ok: true };
  }

  if (pathname === '/api/batches') {
    if (method === 'POST') {
      const b: Batch = {
        id: ++st.nextId,
        name: body.name || 'دفعة جديدة',
        source_type: body.source_type || 'shein',
        supplier_name: body.supplier_name || 'SHEIN',
        status: 'collecting',
        coupon_discount_sar: 0,
        extra_shipping_sar: 0,
        notes: body.notes || '',
        created_at: nowStr(),
        items: [],
        metrics: { pieces: 0, sortedPieces: 0, totalSellSar: 0, totalSellYer: 0, totalCostSar: 0, netProfitSar: 0, netProfitYer: 0 },
      };
      st.batches.unshift(b);
      saveState(st);
      return b;
    }
    return st.batches.map((b) => {
      const items = st.items
        .filter((i) => i.batch_id === b.id && i.status !== 'cancelled')
        .map((i) => {
          const c = st.customers.find((x) => x.id === i.customer_id);
          return { ...i, customer_name: c?.name, customer_phone: c?.phone, bag_number: c?.bag_number };
        });
      const totalSellSar = items.reduce((s, i) => s + i.total_sell_sar, 0);
      const totalSellYer = items.reduce((s, i) => s + i.total_sell_yer, 0);
      const totalCostSar = items.reduce((s, i) => s + i.unit_cost_sar * i.quantity, 0);
      const netProfitSar = totalSellSar - totalCostSar + Number(b.coupon_discount_sar || 0) - Number(b.extra_shipping_sar || 0);
      return {
        ...b,
        items,
        metrics: {
          pieces: items.reduce((s, i) => s + i.quantity, 0),
          sortedPieces: items.filter((i) => i.status === 'sorted' || i.status === 'delivered').reduce((s, i) => s + i.quantity, 0),
          totalSellSar: Number(totalSellSar.toFixed(2)),
          totalSellYer: Math.round(totalSellYer),
          totalCostSar: Number(totalCostSar.toFixed(2)),
          netProfitSar: Number(netProfitSar.toFixed(2)),
          netProfitYer: Math.round(netProfitSar * rate),
        },
      };
    });
  }

  const batchPatch = pathname.match(/^\/api\/batches\/(\d+)$/);
  if (batchPatch && method === 'PATCH') {
    const b = st.batches.find((x) => x.id === Number(batchPatch[1]));
    if (b) {
      if (body.status) b.status = body.status;
      if (body.coupon_discount_sar !== undefined) b.coupon_discount_sar = Number(body.coupon_discount_sar);
      if (body.extra_shipping_sar !== undefined) b.extra_shipping_sar = Number(body.extra_shipping_sar);
      if (body.propagateStatus && body.status) {
        st.items
          .filter((i) => i.batch_id === b.id && !['sorted', 'delivered', 'cancelled'].includes(i.status))
          .forEach((i) => {
            i.status = body.status;
          });
      }
      saveState(st);
    }
    return b;
  }

  if (pathname === '/api/sorter/lookup') {
    const q = (params.get('q') || '').toLowerCase();
    const matches = st.items
      .filter((i) => {
        if (i.status === 'quoted' || i.status === 'cancelled') return false;
        const c = st.customers.find((x) => x.id === i.customer_id);
        return (
          i.sku.toLowerCase().includes(q) ||
          i.title.toLowerCase().includes(q) ||
          (c?.name || '').toLowerCase().includes(q)
        );
      })
      .map((i) => {
        const sum = customerSummary(st, i.customer_id);
        return {
          ...i,
          customer_name: sum?.name,
          customer_phone: sum?.phone,
          bag_number: sum?.bag_number,
          customer_city: sum?.city,
          customer_totals: sum?.totals,
        };
      });
    return { query: q, matches };
  }

  const sortMark = pathname.match(/^\/api\/sorter\/mark-sorted\/(\d+)$/);
  if (sortMark && method === 'POST') {
    const it = st.items.find((x) => x.id === Number(sortMark[1]));
    if (it) {
      it.status = 'sorted';
      it.sorted_at = nowStr();
      saveState(st);
    }
    return { ok: true, item: it, delivery: { delivery: { delivered: false } } };
  }

  return {};
}
