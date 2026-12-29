import { handleDemoRequest } from './demoStore';

const SERVER_URL_KEY = 'mss_server_url';
export let isStaticPreviewMode = false;

export function getServerUrl(): string {
  try {
    return (localStorage.getItem(SERVER_URL_KEY) || '').trim().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function setServerUrl(url: string) {
  const clean = (url || '').trim().replace(/\/+$/, '');
  try {
    if (clean) localStorage.setItem(SERVER_URL_KEY, clean);
    else localStorage.removeItem(SERVER_URL_KEY);
  } catch {
    // ignore
  }
  isStaticPreviewMode = false;
}

export function openWhatsAppDirect(phone: string, text: string) {
  const clean = String(phone || '').replace(/\D+/g, '');
  const base = clean ? `https://wa.me/${clean}` : 'https://wa.me/';
  const target = text ? `${base}?text=${encodeURIComponent(text)}` : base;
  const isNative = typeof window !== 'undefined' && Boolean((window as any).Capacitor?.isNativePlatform?.());
  if (isNative) {
    window.location.href = target;
  } else {
    window.open(target, '_blank', 'noopener,noreferrer');
  }
}

export async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall back to execCommand below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function apiFetch<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const customBase = getServerUrl();
  const isNativeOrStatic =
    typeof window !== 'undefined' &&
    (window.location.hostname.endsWith('github.io') ||
      window.location.protocol === 'capacitor:' ||
      window.location.protocol === 'file:' ||
      Boolean((window as any).Capacitor?.isNativePlatform?.()));

  if (!customBase && (isNativeOrStatic || isStaticPreviewMode)) {
    isStaticPreviewMode = true;
    return (await handleDemoRequest(url, options)) as T;
  }

  const fullUrl = customBase && url.startsWith('/') ? `${customBase}${url}` : url;
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = isFormData
    ? {}
    : { 'Content-Type': 'application/json' };

  try {
    const res = await fetch(fullUrl, {
      ...options,
      headers: { ...headers, ...(options.headers as Record<string, string>) },
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      if (!customBase) {
        isStaticPreviewMode = true;
        return (await handleDemoRequest(url, options)) as T;
      }
      throw new Error('تعذر الاتصال برابط خادم المتجر، تأكد من صحة الرابط');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    isStaticPreviewMode = false;
    return data as T;
  } catch (err: any) {
    if (err instanceof TypeError) {
      if (!customBase) {
        isStaticPreviewMode = true;
        return (await handleDemoRequest(url, options)) as T;
      }
      throw new Error('تعذر الوصول لخادم المتجر، تأكد من اتصالك بالشبكة وتشغيل الخادم');
    }
    throw err;
  }
}

export function fmtSar(n?: number) {
  return `${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ر.س`;
}

export function fmtYer(n?: number) {
  return `${Math.round(Number(n || 0)).toLocaleString('en-US')} ر.ي`;
}

export const STATUS_META: Record<string, { label: string; color: string }> = {
  quoted: { label: 'تسعير فقط', color: 'bg-slate-100 text-slate-700' },
  confirmed: { label: 'مؤكد بالسلة', color: 'bg-blue-100 text-blue-700' },
  ordered: { label: 'تم الطلب', color: 'bg-indigo-100 text-indigo-700' },
  shipping: { label: 'في الشحن', color: 'bg-amber-100 text-amber-800' },
  arrived: { label: 'وصلت (للفرز)', color: 'bg-rose-100 text-rose-700' },
  sorted: { label: 'تم الفرز ✅', color: 'bg-emerald-100 text-emerald-700' },
  delivered: { label: 'تم التسليم', color: 'bg-teal-100 text-teal-800' },
  cancelled: { label: 'ملغي', color: 'bg-red-100 text-red-700' },
};

export const BATCH_STATUS_META: Record<string, { label: string; color: string }> = {
  collecting: { label: 'جاري التجميع', color: 'bg-blue-100 text-blue-700' },
  ordered: { label: 'تم رفع الطلب', color: 'bg-indigo-100 text-indigo-700' },
  shipping: { label: 'في الشحن', color: 'bg-amber-100 text-amber-800' },
  arrived: { label: 'وصلت وجاهزة للفرز', color: 'bg-rose-100 text-rose-700' },
  completed: { label: 'مكتملة ومسلّمة', color: 'bg-emerald-100 text-emerald-700' },
};
