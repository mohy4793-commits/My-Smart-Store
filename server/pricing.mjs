import { getSettings } from './db.mjs';

export function roundYer(amount, step = 100) {
  const s = Number(step || 100);
  if (s <= 1) return Math.round(amount);
  return Math.round(amount / s) * s;
}

export function calculateSheinPricing({
  redPrice,
  originalPrice = 0,
  sourceCurrency = 'SAR',
  quantity = 1,
  settingsOverride = null,
}) {
  const s = settingsOverride || getSettings();
  const sarToYer = Number(s.sar_to_yer_rate || 530);
  const usdToSar = Number(s.usd_to_sar_rate || 3.75);
  const commType = s.shein_commission_type || 'percent';
  const commVal = Number(s.shein_commission_value || 15);
  const shippingPerItem = Number(s.shein_shipping_per_item_sar || 8);
  const roundStep = Number(s.round_yer_to || 100);

  let redPriceSar = Number(redPrice || 0);
  let originalPriceSar = Number(originalPrice || 0);

  if (sourceCurrency === 'USD') {
    redPriceSar = redPriceSar * usdToSar;
    originalPriceSar = originalPriceSar * usdToSar;
  } else if (sourceCurrency === 'YER') {
    redPriceSar = sarToYer > 0 ? redPriceSar / sarToYer : 0;
    originalPriceSar = sarToYer > 0 ? originalPriceSar / sarToYer : 0;
  }

  const qty = Math.max(1, Number(quantity || 1));
  const commissionSar = commType === 'percent' ? (redPriceSar * commVal) / 100 : commVal;
  const unitCostSar = Number(redPriceSar.toFixed(2));
  const unitSellSar = Number((redPriceSar + commissionSar + shippingPerItem).toFixed(2));
  const unitSellYer = roundYer(unitSellSar * sarToYer, roundStep);

  const totalSellSar = Number((unitSellSar * qty).toFixed(2));
  const totalSellYer = roundYer(totalSellSar * sarToYer, roundStep);
  const totalCostSar = Number((unitCostSar * qty).toFixed(2));
  const netProfitSar = Number((commissionSar * qty).toFixed(2));
  const netProfitYer = roundYer(netProfitSar * sarToYer, roundStep);

  return {
    original_price_sar: Number(originalPriceSar.toFixed(2)),
    red_price_sar: unitCostSar,
    commission_sar: Number(commissionSar.toFixed(2)),
    shipping_sar: Number(shippingPerItem.toFixed(2)),
    unit_cost_sar: unitCostSar,
    unit_sell_sar: unitSellSar,
    unit_sell_yer: unitSellYer,
    total_sell_sar: totalSellSar,
    total_sell_yer: totalSellYer,
    total_cost_sar: totalCostSar,
    net_profit_sar: netProfitSar,
    net_profit_yer: netProfitYer,
    sar_to_yer_rate: sarToYer,
    quantity: qty,
  };
}

export function formatDualPrice(sar, yer, settingsOverride = null) {
  const s = settingsOverride || getSettings();
  const mode = s.default_display_currency || 'BOTH';
  const sarStr = `${Number(sar || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ر.س`;
  const yerStr = `${Math.round(Number(yer || 0)).toLocaleString('en-US')} ر.ي`;
  if (mode === 'SAR') return sarStr;
  if (mode === 'YER') return yerStr;
  return `${sarStr} (${yerStr})`;
}

export function buildQuoteReplyAr({ title, sku, size, color, pricing, sourceType = 'shein', supplierName = 'SHEIN' }) {
  const lines = [];
  lines.push(`أهلاً بكِ يا غالية 🌸`);
  lines.push(`🛍️ المنتج: ${title || 'قطعة شي إن'}`);
  if (sku) lines.push(`🔖 الكود: ${sku}`);
  if (size) lines.push(`📏 المقاس: ${size}`);
  if (color) lines.push(`🎨 اللون: ${color}`);
  if (sourceType === 'shein' && pricing.red_price_sar > 0) {
    lines.push(`❤️ السعر الأحمر بالموقع: ${pricing.red_price_sar} ر.س`);
  } else if (sourceType === 'supplier') {
    lines.push(`🏪 المصدر: ${supplierName}`);
  }
  lines.push(`💰 السعر النهائي شامل العمولة والشحن: *${formatDualPrice(pricing.unit_sell_sar, pricing.unit_sell_yer)}*`);
  if (pricing.quantity > 1) {
    lines.push(`📦 الإجمالي لعدد (${pricing.quantity}): *${formatDualPrice(pricing.total_sell_sar, pricing.total_sell_yer)}*`);
  }
  lines.push(`\nإذا تحبي أضيفه لسلتك ردي بـ *«اعتمدي»* مع تحديد المقاس واللون ✨`);
  return lines.join('\n');
}

export function buildInvoiceTextAr(summary, storeName = 'متجري الذكي') {
  const lines = [];
  lines.push(`🧾 *فاتورة طلباتك — ${storeName}*`);
  lines.push(`👤 الزبونة: *${summary.name}* | رقم الكيس: *#${summary.bag_number}*`);
  lines.push(`────────────────────`);
  const activeItems = (summary.items || []).filter((i) => i.status !== 'quoted' && i.status !== 'cancelled');
  if (activeItems.length === 0) {
    lines.push('لا توجد طلبات مؤكدة في السلة حالياً.');
  } else {
    activeItems.forEach((it, idx) => {
      const details = [it.size && `مقاس ${it.size}`, it.color && `لون ${it.color}`, it.quantity > 1 && `×${it.quantity}`]
        .filter(Boolean)
        .join(' | ');
      lines.push(`${idx + 1}. ${it.title}${details ? ` (${details})` : ''}`);
      lines.push(`   💵 ${formatDualPrice(it.total_sell_sar, it.total_sell_yer)}`);
    });
  }
  lines.push(`────────────────────`);
  lines.push(`📊 الإجمالي الكلي: *${formatDualPrice(summary.totals.total_sar, summary.totals.total_yer)}*`);
  if (summary.totals.paid_sar > 0 || summary.totals.paid_yer > 0) {
    lines.push(`✅ المدفوع (العربون): ${formatDualPrice(summary.totals.paid_sar, summary.totals.paid_yer)}`);
  }
  lines.push(`💳 المتبقي للدفع: *${formatDualPrice(summary.totals.remaining_sar, summary.totals.remaining_yer)}*`);
  lines.push(`\nشكراً لتسوقكِ معنا 🌸`);
  return lines.join('\n');
}
