// iOS/Android için Analytics yer tutucusu.
// Firebase'in web SDK'sı (firebase/analytics) React Native içinde çalışmaz.
// Mobil uygulamadan veri göndermek için @react-native-firebase/analytics gerekir;
// bu, ayrı bir değişiklik olarak (ikinci yama) ve yeni bir mağaza sürümüyle eklenir.
// O zamana kadar bu dosya hiçbir şey göndermez ve uygulamayı etkilemez.
export type AnalyticsParams = Record<string, string | number | boolean | undefined>;

export function initAnalytics(): void {}
export function logEvent(_name: string, _params?: AnalyticsParams): void {}
export function logScreenView(_screenName: string): void {}
export function setAnalyticsUserId(_uid: string | null): void {}
