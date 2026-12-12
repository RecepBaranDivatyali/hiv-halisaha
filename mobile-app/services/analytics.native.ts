// Google Analytics (Firebase Analytics) — iOS/Android sürümü.
// Firebase'in web SDK'sı React Native içinde çalışmadığı için burada
// @react-native-firebase/analytics kullanılır. Bu paket yerel (native) kod içerir:
// Expo Go'da çalışmaz, yeni bir derleme (expo prebuild + gradle/Xcode veya EAS) gerekir.
// Firebase ayarları google-services.json (Android) ve GoogleService-Info.plist (iOS)
// dosyalarından okunur.
import {
  getAnalytics,
  logEvent as firebaseLogEvent,
  setUserId,
} from '@react-native-firebase/analytics';

export type AnalyticsParams = Record<string, string | number | boolean | undefined>;

function cleanParams(params?: AnalyticsParams) {
  if (!params) return undefined;
  const out: Record<string, string | number | boolean> = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') out[key] = value;
  });
  return out;
}

function safely(run: () => Promise<unknown> | void) {
  try {
    const result = run();
    if (result && typeof (result as Promise<unknown>).catch === 'function') {
      (result as Promise<unknown>).catch((err) => console.warn('Analytics hatası:', err));
    }
  } catch (err) {
    console.warn('Analytics hatası:', err);
  }
}

/** Yerel Firebase uygulama açılışında kendiliğinden başlar; ek bir şey gerekmez. */
export function initAnalytics(): void {}

export function logEvent(name: string, params?: AnalyticsParams): void {
  safely(() => firebaseLogEvent(getAnalytics(), name as any, cleanParams(params) as any));
}

export function logScreenView(screenName: string): void {
  safely(() =>
    firebaseLogEvent(getAnalytics(), 'screen_view', {
      screen_name: screenName,
      screen_class: screenName,
    })
  );
}

export function setAnalyticsUserId(uid: string | null): void {
  safely(() => setUserId(getAnalytics(), uid));
}
