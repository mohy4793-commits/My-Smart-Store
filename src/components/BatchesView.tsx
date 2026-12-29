import React, { useEffect, useState } from 'react';
import {
  Layers,
  Plus,
  Copy,
  Check,
  ExternalLink,
  Truck,
  PackageCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { Batch } from '../types';
import { apiFetch, fmtSar, fmtYer, BATCH_STATUS_META, STATUS_META } from '../api';

interface Props {
  onGlobalRefresh: () => void;
}

export default function BatchesView({ onGlobalRefresh }: Props) {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [newForm, setNewForm] = useState({ name: '', source_type: 'shein', supplier_name: 'SHEIN', notes: '' });
  const [copiedId, setCopiedId] = useState<string>('');

  async function load() {
    setBatches(await apiFetch<Batch[]>('/api/batches'));
  }

  useEffect(() => {
    load();
  }, []);

  async function createBatch(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/api/batches', { method: 'POST', body: JSON.stringify(newForm) });
    setShowNew(false);
    setNewForm({ name: '', source_type: 'shein', supplier_name: 'SHEIN', notes: '' });
    await load();
    onGlobalRefresh();
  }

  async function updateBatch(batch: Batch, updates: Record<string, any>) {
    await apiFetch(`/api/batches/${batch.id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    await load();
    onGlobalRefresh();
  }

  function copySupplierOrderSheet(batch: Batch, supplierName: string) {
    const subItems = batch.items.filter((i) => i.supplier_name === supplierName);
    const lines = [
      `السلام عليكم *${supplierName}* 🌸`,
      `هذه طلبية مجمّعة (${batch.name}):`,
      `────────────────`,
    ];
    subItems.forEach((it, idx) => {
      const attrs = [it.size && `مقاس: ${it.size}`, it.color && `لون: ${it.color}`, it.sku && `كود: ${it.sku}`]
        .filter(Boolean)
        .join(' | ');
      lines.push(`${idx + 1}. ${it.title} — *الكمية: ${it.quantity}*${attrs ? ` (${attrs})` : ''}`);
      if (it.product_url) lines.push(`   🔗 ${it.product_url}`);
    });
    lines.push(`────────────────`);
    lines.push(`إجمالي القطع: ${subItems.reduce((s, i) => s + i.quantity, 0)}`);
    navigator.clipboard.writeText(lines.join('\n'));
    const key = `${batch.id}-${supplierName}`;
    setCopiedId(key);
    setTimeout(() => setCopiedId(''), 2000);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">مجمّع الدفعات (شي إن والتجار) وحساب صافي الربح</h1>
          <p className="text-xs text-slate-500">
            يجمع كل قطع الزبونات المؤكدة تلقائياً في دفعات مرتبة لكل مورد، مع حساب الكوبون والشحن وصافي الربح الفعلي
          </p>
        </div>
        <button
          onClick={() => setShowNew(true)}
          className="flex items-center gap-2 bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          فتح دفعة شراء جديدة
        </button>
      </div>

      <div className="space-y-5">
        {batches.length === 0 && (
          <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-12 text-center">
            <Layers className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-600">لا توجد دفعات شراء حالياً</p>
            <p className="text-xs text-slate-400 mt-1">
              تُنشأ الدفعات تلقائياً عند اعتماد أول طلب زبونة، أو يمكنكِ فتح دفعة جديدة الآن
            </p>
            <button
              onClick={() => setShowNew(true)}
              className="mt-4 inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              فتح أول دفعة شراء
            </button>
          </div>
        )}
        {batches.map((b) => {
          const suppliers = Array.from(new Set(b.items.map((i) => i.supplier_name || 'SHEIN')));
          return (
            <div key={b.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              {/* Batch Header */}
              <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4 bg-slate-50/50">
                <div>
                  <div className="flex items-center gap-2">
                    <Layers className="w-5 h-5 text-rose-600" />
                    <h2 className="font-extrabold text-base text-slate-900">{b.name}</h2>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        BATCH_STATUS_META[b.status]?.color || 'bg-slate-100'
                      }`}
                    >
                      {BATCH_STATUS_META[b.status]?.label || b.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {b.metrics.pieces} قطعة • تم فرز {b.metrics.sortedPieces} قطعة {b.notes && `• ${b.notes}`}
                  </p>
                </div>

                {/* Stage Transition Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  {b.status === 'collecting' && (
                    <button
                      onClick={() => updateBatch(b, { status: 'ordered', propagateStatus: true })}
                      className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      تم رفع الطلبية
                    </button>
                  )}
                  {(b.status === 'ordered' || b.status === 'collecting') && (
                    <button
                      onClick={() => updateBatch(b, { status: 'shipping', propagateStatus: true })}
                      className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      في الشحن
                    </button>
                  )}
                  {b.status !== 'arrived' && b.status !== 'completed' && (
                    <button
                      onClick={() => updateBatch(b, { status: 'arrived', propagateStatus: true })}
                      className="flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      <PackageCheck className="w-3.5 h-3.5" />
                      وصلت الشحنة (تجهيز للفرز)
                    </button>
                  )}
                </div>
              </div>

              {/* Financial & Coupon Profit Bar */}
              <div className="p-4 bg-gradient-to-l from-emerald-50/70 to-white border-b border-slate-100 grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                <div>
                  <div className="text-slate-500">إجمالي بيع الزبونات</div>
                  <div className="font-extrabold text-sm text-slate-900">{fmtSar(b.metrics.totalSellSar)}</div>
                  <div className="text-rose-600 font-bold">{fmtYer(b.metrics.totalSellYer)}</div>
                </div>
                <div>
                  <div className="text-slate-500">تكلفة الشراء</div>
                  <div className="font-extrabold text-sm text-slate-700">{fmtSar(b.metrics.totalCostSar)}</div>
                </div>
                <div>
                  <label className="block text-slate-500 mb-0.5">خصم كوبون شي إن (+ربح ر.س)</label>
                  <input
                    type="number"
                    defaultValue={b.coupon_discount_sar}
                    onBlur={(e) => updateBatch(b, { coupon_discount_sar: Number(e.target.value || 0) })}
                    className="w-28 rounded-lg border border-slate-200 px-2 py-1 font-bold text-emerald-700 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-0.5">شحن/جمارك إضافية (ر.س)</label>
                  <input
                    type="number"
                    defaultValue={b.extra_shipping_sar}
                    onBlur={(e) => updateBatch(b, { extra_shipping_sar: Number(e.target.value || 0) })}
                    className="w-28 rounded-lg border border-slate-200 px-2 py-1 font-bold text-amber-700 bg-white"
                  />
                </div>
                <div className="bg-emerald-600 text-white rounded-xl p-2.5 flex flex-col justify-center">
                  <div className="flex items-center gap-1 text-[11px] text-emerald-100">
                    <TrendingUp className="w-3.5 h-3.5" />
                    صافي ربح الدفعة
                  </div>
                  <div className="font-extrabold text-base">{fmtSar(b.metrics.netProfitSar)}</div>
                  <div className="text-[11px] font-bold text-emerald-100">{fmtYer(b.metrics.netProfitYer)}</div>
                </div>
              </div>

              {/* Grouped by Supplier Order Sheets */}
              <div className="p-5 space-y-4">
                {b.items.length === 0 ? (
                  <p className="text-center text-xs text-slate-400 py-4">لا توجد قطع في هذه الدفعة بعد.</p>
                ) : (
                  suppliers.map((sup) => {
                    const supItems = b.items.filter((i) => (i.supplier_name || 'SHEIN') === sup);
                    const key = `${b.id}-${sup}`;
                    return (
                      <div key={sup} className="border border-slate-100 rounded-xl overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 flex items-center justify-between">
                          <span className="font-bold text-xs text-slate-800">
                            📦 طلبات {sup} ({supItems.reduce((s, i) => s + i.quantity, 0)} قطعة)
                          </span>
                          <button
                            onClick={() => copySupplierOrderSheet(b, sup)}
                            className="flex items-center gap-1 text-[11px] bg-white border border-slate-200 hover:bg-rose-50 hover:text-rose-700 px-2.5 py-1 rounded-lg font-bold cursor-pointer"
                          >
                            {copiedId === key ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                تم نسخ قائمة الطلب للمورد ✓
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                نسخ قائمة مرتبة لإرسالها لـ {sup}
                              </>
                            )}
                          </button>
                        </div>
                        <div className="divide-y divide-slate-100">
                          {supItems.map((it) => (
                            <div key={it.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-extrabold shrink-0">
                                  كيس #{it.bag_number} • {it.customer_name}
                                </span>
                                <span className="font-bold text-slate-900 truncate">{it.title}</span>
                                {it.sku && <span className="font-mono text-slate-500">[{it.sku}]</span>}
                                {it.size && <span className="text-slate-600">مقاس {it.size}</span>}
                                {it.color && <span className="text-slate-600">({it.color})</span>}
                                <span className="font-bold text-slate-800">×{it.quantity}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                {it.product_url && (
                                  <a
                                    href={it.product_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-rose-600 hover:underline flex items-center gap-0.5 font-bold"
                                  >
                                    الرابط <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                                <span className={`px-2 py-0.5 rounded-md font-bold ${STATUS_META[it.status]?.color || ''}`}>
                                  {STATUS_META[it.status]?.label || it.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Create Batch Modal */}
      {showNew && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-extrabold text-slate-900">إنشاء دفعة شراء جديدة</h3>
              <button onClick={() => setShowNew(false)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={createBatch} className="space-y-3">
              <input
                required
                placeholder="اسم الدفعة (مثلاً: دفعة شي إن يناير #3)"
                value={newForm.name}
                onChange={(e) => setNewForm({ ...newForm, name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <select
                value={newForm.source_type}
                onChange={(e) =>
                  setNewForm({
                    ...newForm,
                    source_type: e.target.value,
                    supplier_name: e.target.value === 'shein' ? 'SHEIN' : 'تجار محليون',
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="shein">دفعة موقع شي إن (SHEIN)</option>
                <option value="supplier">دفعة تجار محليين (منزلية وتجميل)</option>
              </select>
              <input
                placeholder="ملاحظات إضافية"
                value={newForm.notes}
                onChange={(e) => setNewForm({ ...newForm, notes: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <button type="submit" className="w-full bg-rose-600 text-white py-2.5 rounded-xl font-bold text-sm cursor-pointer">
                إنشاء الدفعة
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
