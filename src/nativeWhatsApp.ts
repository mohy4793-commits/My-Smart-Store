// @ts-ignore - qrcode ships JS without bundled .d.ts
import QRCode from 'qrcode';
import { WhatsAppStatus } from './types';

const DEFAULT_ENGINE_URL = 'http://127.0.0.1:18456';

interface NativeWhatsAppBridge {
  ensureEngineRunning(): Promise<{ engineUrl: string; ready: boolean; error?: string }>;
  checkNotificationPermission(): Promise<{ granted: boolean }>;
  requestNotificationPermission(): Promise<{ opened: boolean }>;
  replyViaNotification(opts: { contact: string; phone?: string; message: string }): Promise<{ sent: boolean }>;
  getPendingNotificationMessages(): Promise<{
    messages: Array<{ contact: string; phone: string; body: string; packageName: string; timestamp: number }>;
  }>;
  openWhatsAppApp(): Promise<{ opened: boolean }>;
  addListener?(
    eventName: string,
    cb: (data: { contact: string; phone: string; body: string; packageName: string; timestamp: number }) => void
  ): Promise<{ remove: () => void }> | { remove: () => void };
}

export interface IncomingNativeMessage {
  name: string;
  phone: string;
  jid?: string;
  body: string;
  mediaUrl?: string;
  mediaType?: string;
  source: 'whatsmeow' | 'notification';
  timestamp: number;
}

let cachedEngineUrl = DEFAULT_ENGINE_URL;
let cachedEngineReady = false;
let lastInboxSeq = 0;

export function isNativeAndroid(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as any).Capacitor;
  if (!cap) return false;
  try {
    return Boolean(cap.isNativePlatform?.() || cap.Plugins?.NativeWhatsApp);
  } catch {
    return false;
  }
}

function getPlugin(): NativeWhatsAppBridge | null {
  if (typeof window === 'undefined') return null;
  return ((window as any).Capacitor?.Plugins?.NativeWhatsApp as NativeWhatsAppBridge) || null;
}

export async function ensureNativeEngine(): Promise<{ url: string; ready: boolean; error: string }> {
  const plugin = getPlugin();
  let error = '';
  if (plugin?.ensureEngineRunning) {
    try {
      const res = await plugin.ensureEngineRunning();
      if (res?.engineUrl) cachedEngineUrl = res.engineUrl;
      if (res?.ready) cachedEngineReady = true;
      if (res?.error) error = res.error;
    } catch (e: any) {
      error = e?.message || '';
    }
  }

  try {
    const resp = await fetch(`${cachedEngineUrl}/wa/health`);
    if (resp.ok) {
      cachedEngineReady = true;
      return { url: cachedEngineUrl, ready: true, error: '' };
    }
  } catch {
    // ignore
  }
  return { url: cachedEngineUrl, ready: cachedEngineReady, error };
}

export async function checkNotificationAccess(): Promise<boolean> {
  const plugin = getPlugin();
  if (!plugin?.checkNotificationPermission) return false;
  try {
    const res = await plugin.checkNotificationPermission();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function requestNotificationAccess(): Promise<boolean> {
  const plugin = getPlugin();
  if (!plugin?.requestNotificationPermission) return false;
  try {
    const res = await plugin.requestNotificationPermission();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function openInstalledWhatsApp(): Promise<boolean> {
  const plugin = getPlugin();
  if (plugin?.openWhatsAppApp) {
    try {
      const res = await plugin.openWhatsAppApp();
      if (res?.opened) return true;
    } catch {
      // fall through
    }
  }
  try {
    window.location.href = 'https://wa.me/';
    return true;
  } catch {
    return false;
  }
}

async function normalizeEngineStatus(raw: any, botMode: WhatsAppStatus['botMode'], notifGranted: boolean): Promise<WhatsAppStatus> {
  let qrDataUrl = '';
  if (raw?.qrString) {
    try {
      qrDataUrl = await QRCode.toDataURL(raw.qrString, { width: 320, margin: 2 });
    } catch {
      qrDataUrl = '';
    }
  }
  return {
    provider: 'baileys',
    status: raw?.status || 'disconnected',
    qrDataUrl,
    pairingCode: raw?.pairingCode || '',
    phoneInfo: raw?.phoneInfo || null,
    lastError: raw?.lastError || '',
    botMode,
    engineReady: true,
    engineName: raw?.engine || 'whatsmeow-native',
    notificationGranted: notifGranted,
  };
}

export async function fetchNativeWhatsAppStatus(botMode: WhatsAppStatus['botMode']): Promise<WhatsAppStatus> {
  const [eng, notifGranted] = await Promise.all([ensureNativeEngine(), checkNotificationAccess()]);
  if (!eng.ready) {
    return {
      provider: 'baileys',
      status: 'disconnected',
      qrDataUrl: '',
      pairingCode: '',
      phoneInfo: null,
      lastError: eng.error || '',
      botMode,
      engineReady: false,
      notificationGranted: notifGranted,
    };
  }
  try {
    const res = await fetch(`${eng.url}/wa/status`);
    const data = await res.json();
    return await normalizeEngineStatus(data, botMode, notifGranted);
  } catch (err: any) {
    return {
      provider: 'baileys',
      status: 'disconnected',
      qrDataUrl: '',
      pairingCode: '',
      phoneInfo: null,
      lastError: err?.message || '',
      botMode,
      engineReady: false,
      notificationGranted: notifGranted,
    };
  }
}

export async function requestNativePairingCode(
  phone: string,
  botMode: WhatsAppStatus['botMode']
): Promise<WhatsAppStatus> {
  const [eng, notifGranted] = await Promise.all([ensureNativeEngine(), checkNotificationAccess()]);
  if (!eng.ready) {
    throw new Error(
      eng.error
        ? `تعذر تشغيل محرك الربط على الهاتف: ${eng.error}`
        : 'محرك الربط لا يزال قيد التشغيل، يرجى المحاولة بعد ثوانٍ أو استخدام خيار «ربط فوري بدون كود».'
    );
  }
  const res = await fetch(`${eng.url}/wa/pairing-code`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'تعذر إصدار كود الربط من خوادم واتساب');
  }
  return await normalizeEngineStatus(data, botMode, notifGranted);
}

export async function requestNativeQrConnect(botMode: WhatsAppStatus['botMode']): Promise<WhatsAppStatus> {
  const [eng, notifGranted] = await Promise.all([ensureNativeEngine(), checkNotificationAccess()]);
  if (!eng.ready) {
    throw new Error('محرك الربط قيد التهيئة، حاول مجدداً بعد لحظات.');
  }
  const res = await fetch(`${eng.url}/wa/connect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'تعذر توليد رمز QR');
  }
  return await normalizeEngineStatus(data, botMode, notifGranted);
}

export async function disconnectNativeWhatsApp(
  clearAuth: boolean,
  botMode: WhatsAppStatus['botMode']
): Promise<WhatsAppStatus> {
  const [eng, notifGranted] = await Promise.all([ensureNativeEngine(), checkNotificationAccess()]);
  if (!eng.ready) {
    return {
      provider: 'baileys',
      status: 'disconnected',
      qrDataUrl: '',
      pairingCode: '',
      phoneInfo: null,
      lastError: '',
      botMode,
      engineReady: false,
      notificationGranted: notifGranted,
    };
  }
  const res = await fetch(`${eng.url}/wa/disconnect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clearAuth }),
  });
  const data = await res.json().catch(() => ({}));
  return await normalizeEngineStatus(data, botMode, notifGranted);
}

export async function sendNativeWhatsAppMessage(opts: {
  phone?: string;
  jid?: string;
  contactName?: string;
  text: string;
}): Promise<{ delivered: boolean; channel: string; error?: string }> {
  if (!isNativeAndroid()) {
    return { delivered: false, channel: 'web' };
  }

  // Priority 1: Embedded whatsmeow multi-device engine
  const eng = await ensureNativeEngine();
  if (eng.ready) {
    try {
      const res = await fetch(`${eng.url}/wa/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: opts.phone || '',
          jid: opts.jid || '',
          text: opts.text,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.delivered) {
        return { delivered: true, channel: 'whatsmeow' };
      }
    } catch {
      // fall through to Notification RemoteInput
    }
  }

  // Priority 2: Android NotificationListenerService RemoteInput silent reply
  const plugin = getPlugin();
  if (plugin?.replyViaNotification) {
    try {
      const r = await plugin.replyViaNotification({
        contact: opts.contactName || opts.phone || '',
        phone: opts.phone || '',
        message: opts.text,
      });
      if (r?.sent) {
        return { delivered: true, channel: 'notification_reply' };
      }
    } catch {
      // fall through
    }
  }

  return { delivered: false, channel: 'direct_launch' };
}

export function startNativeIncomingBridge(onMessage: (msg: IncomingNativeMessage) => Promise<void> | void): () => void {
  if (!isNativeAndroid()) return () => {};

  let stopped = false;
  let listenerHandle: { remove: () => void } | null = null;
  const plugin = getPlugin();

  // 1) Subscribe to live WhatsApp NotificationListenerService events
  if (plugin?.addListener) {
    Promise.resolve(
      plugin.addListener('whatsappNotificationMessage', (ev) => {
        if (stopped || !ev?.body) return;
        onMessage({
          name: ev.contact || ev.phone || 'زبونة',
          phone: ev.phone || '',
          body: ev.body,
          source: 'notification',
          timestamp: ev.timestamp || Date.now(),
        });
      })
    )
      .then((h) => {
        if (stopped) h?.remove?.();
        else listenerHandle = h;
      })
      .catch(() => {});
  }

  // 2) Poll embedded whatsmeow inbox + drain any buffered background notifications
  async function tick() {
    if (stopped) return;
    if (plugin?.getPendingNotificationMessages) {
      try {
        const res = await plugin.getPendingNotificationMessages();
        for (const ev of res?.messages || []) {
          if (!ev?.body) continue;
          await onMessage({
            name: ev.contact || ev.phone || 'زبونة',
            phone: ev.phone || '',
            body: ev.body,
            source: 'notification',
            timestamp: ev.timestamp || Date.now(),
          });
        }
      } catch {
        // ignore
      }
    }

    try {
      const res = await fetch(`${cachedEngineUrl}/wa/inbox?since=${lastInboxSeq}`);
      if (res.ok) {
        const data = await res.json();
        for (const m of data?.messages || []) {
          if (typeof m.seq === 'number' && m.seq > lastInboxSeq) {
            lastInboxSeq = m.seq;
          }
          await onMessage({
            name: m.name || m.phone || 'زبونة',
            phone: m.phone || '',
            jid: m.jid || '',
            body: m.body || (m.mediaUrl ? '[صورة منتج]' : ''),
            mediaUrl: m.mediaUrl || '',
            mediaType: m.mediaType || 'text',
            source: 'whatsmeow',
            timestamp: m.timestamp || Date.now(),
          });
        }
      }
    } catch {
      // engine not yet connected
    }
  }

  ensureNativeEngine().then(() => tick()).catch(() => {});
  const timer = window.setInterval(tick, 3500);

  return () => {
    stopped = true;
    window.clearInterval(timer);
    listenerHandle?.remove?.();
  };
}
