import React, { useEffect, useState } from 'react';
import {
  UserPlus,
  Plus,
  Trash2,
  Receipt,
  Send,
  Printer,
  Wallet,
  X,
  ShoppingBag,
  Image as ImageIcon,
  CheckCircle2,
  Download,
} from 'lucide-react';
import { Customer, CatalogItem } from '../types';
import { apiFetch, fmtSar, fmtYer, STATUS_META, openWhatsAppDirect } from '../api';

interface Props {
  onGlobalRefresh: () => void;
}

export default function CustomersView({ onGlobalRefresh }: Props) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [search, setSearch] = useState('');

  // Modals
  const [showAddCust, setShowAddCust] = useState(false);
  const [newCust, setNewCust] = useState({ name: '', phone: '', city: '', notes: '' });
  const [custError, setCustError] = useState('');

  const [showAddItem, setShowAddItem] = useState(false);
  const [itemForm, setItemForm] = useState({
    source_type: 'shein',
    supplier_name: 'SHEIN',
    title: '',
    sku: '',
    product_url: '',
    size: '',
    color: '',
    quantity: '1',
    red_price_sar: '',
    unit_sell_sar: '',
    source_currency: 'SAR',
  });
  const [itemFile, setItemFile] = useState<File | null>(null);

  const [showPayModal, setShowPayModal] = useState(false);
  const [payForm, setPayForm] = useState({ amount: '', currency: 'YER', method: 'كريمي', note: '' });

  const [showInvoice, setShowInvoice] = useState(false);
  const [sendingInvoice, setSendingInvoice] = useState(false);
  const [invoiceFeedback, setInvoiceFeedback] = useState('');

  async function loadAll() {
    const [list, cat] = await Promise.all([
      apiFetch<Customer[]>('/api/customers'),
      apiFetch<CatalogItem[]>('/api/catalog'),
    ]);
    setCustomers(list);
    setCatalog(cat);
    if (!selectedId && list.length > 0) setSelectedId(list[0].id);
  }

  useEffect(() => {
    loadAll();
  }, []);

  const filtered = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.includes(search) ||
      String(c.bag_number).includes(search)
  );
  const active = customers.find((c) => c.id === selectedId) || null;

  async function handleCreateCustomer(e: React.FormEvent) {
    e.preventDefault();
    setCustError('');
    try {
      const created = await apiFetch<Customer>('/api/customers', {
        method: 'POST',
        body: JSON.stringify(newCust),
      });
      setNewCust({ name: '', phone: '', city: '', notes: '' });
      setShowAddCust(false);
      await loadAll();
      setSelectedId(created.id);
      onGlobalRefresh();
    } catch (err: any) {
      setCustError(err?.message || 'تعذر حفظ الزبونة، تأكد من عدم تكرار رقم الهاتف');
    }
  }

  function exportCustomersCsv() {
    const header = ['رقم الكيس', 'اسم الزبونة', 'رقم الواتساب', 'المدينة', 'عدد القطع', 'الإجمالي (ر.س)', 'الإجمالي (ر.ي)', 'المدفوع (ر.س)', 'المتبقي (ر.س)', 'المتبقي (ر.ي)'];
    const rows = customers.map((c) => [
      `#${c.bag_number}`,
      c.name,
      c.phone,
      c.city || '',
      c.totals?.confirmed_count || 0,
      c.totals?.total_sar || 0,
      c.totals?.total_yer || 0,
      c.totals?.paid_sar || 0,
      c.totals?.remaining_sar || 0,
      c.totals?.remaining_yer || 0,
    ]);
    const csv = '\uFEFF' + [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my-smart-store-accounts-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!active) return;
    const fd = new FormData();
    fd.append('customer_id', String(active.id));
    Object.entries(itemForm).forEach(([k, v]) => fd.append(k, v));
    if (itemFile) fd.append('image', itemFile);
    await apiFetch('/api/order-items', { method: 'POST', body: fd });
    setShowAddItem(false);
    setItemForm({
      source_type: 'shein',
      supplier_name: 'SHEIN',
      title: '',
      sku: '',
      product_url: '',
      size: '',
      color: '',
      quantity: '1',
      red_price_sar: '',
      unit_sell_sar: '',
      source_currency: 'SAR',
    });
    setItemFile(null);
    await loadAll();
    onGlobalRefresh();
  }

  async function handleAddPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!active) return;
    await apiFetch(`/api/customers/${active.id}/payments`, {
      method: 'POST',
      body: JSON.stringify({ ...payForm, amount: Number(payForm.amount) }),
    });
    setPayForm({ amount: '', currency: 'YER', method: 'كريمي', note: '' });
    setShowPayModal(false);
    await loadAll();
    onGlobalRefresh();
  }

  async function updateItemStatus(itemId: number, status: string) {
    await apiFetch(`/api/order-items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadAll();
    onGlobalRefresh();
  }

  async function deleteItem(itemId: number) {
    await apiFetch(`/api/order-items/${itemId}`, { method: 'DELETE' });
    await loadAll();
    onGlobalRefresh();
  }

  async function sendWhatsAppInvoice() {
    if (!active) return;
    setSendingInvoice(true);
    setInvoiceFeedback('');
    try {
      const res = await apiFetch(`/api/customers/${active.id}/send-invoice`, { method: 'POST' });
      if (res.delivery?.delivered) {
        setInvoiceFeedback('تم إرسال الفاتورة بنجاح إلى واتساب الزبونة ✓');
      } else {
        openWhatsAppDirect(active.phone, res.invoiceText || '');
        setInvoiceFeedback('تم فتح محادثة الزبونة في واتساب مع الفاتورة جاهزة للإرسال ✓');
      }
    } finally {
      setSendingInvoice(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">سلال الزبونات والحسابات والفواتير</h1>
          <p className="text-xs text-slate-500">
            لكل زبونة ملف مستقل برقم كيس ثابت، أرشفة لكل صور طلباتها، حساب تلقائي بالريال السعودي واليمني، وسجل عربون ومتبقي
          </p>
        </div>
        <div className="flex items-center gap-2">
          {customers.length > 0 && (
            <button
              type="button"
              onClick={exportCustomersCsv}
              className="flex items-center gap-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-3.5 py-2 rounded-xl text-xs font-bold shadow-xs cursor-pointer"
            >
              <Download className="w-4 h-4" />
              تصدير Excel (CSV)
            </button>
          )}
          <button
            onClick={() => {
              setCustError('');
              setShowAddCust(true);
            }}
            className="flex items-center gap-2 bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            إضافة زبونة جديدة
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Customer Directory */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm p-3 flex flex-col max-h-[680px]">
          <input
            type="text"
            placeholder="بحث بالاسم أو الرقم أو رقم الكيس..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs mb-3 focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
          <div className="flex-1 overflow-y-auto custom-scroll space-y-2">
            {filtered.length === 0 && (
              <div className="text-center py-10 text-xs text-slate-400 space-y-2">
                <p className="font-semibold text-slate-500">لا توجد زبونات مسجلات بعد</p>
                <button
                  onClick={() => setShowAddCust(true)}
                  className="bg-rose-600 text-white px-3.5 py-1.5 rounded-xl font-bold cursor-pointer"
                >
                  + إضافة أول زبونة
                </button>
              </div>
            )}
            {filtered.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={`w-full text-right p-3.5 rounded-xl border transition cursor-pointer ${
                  selectedId === c.id
                    ? 'bg-rose-50 border-rose-300 shadow-xs'
                    : 'bg-white border-slate-100 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-xs font-extrabold">
                      كيس #{c.bag_number}
                    </span>
                    <span className="font-bold text-sm text-slate-900">{c.name}</span>
                  </div>
                  <span className="text-xs font-bold text-slate-500">{c.totals?.confirmed_count || 0} قطع</span>
                </div>
                <div className="flex items-center justify-between mt-2 text-xs">
                  <span className="text-slate-500">الإجمالي: {fmtSar(c.totals?.total_sar)}</span>
                  <span
                    className={`font-extrabold ${
                      (c.totals?.remaining_sar || 0) > 0 ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {(c.totals?.remaining_sar || 0) > 0
                      ? `متبقي ${fmtYer(c.totals?.remaining_yer)}`
                      : 'مسدّد بالكامل ✓'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Selected Customer Cart & Ledger */}
        <div className="lg:col-span-8 space-y-4">
          {!active ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400">
              اختاري زبونة لعرض سلتها وحساباتها
            </div>
          ) : (
            <>
              {/* Customer Header & Balance Summary */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-xl bg-rose-600 text-white text-sm font-extrabold">
                        كيس رقم #{active.bag_number}
                      </span>
                      <h2 className="text-lg font-extrabold text-slate-900">{active.name}</h2>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      واتساب: {active.phone} {active.city && `• ${active.city}`} {active.notes && `• ${active.notes}`}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setShowAddItem(true)}
                      className="flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      إضافة قطعة للسلة
                    </button>
                    <button
                      onClick={() => setShowPayModal(true)}
                      className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      <Wallet className="w-4 h-4" />
                      تسجيل عربون / دفعة
                    </button>
                    <button
                      onClick={() => {
                        setInvoiceFeedback('');
                        setShowInvoice(true);
                      }}
                      className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      <Receipt className="w-4 h-4" />
                      الفاتورة المصوّرة
                    </button>
                  </div>
                </div>

                {/* 3 Financial Totals in Dual Currency */}
                <div className="grid grid-cols-3 gap-3 mt-4">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="text-[11px] font-bold text-slate-500">إجمالي الطلبات</div>
                    <div className="text-base font-extrabold text-slate-900 mt-0.5">{fmtSar(active.totals?.total_sar)}</div>
                    <div className="text-xs font-bold text-slate-600">{fmtYer(active.totals?.total_yer)}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                    <div className="text-[11px] font-bold text-emerald-700">المدفوع (العربون)</div>
                    <div className="text-base font-extrabold text-emerald-700 mt-0.5">{fmtSar(active.totals?.paid_sar)}</div>
                    <div className="text-xs font-bold text-emerald-600">{fmtYer(active.totals?.paid_yer)}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-100">
                    <div className="text-[11px] font-bold text-rose-700">المتبقي على الزبونة</div>
                    <div className="text-base font-extrabold text-rose-700 mt-0.5">{fmtSar(active.totals?.remaining_sar)}</div>
                    <div className="text-xs font-bold text-rose-600">{fmtYer(active.totals?.remaining_yer)}</div>
                  </div>
                </div>
              </div>

              {/* Cart Items List */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                <h3 className="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-rose-600" />
                  القطع المؤرشفة في سلة {active.name} ({active.items?.length || 0})
                </h3>

                {!active.items || active.items.length === 0 ? (
                  <p className="text-center text-xs text-slate-400 py-8">لا توجد قطع في السلة بعد.</p>
                ) : (
                  <div className="space-y-2.5">
                    {active.items.map((it) => (
                      <div
                        key={it.id}
                        className="p-3 rounded-xl border border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center gap-3"
                      >
                        <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                          {it.image_url ? (
                            <img src={it.image_url} alt={it.title} className="w-full h-full object-cover" />
                          ) : (
                            <ShoppingBag className="w-6 h-6 text-slate-300" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                it.source_type === 'shein' ? 'bg-slate-900 text-white' : 'bg-purple-100 text-purple-800'
                              }`}
                            >
                              {it.source_type === 'shein' ? 'SHEIN' : it.supplier_name}
                            </span>
                            <span className="font-bold text-sm text-slate-900 truncate">{it.title}</span>
                          </div>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 mt-1">
                            {it.sku && <span className="font-mono text-slate-700">SKU: {it.sku}</span>}
                            {it.size && <span>المقاس: <strong>{it.size}</strong></span>}
                            {it.color && <span>اللون: <strong>{it.color}</strong></span>}
                            <span>الكمية: <strong>{it.quantity}</strong></span>
                            {it.red_price_sar > 0 && it.source_type === 'shein' && (
                              <span className="text-rose-600">السعر الأحمر: {fmtSar(it.red_price_sar)}</span>
                            )}
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-end justify-between gap-1.5 shrink-0">
                          <div className="text-left">
                            <div className="font-extrabold text-sm text-slate-900">{fmtSar(it.total_sell_sar)}</div>
                            <div className="text-xs font-bold text-rose-600">{fmtYer(it.total_sell_yer)}</div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <select
                              value={it.status}
                              onChange={(e) => updateItemStatus(it.id, e.target.value)}
                              className={`text-[11px] font-bold px-2 py-1 rounded-lg border-0 cursor-pointer ${
                                STATUS_META[it.status]?.color || 'bg-slate-100'
                              }`}
                            >
                              {Object.entries(STATUS_META).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {v.label}
                                </option>
                              ))}
                            </select>
                            <button
                              onClick={() => deleteItem(it.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Payments History */}
              {active.payments && active.payments.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                  <h3 className="font-bold text-sm text-slate-900 mb-3">سجل العربون والدفعات</h3>
                  <div className="space-y-2">
                    {active.payments.map((p) => (
                      <div key={p.id} className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100 text-xs">
                        <div>
                          <span className="font-extrabold text-emerald-800">
                            {p.currency === 'YER' ? fmtYer(p.amount_yer) : fmtSar(p.amount_sar)}
                          </span>{' '}
                          <span className="text-slate-500">
                            (يعادل {p.currency === 'YER' ? fmtSar(p.amount_sar) : fmtYer(p.amount_yer)}) • {p.method}
                          </span>
                          {p.note && <span className="text-slate-500"> — {p.note}</span>}
                        </div>
                        <span className="text-slate-400">{p.created_at?.slice(0, 10)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Add Customer Modal */}
      {showAddCust && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-extrabold text-slate-900">إضافة زبونة جديدة</h3>
              <button onClick={() => setShowAddCust(false)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreateCustomer} className="space-y-3">
              <input
                required
                placeholder="اسم الزبونة (مثلاً: أم محمد)"
                value={newCust.name}
                onChange={(e) => setNewCust({ ...newCust, name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="رقم الواتساب (مثلاً: 967771234567)"
                value={newCust.phone}
                onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="المدينة / المنطقة (اختياري)"
                value={newCust.city}
                onChange={(e) => setNewCust({ ...newCust, city: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="ملاحظات (مثلاً: تفضل الدفع باليمني)"
                value={newCust.notes}
                onChange={(e) => setNewCust({ ...newCust, notes: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              {custError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                  {custError}
                </div>
              )}
              <button type="submit" className="w-full bg-rose-600 text-white py-2.5 rounded-xl font-bold text-sm cursor-pointer">
                حفظ الزبونة وتخصيص رقم كيس لها
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Order Item Modal */}
      {showAddItem && active && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-extrabold text-slate-900">إضافة قطعة لسلة {active.name}</h3>
              <button onClick={() => setShowAddItem(false)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleAddItem} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setItemForm({ ...itemForm, source_type: 'shein', supplier_name: 'SHEIN' })}
                  className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    itemForm.source_type === 'shein' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600'
                  }`}
                >
                  طلب من شي إن (SHEIN)
                </button>
                <button
                  type="button"
                  onClick={() => setItemForm({ ...itemForm, source_type: 'supplier', supplier_name: 'تاجر محلي' })}
                  className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    itemForm.source_type === 'supplier' ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-slate-600'
                  }`}
                >
                  منتج من تاجر محلي
                </button>
              </div>

              {itemForm.source_type === 'supplier' && catalog.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">اختاري من كتالوج التجار (اختياري)</label>
                  <select
                    onChange={(e) => {
                      const found = catalog.find((c) => c.id === Number(e.target.value));
                      if (found) {
                        setItemForm({
                          ...itemForm,
                          title: found.title,
                          sku: found.sku,
                          supplier_name: found.supplier_name,
                          red_price_sar: String(found.cost_sar),
                          unit_sell_sar: String(found.sell_sar),
                        });
                      }
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-purple-50"
                  >
                    <option value="">-- اختر منتجاً محفوظاً من الكتالوج --</option>
                    {catalog.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.supplier_name}) — {fmtSar(c.sell_sar)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <input
                required
                placeholder="اسم أو وصف القطعة"
                value={itemForm.title}
                onChange={(e) => setItemForm({ ...itemForm, title: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="كود SKU (للفرز بالباركود)"
                  value={itemForm.sku}
                  onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  placeholder="اسم التاجر / المصدر"
                  value={itemForm.supplier_name}
                  onChange={(e) => setItemForm({ ...itemForm, supplier_name: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              {itemForm.source_type === 'shein' && (
                <input
                  placeholder="رابط المنتج في شي إن (اختياري)"
                  value={itemForm.product_url}
                  onChange={(e) => setItemForm({ ...itemForm, product_url: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              )}

              <div className="grid grid-cols-3 gap-2">
                <input
                  placeholder="المقاس (M, 38..)"
                  value={itemForm.size}
                  onChange={(e) => setItemForm({ ...itemForm, size: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  placeholder="اللون"
                  value={itemForm.color}
                  onChange={(e) => setItemForm({ ...itemForm, color: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="الكمية"
                  value={itemForm.quantity}
                  onChange={(e) => setItemForm({ ...itemForm, quantity: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    {itemForm.source_type === 'shein' ? 'السعر الأحمر (ر.س)' : 'سعر الشراء من التاجر (ر.س)'}
                  </label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    value={itemForm.red_price_sar}
                    onChange={(e) => setItemForm({ ...itemForm, red_price_sar: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                {itemForm.source_type === 'supplier' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">سعر البيع للزبونة (ر.س)</label>
                    <input
                      required
                      type="number"
                      step="0.01"
                      value={itemForm.unit_sell_sar}
                      onChange={(e) => setItemForm({ ...itemForm, unit_sell_sar: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 border border-dashed border-slate-300 rounded-xl p-3 text-xs text-slate-600 cursor-pointer">
                <ImageIcon className="w-4 h-4 text-rose-500" />
                <span>{itemFile ? itemFile.name : 'إرفاق صورة القطعة (تظهر في الفاتورة وعند الفرز)'}</span>
                <input type="file" accept="image/*" className="hidden" onChange={(e) => setItemFile(e.target.files?.[0] || null)} />
              </label>

              <button type="submit" className="w-full bg-rose-600 text-white py-2.5 rounded-xl font-bold text-sm cursor-pointer">
                حفظ وأرشفة في سلة الزبونة
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {showPayModal && active && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-extrabold text-slate-900">تسجيل عربون / دفعة — {active.name}</h3>
              <button onClick={() => setShowPayModal(false)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleAddPayment} className="space-y-3">
              <div className="flex gap-2">
                <input
                  required
                  type="number"
                  step="0.01"
                  placeholder="المبلغ المدفوع"
                  value={payForm.amount}
                  onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                />
                <select
                  value={payForm.currency}
                  onChange={(e) => setPayForm({ ...payForm, currency: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-bold bg-slate-50"
                >
                  <option value="YER">ريال يمني</option>
                  <option value="SAR">ريال سعودي</option>
                </select>
              </div>
              <select
                value={payForm.method}
                onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
              >
                <option value="كريمي">بنك الكريمي</option>
                <option value="حوالة">حوالة مالية</option>
                <option value="كاش">كاش (نقداً)</option>
                <option value="جوالي / محفظة">محفظة إلكترونية (جوالي / ون كاش / فلوسك)</option>
                <option value="تحويل بنكي">تحويل بنكي سعودي</option>
              </select>
              <input
                placeholder="ملاحظة (مثلاً: رقم الحوالة أو عربون الدفعة)"
                value={payForm.note}
                onChange={(e) => setPayForm({ ...payForm, note: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <button type="submit" className="w-full bg-emerald-600 text-white py-2.5 rounded-xl font-bold text-sm cursor-pointer">
                حفظ الدفعة وخصمها من الحساب
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Visual Invoice Modal */}
      {showInvoice && active && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4 no-print">
              <h3 className="font-extrabold text-slate-900">الفاتورة المصوّرة للزبونة</h3>
              <button onClick={() => setShowInvoice(false)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>

            <div className="border-2 border-rose-100 rounded-2xl p-5 bg-gradient-to-b from-rose-50/40 to-white">
              <div className="flex items-center justify-between border-b border-rose-100 pb-3 mb-4">
                <div>
                  <div className="text-lg font-extrabold text-rose-700">🌸 متجري الذكي</div>
                  <div className="text-xs text-slate-500">فاتورة طلبات تفصيلية بالريال السعودي واليمني</div>
                </div>
                <div className="text-left">
                  <div className="inline-block px-3 py-1 rounded-xl bg-rose-600 text-white text-sm font-extrabold">
                    كيس #{active.bag_number}
                  </div>
                  <div className="text-xs text-slate-600 font-bold mt-1">{active.name}</div>
                </div>
              </div>

              <div className="space-y-2.5 mb-4">
                {(active.items || [])
                  .filter((i) => i.status !== 'quoted' && i.status !== 'cancelled')
                  .map((it, idx) => (
                    <div key={it.id} className="flex items-center gap-3 p-2.5 bg-white rounded-xl border border-slate-100">
                      <span className="text-xs font-bold text-slate-400 w-5">{idx + 1}.</span>
                      {it.image_url && (
                        <img src={it.image_url} alt={it.title} className="w-12 h-12 rounded-lg object-cover border" />
                      )}
                      <div className="flex-1 text-xs">
                        <div className="font-bold text-slate-900">{it.title}</div>
                        <div className="text-slate-500">
                          {it.size && `مقاس: ${it.size}`} {it.color && `• لون: ${it.color}`} • الكمية: {it.quantity}
                        </div>
                      </div>
                      <div className="text-left text-xs shrink-0">
                        <div className="font-extrabold text-slate-900">{fmtSar(it.total_sell_sar)}</div>
                        <div className="font-bold text-rose-600">{fmtYer(it.total_sell_yer)}</div>
                      </div>
                    </div>
                  ))}
              </div>

              <div className="border-t border-rose-200 pt-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">الإجمالي الكلي:</span>
                  <strong>{fmtSar(active.totals?.total_sar)} — {fmtYer(active.totals?.total_yer)}</strong>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>المدفوع (العربون):</span>
                  <strong>{fmtSar(active.totals?.paid_sar)} — {fmtYer(active.totals?.paid_yer)}</strong>
                </div>
                <div className="flex justify-between text-base font-extrabold text-rose-700 pt-1 border-t border-dashed border-rose-200">
                  <span>المتبقي للدفع:</span>
                  <span>{fmtSar(active.totals?.remaining_sar)} — {fmtYer(active.totals?.remaining_yer)}</span>
                </div>
              </div>
            </div>

            {invoiceFeedback && (
              <div className="mt-3 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2 no-print">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {invoiceFeedback}
              </div>
            )}

            <div className="flex items-center gap-2 mt-4 no-print">
              <button
                disabled={sendingInvoice}
                onClick={sendWhatsAppInvoice}
                className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl text-sm font-bold cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {sendingInvoice ? 'جاري الإرسال...' : 'إرسال الفاتورة على واتساب الزبونة'}
              </button>
              <button
                onClick={() => window.print()}
                className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 px-4 py-2.5 rounded-xl text-sm font-bold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                طباعة / PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
