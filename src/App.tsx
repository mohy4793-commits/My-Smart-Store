import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  MessageSquare,
  Users,
  Calculator,
  Store,
  Layers,
  ScanLine,
  Settings,
  Sparkles,
  Wifi,
  WifiOff,
  Menu,
  X,
} from 'lucide-react';
import { DashboardData } from './types';
import { apiFetch, isStaticPreviewMode } from './api';
import DashboardView from './components/DashboardView';
import ChatsView from './components/ChatsView';
import CustomersView from './components/CustomersView';
import SheinPricerView from './components/SheinPricerView';
import CatalogView from './components/CatalogView';
import BatchesView from './components/BatchesView';
import SorterView from './components/SorterView';
import SettingsView from './components/SettingsView';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'الرئيسية', icon: LayoutDashboard },
  { id: 'chats', label: 'محادثات البوت', icon: MessageSquare },
  { id: 'customers', label: 'سلال الزبونات والفواتير', icon: Users },
  { id: 'shein', label: 'تسعير شي إن (الأحمر)', icon: Calculator },
  { id: 'catalog', label: 'كتالوج التجار المحليين', icon: Store },
  { id: 'batches', label: 'مجمّع الدفعات والأرباح', icon: Layers },
  { id: 'sorter', label: 'ماسح الفرز بالكاميرا', icon: ScanLine },
  { id: 'settings', label: 'ربط واتساب والإعدادات', icon: Settings },
];

export default function App() {
  const [tab, setTab] = useState('dashboard');
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);

  async function refreshDashboard() {
    try {
      const data = await apiFetch<DashboardData>('/api/dashboard');
      setDashboard(data);
    } catch (err) {
      console.error('Dashboard load failed:', err);
    }
  }

  useEffect(() => {
    refreshDashboard();
    const interval = setInterval(refreshDashboard, 8000);
    return () => clearInterval(interval);
  }, []);

  function navigate(nextTab: string) {
    setTab(nextTab);
    setMobileMenu(false);
    refreshDashboard();
  }

  const pendingDrafts = dashboard?.stats.pendingDrafts || 0;
  const awaitingSort = dashboard?.stats.awaitingSort || 0;
  const isConnected = dashboard?.whatsapp.status === 'connected';

  return (
    <div className="min-h-screen flex bg-[#faf8f7] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-68 bg-white border-l border-slate-200/80 shadow-xs shrink-0 no-print">
        <div className="p-5 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 text-white flex items-center justify-center shadow-md shadow-rose-200">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-base text-slate-900 leading-tight">متجري الذكي</div>
              <div className="text-[11px] font-semibold text-rose-600">إدارة شي إن والتجار وواتساب</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            const badge =
              item.id === 'chats' && pendingDrafts > 0
                ? pendingDrafts
                : item.id === 'sorter' && awaitingSort > 0
                ? awaitingSort
                : 0;

            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer ${
                  active
                    ? 'bg-rose-600 text-white shadow-sm shadow-rose-200'
                    : 'text-slate-600 hover:bg-rose-50 hover:text-rose-700'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {badge > 0 && (
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-full font-extrabold ${
                      active ? 'bg-white text-rose-600' : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Connection footer pill */}
        <div className="p-4 border-t border-slate-100">
          <button
            onClick={() => navigate('settings')}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
              isConnected
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-700'
            }`}
          >
            <span className="flex items-center gap-2">
              {isConnected ? <Wifi className="w-4 h-4 text-emerald-600" /> : <WifiOff className="w-4 h-4 text-slate-400" />}
              <span>{isConnected ? 'واتساب متصل ويعمل' : 'ربط واتساب بـ QR'}</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header */}
        <header className="lg:hidden bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between sticky top-0 z-30 no-print">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <span className="font-extrabold text-sm">متجري الذكي</span>
          </div>
          <button
            onClick={() => setMobileMenu(!mobileMenu)}
            className="p-2 rounded-xl bg-slate-100 text-slate-700 cursor-pointer"
          >
            {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </header>

        {/* Mobile Drawer */}
        {mobileMenu && (
          <div className="lg:hidden bg-white border-b border-slate-200 p-3 grid grid-cols-2 gap-2 no-print">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => navigate(item.id)}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                    tab === item.id ? 'bg-rose-600 text-white' : 'bg-slate-50 text-slate-700'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {isStaticPreviewMode && (
            <div className="mb-5 p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-950 text-xs flex flex-wrap items-center justify-between gap-2 no-print">
              <div>
                <strong>🌐 وضع المعاينة التفاعلية في المتصفح:</strong> يمكنك الآن تجربة جميع الشاشات والحاسبات والفرز بالكاميرا مباشرةً (تُحفظ تجربتك داخل المتصفح). لتشغيل <strong>ربط واتساب الفعلي بـ QR</strong> حمّل النسخة الكاملة على الكمبيوتر.
              </div>
              <a
                href="https://github.com/mohy4793-commits/My-Smart-Store"
                target="_blank"
                rel="noreferrer"
                className="shrink-0 bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-1.5 rounded-xl font-bold"
              >
                تحميل النسخة الكاملة من GitHub
              </a>
            </div>
          )}
          {tab === 'dashboard' && (
            <DashboardView data={dashboard} onRefresh={refreshDashboard} onNavigate={navigate} />
          )}
          {tab === 'chats' && <ChatsView onGlobalRefresh={refreshDashboard} />}
          {tab === 'customers' && <CustomersView onGlobalRefresh={refreshDashboard} />}
          {tab === 'shein' && <SheinPricerView onGlobalRefresh={refreshDashboard} />}
          {tab === 'catalog' && <CatalogView onGlobalRefresh={refreshDashboard} />}
          {tab === 'batches' && <BatchesView onGlobalRefresh={refreshDashboard} />}
          {tab === 'sorter' && <SorterView onGlobalRefresh={refreshDashboard} />}
          {tab === 'settings' && <SettingsView onGlobalRefresh={refreshDashboard} />}
        </main>
      </div>
    </div>
  );
}
