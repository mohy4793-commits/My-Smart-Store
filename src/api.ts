import { handleDemoRequest } from './demoStore';

export let isStaticPreviewMode = false;

export async function apiFetch<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const isNativeOrStatic =
    typeof window !== 'undefined' &&
    (window.location.hostname.endsWith('github.io') ||
      window.location.protocol === 'capacitor:' ||
      window.location.protocol === 'file:' ||
      Boolean((window as any).Capacitor?.isNativePlatform?.()));
  if (isNativeOrStatic || isStaticPreviewMode) {
    isStaticPreviewMode = true;
    return (await handleDemoRequest(url, options)) as T;
  }

  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = isFormData
    ? {}
    : { 'Content-Type': 'application/json' };

  try {
    const res = await fetch(url, {
      ...options,
      headers: { ...headers, ...(options.headers as Record<string, string>) },
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      isStaticPreviewMode = true;
      return (await handleDemoRequest(url, options)) as T;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data as T;
  } catch (err: any) {
    if (err instanceof TypeError) {
      isStaticPreviewMode = true;
      return (await handleDemoRequest(url, options)) as T;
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
