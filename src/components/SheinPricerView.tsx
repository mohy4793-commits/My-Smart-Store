import React, { useEffect, useState } from 'react';
import {
  Search,
  Sparkles,
  Copy,
  ShoppingCart,
  Send,
  ExternalLink,
  AlertTriangle,
  Chrome,
  Check,
} from 'lucide-react';
import { Customer } from '../types';
import { apiFetch, fmtSar, fmtYer } from '../api';

interface Props {
  onGlobalRefresh: () => void;
}

export default function SheinPricerView({ onGlobalRefresh }: Props) {
  const [urlOrSku, setUrlOrSku] = useState('');
  const [manualRedPrice, setManualRedPrice] = useState('');
  const [currency, setCurrency] = useState<'SAR' | 'USD'>('SAR');
  const [quantity, setQuantity] = useState('1');
  const [size, setSize] = useState('');
  const [color, setColor] = useState('');
  const [title, setTitle] = useState('');
  const [sku, setSku] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    apiFetch<Customer[]>('/api/customers').then((list) => {
      setCustomers(list);
      if (list.length > 0) setSelectedCustomerId(String(list[0].id));
    });
  }, []);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setSavedNotice('');
    try {
      const isUrl = /^https?:\/\//i.test(urlOrSku.trim());
      const res = await apiFetch('/api/shein/lookup', {
        method: 'POST',
        body: JSON.stringify({
          url: isUrl ? urlOrSku.trim() : '',
          sku: !isUrl ? urlOrSku.trim() : sku,
          manualRedPrice: Number(manualRedPrice || 0),
          sourceCurrency: currency,
          quantity: Number(quantity || 1),
        }),
      });
      setResult(res);
      if (res.info?.title) setTitle(res.info.title);
      if (res.info?.sku) setSku(res.info.sku);
      if (res.info?.imageUrl) setImageUrl(res.info.imageUrl);
      if (res.info?.redPrice > 0 && !manualRedPrice) {
        setManualRedPrice(String(res.info.redPrice));
      }
    } finally {
      setLoading(false);
    }
  }

  async function addToCustomerCart(andSendQuote = false) {
    if (!selectedCustomerId || !result?.pricing) return;
    const fd = new FormData();
    fd.append('customer_id', selectedCustomerId);
    fd.append('source_type', 'shein');
    fd.append('supplier_name', 'SHEIN');
    fd.append('title', title || result.info?.title || `منتج شي إن ${sku}`);
    fd.append('sku', sku || result.info?.sku || '');
    fd.append('product_url', /^https?:\/\//i.test(urlOrSku.trim()) ? urlOrSku.trim() : result.info?.url || '');
    fd.append('image_url', imageUrl || result.info?.imageUrl || '');
    fd.append('size', size);
    fd.append('color', color);
    fd.append('quantity', quantity);
    fd.append('red_price_sar', String(result.pricing.red_price_sar));
    fd.append('original_price_sar', String(result.pricing.original_price_sar));
    fd.append('status', andSendQuote ? 'quoted' : 'confirmed');

    await apiFetch('/api/order-items', { method: 'POST', body: fd });

    if (andSendQuote && result.suggestedReply) {
      await apiFetch(`/api/chats/${selectedCustomerId}/send`, {
        method: 'POST',
        body: JSON.stringify({ body: result.suggestedReply }),
      });
      setSavedNotice('تم إرسال التسعير لواتساب الزبونة وحفظه للموافقة التلقائية ✓');
    } else {
      setSavedNotice('تمت إضافة القطعة إلى سلة الزبونة ودفعة شي إن بنجاح ✓');
    }
    onGlobalRefresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">محرك تسعير شي إن — «السعر الأحمر»</h1>
        <p className="text-xs text-slate-500">
          الصقي رابط المنتج أو كود SKU أو أدخلي السعر الأحمر مباشرة، ليحسب التطبيق السعر النهائي بالريال السعودي واليمني ويجهّز الرد للزبونة
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form Card */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <form onSubmit={handleLookup} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                رابط منتج شي إن أو كود الـ SKU (اختياري)
              </label>
              <input
                type="text"
                placeholder="https://ar.shein.com/... أو مثلاً sz240815482910"
                value={urlOrSku}
                onChange={(e) => setUrlOrSku(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-rose-700 mb-1">❤️ السعر الأحمر بالموقع</label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="اتركيه فارغاً للجلب التلقائي"
                  value={manualRedPrice}
                  onChange={(e) => setManualRedPrice(e.target.value)}
                  className="w-full rounded-xl border border-rose-200 bg-rose-50/30 px-3 py-2.5 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">عملة الموقع</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as 'SAR' | 'USD')}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-bold bg-slate-50"
                >
                  <option value="SAR">ريال سعودي (SAR)</option>
                  <option value="USD">دولار أمريكي (USD)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">الكمية</label>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                placeholder="اسم القطعة (اختياري)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="المقاس (S, M, L, 38..)"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="اللون"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={loading || (!urlOrSku.trim() && !manualRedPrice)}
              className="w-full flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-700 text-white py-3 rounded-xl font-bold text-sm transition cursor-pointer disabled:opacity-50"
            >
              <Search className="w-4 h-4" />
              {loading ? 'جاري فحص شي إن وحساب السعر...' : 'فحص السعر الأحمر وحساب التكلفة'}
            </button>
          </form>

          {result?.info?.error && (
            <div className="mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>{result.info.error}</div>
            </div>
          )}

          {/* Chrome Extension Tip Box */}
          <div className="mt-5 p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-3">
            <Chrome className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-600 leading-relaxed">
              <div className="font-bold text-slate-900 mb-0.5">
                إضافة كروم مرفقة جاهزة (للالتقاط المباشر بالسعر الأحمر بالكوبون!)
              </div>
              تجد داخل مجلد المشروع مجلد <code className="bg-white px-1.5 py-0.5 rounded border">shein-chrome-extension</code> — حمّليه في Google Chrome ليظهر زر وردي فوق كل منتج في شي إن يحسب السعر الأحمر الفعلي داخل حسابك وينسخ الرد بضغطة زر!
            </div>
          </div>
        </div>

        {/* Result Breakdown Card */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col justify-between">
          {!result?.pricing ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-12 text-slate-400">
              <Sparkles className="w-10 h-10 mb-2 text-rose-200" />
              <p className="text-sm font-semibold">أدخلي السعر الأحمر أو رابط شي إن لعرض التفصيل هنا</p>
            </div>
          ) : (
            <div className="space-y-4">
              {imageUrl && (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border">
                  <img src={imageUrl} alt={title} className="w-16 h-16 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm text-slate-900 truncate">{title}</div>
                    {sku && <div className="text-xs font-mono text-slate-500">SKU: {sku}</div>}
                    {result.info?.url && (
                      <a
                        href={result.info.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-rose-600 font-bold mt-0.5"
                      >
                        فتح في شي إن <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              )}

              <div className="p-4 rounded-2xl bg-gradient-to-br from-rose-50 to-pink-50 border border-rose-200 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">السعر الأحمر (تكلفة القطعة):</span>
                  <strong className="text-rose-700">{fmtSar(result.pricing.red_price_sar)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">العمولة / الربح:</span>
                  <strong className="text-emerald-700">+{fmtSar(result.pricing.commission_sar)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">الشحن المضاف للقطعة:</span>
                  <strong>+{fmtSar(result.pricing.shipping_sar)}</strong>
                </div>
                <div className="border-t border-rose-200 pt-2.5 flex justify-between items-center">
                  <span className="font-extrabold text-slate-900">السعر النهائي للزبونة:</span>
                  <div className="text-left">
                    <div className="text-xl font-extrabold text-slate-900">{fmtSar(result.pricing.total_sell_sar)}</div>
                    <div className="text-base font-extrabold text-rose-600">{fmtYer(result.pricing.total_sell_yer)}</div>
                  </div>
                </div>
                <div className="text-xs text-emerald-700 font-bold pt-1">
                  صافي ربحك في هذا الطلب: {fmtSar(result.pricing.net_profit_sar)} ({fmtYer(result.pricing.net_profit_yer)})
                </div>
              </div>

              {/* Assign to customer */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <label className="block text-xs font-bold text-slate-600">اختاري الزبونة:</label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      كيس #{c.bag_number} — {c.name} ({c.phone})
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => addToCustomerCart(false)}
                    className="flex items-center justify-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    <ShoppingCart className="w-4 h-4" />
                    إضافة مؤكدة للسلة
                  </button>
                  <button
                    onClick={() => addToCustomerCart(true)}
                    className="flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    إرسال السعر بالواتساب
                  </button>
                </div>

                <button
                  onClick={() => {
                    navigator.clipboard.writeText(result.suggestedReply || '');
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="w-full flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'تم نسخ رسالة التسعير ✓' : 'نسخ نص الرد للزبونة'}
                </button>

                {savedNotice && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold text-center">
                    {savedNotice}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
