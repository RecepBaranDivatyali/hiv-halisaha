// Google Analytics (Firebase Analytics) — web sürümü.
// Expo web dışa aktarımı (site kökü /) bu dosyayı kullanır.
// iOS/Android derlemeleri bunun yerine analytics.native.ts dosyasını kullanır.
//
// Web'de sayfa görüntülemeleri (page_view) Google Analytics tarafından otomatik
// toplanır ("Enhanced measurement" > "Page changes based on browser history events"),
// bu yüzden logScreenView burada bilerek bir şey göndermez.
import type { Analytics } from 'firebase/analytics';
import app from './firebaseConfig';

export type AnalyticsParams = Record<string, string | number | boolean | undefined>;

let analyticsPromise: Promise<Analytics | null> | null = null;

function getInstance(): Promise<Analytics | null> {
  // Statik dışa aktarma sırasında (Node ortamı) tarayıcı yok: hiçbir şey yapma.
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (!analyticsPromise) {
    analyticsPromise = import('firebase/analytics')
      .then(async ({ getAnalytics, isSupported }) => ((await isSupported()) ? getAnalytics(app) : null))
      .catch((err) => {
        console.warn('Analytics başlatılamadı:', err);
        return null;
      });
  }
  return analyticsPromise;
}

function cleanParams(params?: AnalyticsParams) {
  if (!params) return undefined;
  const out: Record<string, string | number | boolean> = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') out[key] = value;
  });
  return out;
}

/** Uygulama açılışında bir kez çağrılır; otomatik sayfa görüntüleme takibini başlatır. */
export function initAnalytics(): void {
  void getInstance();
}

/** Bir olay gönderir. Hata durumunda uygulamayı asla bozmaz. */
export function logEvent(name: string, params?: AnalyticsParams): void {
  getInstance()
    .then(async (instance) => {
      if (!instance) return;
      const { logEvent: firebaseLogEvent } = await import('firebase/analytics');
      firebaseLogEvent(instance, name, cleanParams(params));
    })
    .catch(() => {});
}

/** Web'de ekran takibi otomatik (page_view); bu fonksiyon yalnızca mobilde iş yapar. */
export function logScreenView(_screenName: string): void {}

/** Giriş yapan kullanıcının Firebase uid'sini bağlar (e-posta veya isim değil). */
export function setAnalyticsUserId(uid: string | null): void {
  getInstance()
    .then(async (instance) => {
      if (!instance) return;
      const { setUserId } = await import('firebase/analytics');
      setUserId(instance, uid);
    })
    .catch(() => {});
}
