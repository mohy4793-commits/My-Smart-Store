import React, { useEffect, useState } from 'react';
import {
  QrCode,
  Wifi,
  WifiOff,
  Save,
  Trash2,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { SettingsMap, WhatsAppStatus } from '../types';
import { apiFetch } from '../api';

interface Props {
  onGlobalRefresh: () => void;
}

export default function SettingsView({ onGlobalRefresh }: Props) {
  const [settings, setSettings] = useState<SettingsMap | null>(null);
  const [wa, setWa] = useState<WhatsAppStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [waBusy, setWaBusy] = useState(false);

  async function load() {
    const [s, w] = await Promise.all([
      apiFetch<SettingsMap>('/api/settings'),
      apiFetch<WhatsAppStatus>('/api/whatsapp/status'),
    ]);
    setSettings(s);
    setWa(w);
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!wa || (wa.status !== 'connecting' && wa.status !== 'qr_ready')) return;
    const t = setInterval(async () => {
      const w = await apiFetch<WhatsAppStatus>('/api/whatsapp/status');
      setWa(w);
      if (w.status === 'connected') onGlobalRefresh();
    }, 2500);
    return () => clearInterval(t);
  }, [wa?.status]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setSavedMsg('');
    try {
      const updated = await apiFetch<SettingsMap>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSettings(updated);
      setSavedMsg('تم حفظ الإعدادات بنجاح ✓');
      onGlobalRefresh();
      setTimeout(() => setSavedMsg(''), 3000);
    } finally {
      setSaving(false);
    }
  }

  async function handleWaConnect() {
    setWaBusy(true);
    try {
      const w = await apiFetch<WhatsAppStatus>('/api/whatsapp/connect', { method: 'POST' });
      setWa(w);
      onGlobalRefresh();
    } finally {
      setWaBusy(false);
    }
  }

  async function handleWaDisconnect(clearAuth = false) {
    setWaBusy(true);
    try {
      const w = await apiFetch<WhatsAppStatus>('/api/whatsapp/disconnect', {
        method: 'POST',
        body: JSON.stringify({ clearAuth }),
      });
      setWa(w);
      onGlobalRefresh();
    } finally {
      setWaBusy(false);
    }
  }

  async function handleResetStore() {
    if (!confirm('هل تريد مسح جميع بيانات الزبونات والطلبات والبدء من الصفر؟ لا يمكن التراجع عن هذه الخطوة.')) return;
    await apiFetch('/api/store/reset', { method: 'POST' });
    setSavedMsg('تمت إعادة ضبط بيانات المتجر بنجاح ✓');
    onGlobalRefresh();
  }

  if (!settings || !wa) return <div className="p-8 text-center text-slate-400">جاري تحميل الإعدادات...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">إعدادات المتجر وربط واتساب</h1>
        <p className="text-xs text-slate-500">
          اربط حساب واتساب الأعمال واضبط أسعار الصرف ونسبة العمولة وأسلوب الردود التلقائية
        </p>
      </div>

      {/* WhatsApp Real Connection Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                wa.status === 'connected' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'
              }`}
            >
              {wa.status === 'connected' ? <Wifi className="w-6 h-6" /> : <QrCode className="w-6 h-6" />}
            </div>
            <div>
              <h2 className="font-extrabold text-base text-slate-900">ربط واتساب الأعمال</h2>
              <p className="text-xs text-slate-500">
                الحالة:{' '}
                <strong
                  className={
                    wa.status === 'connected'
                      ? 'text-emerald-600'
                      : wa.status === 'qr_ready'
                      ? 'text-amber-600'
                      : 'text-slate-600'
                  }
                >
                  {wa.status === 'connected'
                    ? `متصل بنجاح (${wa.phoneInfo?.name || wa.phoneInfo?.id})`
                    : wa.status === 'qr_ready'
                    ? 'بانتظار مسح رمز QR من تطبيق واتساب الأعمال'
                    : wa.status === 'connecting'
                    ? 'جاري الاتصال بواتساب...'
                    : 'غير متصل'}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {wa.status === 'disconnected' && (
              <button
                disabled={waBusy}
                onClick={handleWaConnect}
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <QrCode className="w-4 h-4" />
                توليد رمز QR والربط بواتساب
              </button>
            )}
            {wa.status !== 'disconnected' && (
              <>
                <button
                  disabled={waBusy}
                  onClick={() => handleWaDisconnect(false)}
                  className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <WifiOff className="w-4 h-4" />
                  فصل مؤقت
                </button>
                <button
                  disabled={waBusy}
                  onClick={() => handleWaDisconnect(true)}
                  className="flex items-center gap-1.5 bg-red-50 hover:bg-red-100 text-red-700 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  إلغاء الربط وتغيير الرقم
                </button>
              </>
            )}
          </div>
        </div>

        {wa.lastError && (
          <div className="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
            {wa.lastError}
          </div>
        )}

        {wa.qrDataUrl && (
          <div className="mt-5 flex flex-col md:flex-row items-center gap-6 p-5 bg-slate-50 rounded-2xl border border-slate-200">
            <img src={wa.qrDataUrl} alt="WhatsApp QR Code" className="w-56 h-56 rounded-2xl border-4 border-white shadow-md" />
            <div className="space-y-2 text-sm text-slate-700">
              <div className="font-extrabold text-slate-900 text-base">خطوات ربط واتساب الأعمال:</div>
              <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed">
                <li>افتح تطبيق <strong>واتساب الأعمال</strong> على الجوال.</li>
                <li>اضغط على النقاط الثلاث (⋮) أعلى الشاشة ← <strong>الأجهزة المرتبطة (Linked Devices)</strong>.</li>
                <li>اضغط <strong>ربط جهاز (Link a Device)</strong> ثم امسح رمز QR الظاهر أمامك.</li>
                <li>سيبدأ التطبيق فوراً باستقبال رسائل وصور الزبائن والرد عليها حسب إعداداتك.</li>
              </ol>
            </div>
          </div>
        )}
      </div>

      {/* Main Store & Pricing Settings Form */}
      <form onSubmit={handleSave} className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h2 className="font-extrabold text-base text-slate-900">إعدادات العملات (الريال السعودي واليمني) والتسعير</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">اسم المتجر (يظهر في الفواتير)</label>
              <input
                value={settings.store_name}
                onChange={(e) => setSettings({ ...settings, store_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-rose-700 mb-1">سعر الصرف: 1 ريال سعودي = كم ريال يمني؟</label>
              <input
                type="number"
                step="0.5"
                value={settings.sar_to_yer_rate}
                onChange={(e) => setSettings({ ...settings, sar_to_yer_rate: e.target.value })}
                className="w-full rounded-xl border-2 border-rose-200 bg-rose-50/30 px-3 py-2 text-sm font-extrabold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">سعر الصرف: 1 دولار = كم ريال سعودي؟</label>
              <input
                type="number"
                step="0.01"
                value={settings.usd_to_sar_rate}
                onChange={(e) => setSettings({ ...settings, usd_to_sar_rate: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">نوع العمولة على السعر الأحمر لشي إن</label>
              <select
                value={settings.shein_commission_type}
                onChange={(e) => setSettings({ ...settings, shein_commission_type: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="percent">نسبة مئوية (%)</option>
                <option value="fixed">مبلغ ثابت لكل قطعة (ر.س)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                قيمة العمولة ({settings.shein_commission_type === 'percent' ? '%' : 'ريال سعودي'})
              </label>
              <input
                type="number"
                step="0.5"
                value={settings.shein_commission_value}
                onChange={(e) => setSettings({ ...settings, shein_commission_value: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">تكلفة الشحن المضافة لكل قطعة (ر.س)</label>
              <input
                type="number"
                step="0.5"
                value={settings.shein_shipping_per_item_sar}
                onChange={(e) => setSettings({ ...settings, shein_shipping_per_item_sar: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">تقريب السعر اليمني لأقرب</label>
              <select
                value={settings.round_yer_to}
                onChange={(e) => setSettings({ ...settings, round_yer_to: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="1">بدون تقريب</option>
                <option value="50">أقرب 50 ريال يمني</option>
                <option value="100">أقرب 100 ريال يمني</option>
                <option value="500">أقرب 500 ريال يمني</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">عملة العرض في الردود والفواتير</label>
              <select
                value={settings.default_display_currency}
                onChange={(e) => setSettings({ ...settings, default_display_currency: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="BOTH">العملتان معاً (سعودي + يمني)</option>
                <option value="YER">ريال يمني فقط</option>
                <option value="SAR">ريال سعودي فقط</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">وضع الرد التلقائي</label>
              <select
                value={settings.bot_mode}
                onChange={(e) => setSettings({ ...settings, bot_mode: e.target.value as any })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
              >
                <option value="approve">مراجعة الرد قبل الإرسال</option>
                <option value="auto">رد تلقائي فوري</option>
                <option value="manual">إيقاف الرد التلقائي</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">رسالة الترحيب التلقائية للزبائن الجدد</label>
            <textarea
              rows={2}
              value={settings.bot_greeting}
              onChange={(e) => setSettings({ ...settings, bot_greeting: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {savedMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-bold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5" />
            {savedMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 bg-rose-600 hover:bg-rose-700 text-white px-6 py-3 rounded-xl font-extrabold text-sm shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
          </button>

          <button
            type="button"
            onClick={handleResetStore}
            className="flex items-center gap-1.5 bg-red-50 hover:bg-red-100 text-red-700 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            إعادة ضبط بيانات المتجر
          </button>
        </div>
      </form>
    </div>
  );
}
