import React, { useEffect, useState, useRef } from 'react';
import {
  Send,
  Bot,
  User,
  Check,
  X,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  ShoppingBag,
  PauseCircle,
  PlayCircle,
  DollarSign,
  MessageCircle,
} from 'lucide-react';
import { Customer, ChatMessage } from '../types';
import { apiFetch, fmtSar, fmtYer, openWhatsAppDirect } from '../api';

interface Props {
  onGlobalRefresh: () => void;
}

export default function ChatsView({ onGlobalRefresh }: Props) {
  const [chats, setChats] = useState<Customer[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activeCustomer, setActiveCustomer] = useState<Customer | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [draftEdits, setDraftEdits] = useState<Record<number, string>>({});
  const [sending, setSending] = useState(false);

  // Manual incoming message entry state
  const [showSim, setShowSim] = useState(false);
  const [simName, setSimName] = useState('');
  const [simPhone, setSimPhone] = useState('');
  const [simBody, setSimBody] = useState('');
  const [simFile, setSimFile] = useState<File | null>(null);
  const [simLoading, setSimLoading] = useState(false);

  // Inline quick Red Price modal for quoted items
  const [quickRedVal, setQuickRedVal] = useState('');
  const [pricingItemId, setPricingItemId] = useState<number | null>(null);

  const endRef = useRef<HTMLDivElement>(null);

  async function loadChats() {
    const list = await apiFetch<Customer[]>('/api/chats');
    setChats(list);
    if (!selectedId && list.length > 0) {
      setSelectedId(list[0].id);
    }
  }

  async function loadThread(id: number) {
    const data = await apiFetch<{ customer: Customer; messages: ChatMessage[] }>(`/api/chats/${id}/messages`);
    setActiveCustomer(data.customer);
    setMessages(data.messages);
    const edits: Record<number, string> = {};
    data.messages.forEach((m) => {
      if (m.status === 'draft') edits[m.id] = m.body;
    });
    setDraftEdits(edits);
  }

  useEffect(() => {
    loadChats();
    const t = setInterval(loadChats, 6000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (selectedId) loadThread(selectedId);
  }, [selectedId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function handleSendManual(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    const text = replyText.trim();
    setSending(true);
    try {
      const res = await apiFetch(`/api/chats/${selectedId}/send`, {
        method: 'POST',
        body: JSON.stringify({ body: text }),
      });
      setReplyText('');
      if (!res?.delivery?.delivered && activeCustomer?.phone) {
        openWhatsAppDirect(activeCustomer.phone, text);
      }
      await loadThread(selectedId);
      await loadChats();
    } finally {
      setSending(false);
    }
  }

  async function handleApproveDraft(msgId: number) {
    const finalBody = draftEdits[msgId] ?? messages.find((m) => m.id === msgId)?.body ?? '';
    const res = await apiFetch(`/api/messages/${msgId}/approve`, {
      method: 'POST',
      body: JSON.stringify({ body: finalBody }),
    });
    if (!res?.delivery?.delivered && activeCustomer?.phone && finalBody) {
      openWhatsAppDirect(activeCustomer.phone, finalBody);
    }
    if (selectedId) await loadThread(selectedId);
    await loadChats();
    onGlobalRefresh();
  }

  async function handleRejectDraft(msgId: number) {
    await apiFetch(`/api/messages/${msgId}/reject`, { method: 'POST' });
    if (selectedId) await loadThread(selectedId);
    await loadChats();
    onGlobalRefresh();
  }

  async function toggleCustomerAi() {
    if (!activeCustomer) return;
    await apiFetch(`/api/customers/${activeCustomer.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ ai_enabled: !activeCustomer.ai_enabled }),
    });
    await loadThread(activeCustomer.id);
    await loadChats();
  }

  async function handleSimulateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!simBody.trim() && !simFile) return;
    setSimLoading(true);
    try {
      const fd = new FormData();
      fd.append('name', simName);
      fd.append('phone', simPhone);
      fd.append('body', simBody);
      if (simFile) fd.append('image', simFile);
      const res = await apiFetch('/api/whatsapp/simulate', { method: 'POST', body: fd });
      setSimBody('');
      setSimFile(null);
      setShowSim(false);
      await loadChats();
      if (res.customer?.id) {
        setSelectedId(res.customer.id);
        await loadThread(res.customer.id);
      }
      onGlobalRefresh();
    } finally {
      setSimLoading(false);
    }
  }

  async function handleApplyRedPriceToQuoted(itemId: number, draftMsgId: number) {
    const red = Number(quickRedVal);
    if (!red || red <= 0) return;
    const updated = await apiFetch(`/api/order-items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ red_price_sar: red }),
    });
    const newReply = `أهلاً بكِ يا غالية 🌸\n🛍️ المنتج: ${updated.title}\n❤️ السعر الأحمر: ${updated.red_price_sar} ر.س\n💰 السعر النهائي شامل العمولة والشحن: *${fmtSar(updated.unit_sell_sar)} (${fmtYer(updated.unit_sell_yer)})*\n\nإذا تحبي أضيفه لسلتك ردي بـ *«اعتمدي»* مع المقاس واللون ✨`;
    setDraftEdits((prev) => ({ ...prev, [draftMsgId]: newReply }));
    setPricingItemId(null);
    setQuickRedVal('');
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">محادثات الواتساب والبوت الذكي</h1>
          <p className="text-xs text-slate-500">
            البوت يقرأ رسائل وصور الزبونات، يسعّر بالسعر الأحمر وكتالوج التجار، ويضيف الطلبات المؤكدة للسلة تلقائياً
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (activeCustomer) {
                setSimName(activeCustomer.name);
                setSimPhone(activeCustomer.phone);
              } else {
                setSimName('');
                setSimPhone('');
              }
              setShowSim(true);
            }}
            className="flex items-center gap-2 bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            تسجيل رسالة / طلب زبونة
          </button>
          <button
            onClick={() => {
              loadChats();
              if (selectedId) loadThread(selectedId);
            }}
            className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
            title="تحديث"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Chat Container */}
      <div className="grid grid-cols-1 lg:grid-cols-12 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden min-h-[620px]">
        {/* Customers Chat Sidebar */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-l border-slate-200 flex flex-col max-h-[660px]">
          <div className="p-3 border-b border-slate-100 bg-slate-50/60 font-bold text-xs text-slate-600">
            قائمة المحادثات ({chats.length})
          </div>
          <div className="flex-1 overflow-y-auto custom-scroll divide-y divide-slate-100">
            {chats.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-400">
                لا توجد محادثات بعد. ستظهر محادثات الزبونات هنا تلقائياً عند ربط واتساب أو تسجيل طلب جديد.
              </div>
            )}
            {chats.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={`w-full text-right p-3.5 transition flex items-start gap-3 cursor-pointer ${
                  selectedId === c.id ? 'bg-rose-50/80' : 'hover:bg-slate-50'
                }`}
              >
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-rose-500 to-pink-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                  #{c.bag_number}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 truncate">{c.name}</span>
                    {Number(c.draft_count || 0) > 0 && (
                      <span className="bg-amber-100 text-amber-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0">
                        {c.draft_count} مسودة
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
                    {c.last_message || c.phone}
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400">
                    <span>{c.phone}</span>
                    {!c.ai_enabled && <span className="text-amber-600 font-bold">• البوت متوقف</span>}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Active Conversation Panel */}
        <div className="lg:col-span-8 flex flex-col max-h-[660px] bg-[#f7f4f2]">
          {!activeCustomer ? (
            <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">
              اختاري محادثة من القائمة
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="p-3.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-700 font-extrabold flex items-center justify-center">
                    #{activeCustomer.bag_number}
                  </div>
                  <div>
                    <div className="font-bold text-slate-900 text-sm">{activeCustomer.name}</div>
                    <div className="text-xs text-slate-500">
                      {activeCustomer.phone} • السلة: {activeCustomer.totals?.confirmed_count || 0} قطع • المتبقي:{' '}
                      <strong className="text-rose-600">
                        {fmtSar(activeCustomer.totals?.remaining_sar)} ({fmtYer(activeCustomer.totals?.remaining_yer)})
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {activeCustomer.phone && (
                    <button
                      type="button"
                      onClick={() => openWhatsAppDirect(activeCustomer.phone, '')}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                      فتح في واتساب
                    </button>
                  )}
                  <button
                    onClick={toggleCustomerAi}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      activeCustomer.ai_enabled
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                        : 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    {activeCustomer.ai_enabled ? (
                      <>
                        <PauseCircle className="w-4 h-4" />
                        البوت مفعّل (اضغطي للإيقاف)
                      </>
                    ) : (
                      <>
                        <PlayCircle className="w-4 h-4" />
                        البوت متوقف (تدخل يدوي)
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-3">
                {messages.map((m) => {
                  const isIn = m.direction === 'in';
                  const isDraft = m.status === 'draft';
                  let parsedAnalysis: any = null;
                  try {
                    if (m.ai_analysis_json) parsedAnalysis = JSON.parse(m.ai_analysis_json);
                  } catch {
                    // ignore
                  }

                  if (m.status === 'rejected') return null;

                  return (
                    <div key={m.id} className={`flex ${isIn ? 'justify-start' : 'justify-end'}`}>
                      <div
                        className={`max-w-[85%] rounded-2xl p-3.5 shadow-sm ${
                          isIn
                            ? 'bg-white text-slate-800 rounded-tr-none border border-slate-200/80'
                            : isDraft
                            ? 'bg-amber-50 text-slate-800 border-2 border-amber-300 rounded-tl-none w-full max-w-[90%]'
                            : 'bg-emerald-600 text-white rounded-tl-none'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] mb-1 opacity-75">
                          {isIn ? <User className="w-3 h-3" /> : m.is_ai ? <Bot className="w-3 h-3" /> : <ShoppingBag className="w-3 h-3" />}
                          <span className="font-bold">
                            {isIn ? activeCustomer.name : isDraft ? 'مسودة رد ذكي (بانتظار موافقتك)' : m.is_ai ? 'البوت الذكي' : 'أنتِ'}
                          </span>
                          <span>• {m.created_at?.slice(11, 16)}</span>
                        </div>

                        {m.media_url && (
                          <img
                            src={m.media_url}
                            alt="صورة المنتج"
                            className="rounded-xl max-h-56 object-contain mb-2 border border-slate-200 bg-slate-50"
                          />
                        )}

                        {isDraft ? (
                          <div className="space-y-2.5">
                            {parsedAnalysis?.needs_red_price && parsedAnalysis?.quoted_item_id && (
                              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs">
                                <div className="font-bold text-rose-800 mb-1.5 flex items-center gap-1">
                                  <DollarSign className="w-3.5 h-3.5" />
                                  أدخلي السعر الأحمر من شي إن لحساب الرد تلقائياً بالريال السعودي واليمني:
                                </div>
                                <div className="flex gap-2">
                                  <input
                                    type="number"
                                    step="0.01"
                                    placeholder="السعر الأحمر (ر.س) مثلاً 55"
                                    value={pricingItemId === parsedAnalysis.quoted_item_id ? quickRedVal : ''}
                                    onFocus={() => setPricingItemId(parsedAnalysis.quoted_item_id)}
                                    onChange={(e) => {
                                      setPricingItemId(parsedAnalysis.quoted_item_id);
                                      setQuickRedVal(e.target.value);
                                    }}
                                    className="flex-1 bg-white border border-rose-200 rounded-lg px-2.5 py-1.5 text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleApplyRedPriceToQuoted(parsedAnalysis.quoted_item_id, m.id)}
                                    className="bg-rose-600 text-white px-3 py-1.5 rounded-lg font-bold hover:bg-rose-700 cursor-pointer"
                                  >
                                    احسبي وحدّثي الرد
                                  </button>
                                </div>
                              </div>
                            )}

                            <textarea
                              rows={4}
                              value={draftEdits[m.id] ?? m.body}
                              onChange={(e) => setDraftEdits((prev) => ({ ...prev, [m.id]: e.target.value }))}
                              className="w-full bg-white border border-amber-200 rounded-xl p-2.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-amber-400"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleApproveDraft(m.id)}
                                className="flex-1 flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white py-2 rounded-xl text-xs font-bold cursor-pointer"
                              >
                                <Check className="w-4 h-4" />
                                اعتماد وإرسال للزبونة
                              </button>
                              <button
                                onClick={() => handleRejectDraft(m.id)}
                                className="px-3 py-2 bg-white border border-red-200 text-red-600 hover:bg-red-50 rounded-xl text-xs font-bold cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="text-sm whitespace-pre-line leading-relaxed">{m.body}</div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>

              {/* Manual Reply Bar */}
              <form onSubmit={handleSendManual} className="p-3 bg-white border-t border-slate-200 flex items-center gap-2">
                <input
                  type="text"
                  placeholder="اكتبي رداً يدوياً للزبونة..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
                <button
                  type="submit"
                  disabled={sending || !replyText.trim()}
                  className="bg-rose-600 hover:bg-rose-700 text-white px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  إرسال
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Log New Customer Message / Order Modal */}
      {showSim && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900">تسجيل رسالة أو طلب زبونة</h3>
              <button onClick={() => setShowSim(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSimulateSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">اسم الزبونة</label>
                  <input
                    required
                    placeholder="اسم الزبونة"
                    value={simName}
                    onChange={(e) => setSimName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">رقم الواتساب</label>
                  <input
                    required
                    placeholder="9677..."
                    value={simPhone}
                    onChange={(e) => setSimPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">نص الرسالة أو رابط المنتج</label>
                <textarea
                  rows={3}
                  placeholder="أدخلي نص طلب الزبونة أو رابط شي إن أو استفسارها..."
                  value={simBody}
                  onChange={(e) => setSimBody(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">إرفاق صورة المنتج (اختياري)</label>
                <label className="flex items-center gap-2 border border-dashed border-slate-300 rounded-xl p-3 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer">
                  <ImageIcon className="w-4 h-4 text-rose-500" />
                  <span>{simFile ? simFile.name : 'اختاري صورة المنتج...'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setSimFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={simLoading}
                className="w-full bg-rose-600 hover:bg-rose-700 text-white py-2.5 rounded-xl font-bold text-sm cursor-pointer disabled:opacity-50"
              >
                {simLoading ? 'جاري التحليل وتجهيز الرد...' : 'حفظ وتحليل الطلب'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
