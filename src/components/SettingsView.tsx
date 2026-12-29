import React, { useEffect, useState } from 'react';
import {
  QrCode,
  Wifi,
  WifiOff,
  Save,
  Trash2,
  CheckCircle2,
  RefreshCw,
  Smartphone,
  Copy,
  Check,
  Link2,
  BellRing,
  ExternalLink,
} from 'lucide-react';
import { SettingsMap, WhatsAppStatus } from '../types';
import { apiFetch, getServerUrl, setServerUrl, isStaticPreviewMode } from '../api';
import {
  isNativeAndroid,
  openInstalledWhatsApp,
  requestNotificationAccess,
  checkNotificationAccess,
} from '../nativeWhatsApp';

interface Props {
  onGlobalRefresh: () => void;
}

export default function SettingsView({ onGlobalRefresh }: Props) {
  const [settings, setSettings] = useState<SettingsMap | null>(null);
  const [wa, setWa] = useState<WhatsAppStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [waBusy, setWaBusy] = useState(false);
  const [waErr, setWaErr] = useState('');

  const onAndroid = isNativeAndroid();

  // Pairing mode: phone 8-char code (default — works on the SAME phone without camera!) vs instant notifications vs QR
  const [linkMethod, setLinkMethod] = useState<'phone' | 'notif' | 'qr'>('phone');
  const [pairingPhone, setPairingPhone] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLan, setCopiedLan] = useState(false);
  const [notifGranted, setNotifGranted] = useState(false);

  // Optional remote server URL for desktop/cloud syncing
  const [serverInput, setServerInput] = useState(getServerUrl());
  const [serverMsg, setServerMsg] = useState('');
  const [showServerConfig, setShowServerConfig] = useState(Boolean(getServerUrl()));

  async function load() {
    const [s, w] = await Promise.all([
      apiFetch<SettingsMap>('/api/settings'),
      apiFetch<WhatsAppStatus>('/api/whatsapp/status'),
    ]);
    setSettings(s);
    setWa(w);
    if (typeof w.notificationGranted === 'boolean') {
      setNotifGranted(w.notificationGranted);
    } else if (onAndroid) {
      setNotifGranted(await checkNotificationAccess());
    }
  }

  useEffect(() => {
    load();
    const onFocus = () => {
      if (onAndroid) {
        load().catch(() => {});
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, []);

  useEffect(() => {
    if (!wa || !['connecting', 'qr_ready', 'pairing_code_ready'].includes(wa.status)) return;
    const t = setInterval(async () => {
      try {
        const w = await apiFetch<WhatsAppStatus>('/api/whatsapp/status');
        setWa(w);
        if (w.status === 'connected') onGlobalRefresh();
      } catch {
        // ignore transient poll error
      }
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

  async function handleRequestPairingCode(e: React.FormEvent) {
    e.preventDefault();
    setWaErr('');
    const digits = pairingPhone.replace(/\D+/g, '');
    if (digits.length < 9) {
      setWaErr('يرجى إدخال رقم واتساب الأعمال كاملاً مع رمز الدولة بدون علامة + (مثلاً: 967771234567)');
      return;
    }
    setWaBusy(true);
    try {
      const w = await apiFetch<WhatsAppStatus>('/api/whatsapp/pairing-code', {
        method: 'POST',
        body: JSON.stringify({ phone: digits }),
      });
      setWa(w);
      if (isStaticPreviewMode && !onAndroid && !getServerUrl()) {
        setShowServerConfig(true);
      }
      onGlobalRefresh();
    } catch (err: any) {
      setWaErr(err.message || 'تعذر إصدار كود الربط');
    } finally {
      setWaBusy(false);
    }
  }

  async function handleWaConnectQr() {
    setWaErr('');
    setWaBusy(true);
    try {
      const w = await apiFetch<WhatsAppStatus>('/api/whatsapp/connect', { method: 'POST' });
      setWa(w);
      if (isStaticPreviewMode && !onAndroid && !getServerUrl()) {
        setShowServerConfig(true);
      }
      onGlobalRefresh();
    } catch (err: any) {
      setWaErr(err.message || 'تعذر بدء الاتصال');
    } finally {
      setWaBusy(false);
    }
  }

  async function handleEnableNotifLink() {
    setWaErr('');
    await requestNotificationAccess();
    setTimeout(() => {
      load().catch(() => {});
    }, 1200);
  }

  async function handleWaDisconnect(clearAuth = false) {
    setWaErr('');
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

  async function handleSaveServerUrl(e: React.FormEvent) {
    e.preventDefault();
    setServerMsg('');
    setServerUrl(serverInput);
    try {
      await load();
      onGlobalRefresh();
      setServerMsg(serverInput.trim() ? 'تم الاتصال بخادم المتجر بنجاح ✓ يمكنك الآن إصدار كود الربط بواتساب.' : 'تم التبديل للعمل المحلي على الهاتف.');
    } catch (err: any) {
      setServerUrl('');
      setServerMsg(err.message || 'تعذر الاتصال بالرابط، تأكد من صحته وتشغيل المتجر عليه.');
    }
  }

  async function handleResetStore() {
    if (!confirm('هل تريد مسح جميع بيانات الزبائن والطلبات والبدء من الصفر؟ لا يمكن التراجع عن هذه الخطوة.')) return;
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
          اربط حساب واتساب الأعمال بسهولة برقم الهاتف (بدون كاميرا) أو برمز QR، واضبط أسعار الصرف والعمولة
        </p>
      </div>

      {/* WhatsApp Connection Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                wa.status === 'connected' || notifGranted ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'
              }`}
            >
              {wa.status === 'connected' || notifGranted ? <Wifi className="w-6 h-6" /> : <Smartphone className="w-6 h-6" />}
            </div>
            <div>
              <h2 className="font-extrabold text-base text-slate-900">ربط واتساب الأعمال</h2>
              <p className="text-xs text-slate-500">
                الحالة:{' '}
                <strong
                  className={
                    wa.status === 'connected' || notifGranted
                      ? 'text-emerald-600'
                      : wa.status === 'pairing_code_ready' || wa.status === 'qr_ready'
                      ? 'text-amber-600'
                      : 'text-slate-600'
                  }
                >
                  {wa.status === 'connected'
                    ? `متصل بنجاح (${wa.phoneInfo?.name || wa.phoneInfo?.id})`
                    : notifGranted
                    ? 'متصل فوراً عبر إشعارات واتساب الأعمال ✓'
                    : wa.status === 'pairing_code_ready'
                    ? 'كود الربط جاهز — انسخه وأدخله في واتساب الأعمال'
                    : wa.status === 'qr_ready'
                    ? 'بانتظار مسح رمز QR من تطبيق واتساب الأعمال'
                    : wa.status === 'connecting'
                    ? 'جاري الاتصال بخوادم واتساب...'
                    : 'غير متصل'}
                </strong>
              </p>
            </div>
          </div>

          {wa.status !== 'disconnected' && (
            <div className="flex flex-wrap gap-2">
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
                تغيير الرقم
              </button>
            </div>
          )}
        </div>

        {/* Link Method Switcher (Phone 8-Char Code vs Instant Notification Link vs QR Code) */}
        {wa.status !== 'connected' && (
          <>
            <div className={`grid ${onAndroid ? 'grid-cols-3' : 'grid-cols-2'} gap-1.5 bg-slate-100 p-1 rounded-xl`}>
              <button
                type="button"
                onClick={() => {
                  setLinkMethod('phone');
                  setWaErr('');
                }}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg text-[11px] sm:text-xs font-extrabold transition cursor-pointer ${
                  linkMethod === 'phone' ? 'bg-white text-rose-600 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>كود 8 رموز</span>
              </button>

              {onAndroid && (
                <button
                  type="button"
                  onClick={() => {
                    setLinkMethod('notif');
                    setWaErr('');
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg text-[11px] sm:text-xs font-extrabold transition cursor-pointer ${
                    linkMethod === 'notif' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <BellRing className="w-4 h-4 shrink-0" />
                  <span>ربط فوري بدون كود</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setLinkMethod('qr');
                  setWaErr('');
                }}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg text-[11px] sm:text-xs font-extrabold transition cursor-pointer ${
                  linkMethod === 'qr' ? 'bg-white text-rose-600 shadow-xs' : 'text-slate-600'
                }`}
              >
                <QrCode className="w-4 h-4 shrink-0" />
                <span>رمز QR</span>
              </button>
            </div>

            {linkMethod === 'phone' ? (
              <div className="space-y-4">
                <form onSubmit={handleRequestPairingCode} className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="tel"
                    dir="ltr"
                    placeholder="967771234567"
                    value={pairingPhone}
                    onChange={(e) => setPairingPhone(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-mono text-left focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="submit"
                    disabled={waBusy}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Smartphone className="w-4 h-4" />
                    {waBusy ? 'جاري الاتصال وإصدار الكود...' : 'إصدار كود الربط (8 رموز)'}
                  </button>
                </form>

                {wa.pairingCode && (
                  <div className="p-5 rounded-2xl bg-emerald-50 border-2 border-emerald-300 text-center space-y-3">
                    <div className="text-xs font-bold text-emerald-800">
                      كود الربط الخاص بك (انسخه وأدخله في واتساب الأعمال):
                    </div>
                    <div
                      dir="ltr"
                      className="text-3xl sm:text-4xl font-black tracking-[0.25em] text-emerald-950 font-mono bg-white py-3 px-4 rounded-xl border border-emerald-200 select-all"
                    >
                      {wa.pairingCode}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard?.writeText(wa.pairingCode!.replace(/-/g, ''));
                          } catch {
                            // ignore
                          }
                          setCopiedCode(true);
                          setTimeout(() => setCopiedCode(false), 3000);
                          if (onAndroid) {
                            await openInstalledWhatsApp();
                          }
                        }}
                        className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer"
                      >
                        {copiedCode ? <Check className="w-4 h-4" /> : <ExternalLink className="w-4 h-4" />}
                        {copiedCode
                          ? 'تم النسخ ✓ جاري فتح واتساب...'
                          : onAndroid
                          ? 'نسخ الكود وفتح واتساب الآن'
                          : 'نسخ كود الربط'}
                      </button>
                      {onAndroid && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(wa.pairingCode!.replace(/-/g, ''));
                            setCopiedCode(true);
                            setTimeout(() => setCopiedCode(false), 2000);
                          }}
                          className="inline-flex items-center gap-1.5 bg-white border border-emerald-300 text-emerald-800 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                        >
                          <Copy className="w-4 h-4" />
                          نسخ فقط
                        </button>
                      )}
                    </div>
                    <div className="text-[11px] text-emerald-800">
                      ملاحظة: سيصلك أيضاً إشعار مباشر من واتساب على هاتفك لتسهيل إدخال الكود فوراً.
                    </div>
                  </div>
                )}

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-xs text-slate-700 leading-relaxed">
                  <div className="font-extrabold text-slate-900">طريقة الربط على نفس الهاتف بدون كاميرا:</div>
                  <ol className="list-decimal list-inside space-y-1">
                    <li>أدخل رقم واتساب الأعمال مع رمز الدولة بدون علامة + (مثلاً <code>96777...</code> أو <code>9665...</code>) واضغط <strong>إصدار كود الربط</strong>.</li>
                    <li>اضغط <strong>نسخ الكود وفتح واتساب الآن</strong>.</li>
                    <li>في <strong>واتساب الأعمال</strong> افتح القائمة (⋮) ← <strong>الأجهزة المرتبطة</strong> ← <strong>ربط جهاز</strong> ← <strong>«الربط برقم الهاتف بدلاً من ذلك»</strong>.</li>
                    <li>ألصق الكود وسيتم الربط الكامل (قراءة الرسائل والصور والرد التلقائي) خلال ثوانٍ!</li>
                  </ol>
                </div>
              </div>
            ) : linkMethod === 'notif' && onAndroid ? (
              <div className="space-y-4">
                <div
                  className={`p-4 rounded-2xl border-2 space-y-3 ${
                    notifGranted ? 'bg-emerald-50 border-emerald-300' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-extrabold text-sm text-slate-900">
                        {notifGranted ? 'الربط الفوري عبر إشعارات واتساب مفعّل ✓' : 'الربط الفوري بدون كود وبدون QR'}
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        يقرأ رسائل واتساب وواتساب الأعمال الواردة على هاتفك فوراً، ويسجّل الزبائن، ويرد عليها تلقائياً عبر نظام الرد السريع الرسمي في أندرويد دون الحاجة لأي كود أو رمز QR.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleEnableNotifLink}
                    className={`w-full py-3 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer ${
                      notifGranted
                        ? 'bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    <BellRing className="w-4 h-4" />
                    {notifGranted ? 'إدارة صلاحية إشعارات واتساب' : 'تفعيل صلاحية قراءة والرد على إشعارات واتساب الآن'}
                  </button>

                  {!notifGranted && (
                    <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-600">
                      <li>اضغط الزر الأخضر أعلاه لفتح شاشة <strong>الوصول إلى الإشعارات</strong> في هاتفك.</li>
                      <li>ابحث عن <strong>متجري الذكي</strong> وفعّل المفتاح بجانبه ثم اضغط <strong>سماح</strong>.</li>
                      <li>ارجع إلى التطبيق وسيبدأ الربط الفوري مع واتساب الأعمال تلقائياً!</li>
                    </ol>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {wa.status === 'disconnected' && (
                  <button
                    disabled={waBusy}
                    onClick={handleWaConnectQr}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <QrCode className="w-4 h-4" />
                    {waBusy ? 'جاري توليد رمز QR...' : 'توليد رمز QR للربط من جهاز آخر'}
                  </button>
                )}

                {wa.qrDataUrl && (
                  <div className="flex flex-col md:flex-row items-center gap-6 p-5 bg-slate-50 rounded-2xl border border-slate-200">
                    <img src={wa.qrDataUrl} alt="WhatsApp QR Code" className="w-52 h-52 rounded-2xl border-4 border-white shadow-md" />
                    <div className="space-y-2 text-sm text-slate-700">
                      <div className="font-extrabold text-slate-900 text-base">خطوات الربط برمز QR:</div>
                      <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed">
                        <li>افتح تطبيق <strong>واتساب الأعمال</strong> على هاتف آخر.</li>
                        <li>اضغط على النقاط الثلاث (⋮) ← <strong>الأجهزة المرتبطة</strong> ← <strong>ربط جهاز</strong>.</li>
                        <li>امسح رمز QR الظاهر أمامك.</li>
                      </ol>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {(waErr || wa.lastError) && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold leading-relaxed">
            {waErr || wa.lastError}
          </div>
        )}

        {/* Standalone Web Direct WhatsApp Info (only shown on static web preview, not native APK where built-in engine runs!) */}
        {isStaticPreviewMode && !onAndroid && !getServerUrl() && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs leading-relaxed">
            <strong>الإرسال المباشر عبر واتساب يعمل فوراً:</strong> يمكنك إرسال الفواتير والتسعير وإشعارات الوصول بضغطة زر. وللربط المباشر بكود 8 رموز أو الرد التلقائي الكامل بدون خادم، ثبّت تطبيق الأندرويد أو نسخة الكمبيوتر.
          </div>
        )}

        {/* Desktop LAN URL Helper for Connecting Phone App on Same Wi-Fi */}
        {!isStaticPreviewMode && wa.lanUrls && wa.lanUrls.length > 0 && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-slate-700">
              <strong>رابط ربط تطبيق الجوال على نفس الواي فاي:</strong>{' '}
              <code dir="ltr" className="bg-white px-2 py-0.5 rounded border border-slate-200 font-mono text-slate-900">
                {wa.lanUrls[0]}
              </code>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(wa.lanUrls![0]);
                setCopiedLan(true);
                setTimeout(() => setCopiedLan(false), 2000);
              }}
              className="inline-flex items-center gap-1 bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg font-bold cursor-pointer"
            >
              {copiedLan ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedLan ? 'تم النسخ ✓' : 'نسخ الرابط'}
            </button>
          </div>
        )}

        {/* Mobile/Web Optional Store Server Connector (so Android APK can link to cloud/PC live bot!) */}
        {(isStaticPreviewMode || Boolean(getServerUrl())) && (
          <div className="pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowServerConfig(!showServerConfig)}
              className="flex items-center gap-1.5 text-xs font-bold text-rose-600 hover:underline cursor-pointer"
            >
              <Link2 className="w-4 h-4" />
              <span>{getServerUrl() ? `متصل بخادم المتجر (${getServerUrl()}) — تعديل الرابط` : 'ربط الهاتف بخادم المتجر (لتشغيل الرد التلقائي 24 ساعة)'}</span>
            </button>

            {showServerConfig && (
              <form onSubmit={handleSaveServerUrl} className="mt-3 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  أدخل رابط المتجر السحابي أو عنوان جهاز الكمبيوتر على نفس الواي فاي (مثلاً <code>http://192.168.1.5:3456</code>) لمزامنة الزبائن وتفعيل كود الربط بواتساب (8 رموز) مباشرة من هاتفك:
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    dir="ltr"
                    type="url"
                    placeholder="http://192.168.1.5:3456"
                    value={serverInput}
                    onChange={(e) => setServerInput(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-left"
                  />
                  <button
                    type="submit"
                    className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    حفظ والاتصال
                  </button>
                </div>
                {serverMsg && <div className="text-xs font-bold text-emerald-700">{serverMsg}</div>}
              </form>
            )}
          </div>
        )}
      </div>

      {/* Main Store & Pricing Settings Form */}
      <form onSubmit={handleSave} className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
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
