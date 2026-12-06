import { NativeModules, Platform } from 'react-native';
import { coreEn, coreTr } from './locales/core';
import { tabsEn, tabsTr } from './locales/tabs';
import { accountEn, accountTr } from './locales/account';
import { clubModalsEn, clubModalsTr } from './locales/clubModals';
import { matchRoomEn, matchRoomTr } from './locales/matchRoom';

export type SupportedLanguage = 'en' | 'tr';

export const LANG_STORAGE_KEY = '@hiv_app_lang';

export const en = {
  ...coreEn,
  ...tabsEn,
  ...accountEn,
  ...clubModalsEn,
  ...matchRoomEn,
} as const;

export type TranslationKey = keyof typeof en;

export const tr: Record<TranslationKey, string> = {
  ...coreTr,
  ...tabsTr,
  ...accountTr,
  ...clubModalsTr,
  ...matchRoomTr,
};

let currentLanguage: SupportedLanguage = 'en';
const languageListeners = new Set<(lang: SupportedLanguage) => void>();

function interpolate(
  template: string,
  params?: Record<string, string | number | undefined | null>
): string {
  if (!params) return template;
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => {
    const val = params[key];
    return val === undefined || val === null ? '' : String(val);
  });
}

function normalizeText(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR').replace(/\u0307/g, '');
}

export function detectDeviceLanguage(): SupportedLanguage {
  // SSR / Node render guard: keep deterministic default language
  if (Platform.OS === 'web' && typeof window === 'undefined') {
    return 'en';
  }

  let locale: string | undefined;
  try {
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined') {
        locale = navigator.languages?.[0] || navigator.language;
      }
    } else if (Platform.OS === 'ios') {
      locale =
        NativeModules.SettingsManager?.settings?.AppleLocale ||
        NativeModules.SettingsManager?.settings?.AppleLanguages?.[0];
    } else if (Platform.OS === 'android') {
      locale = NativeModules.I18nManager?.localeIdentifier;
    }

    if (!locale && typeof window !== 'undefined' && typeof navigator !== 'undefined') {
      locale = navigator.languages?.[0] || navigator.language;
    }

    if (!locale && typeof Intl !== 'undefined') {
      locale = Intl.DateTimeFormat().resolvedOptions().locale;
    }
  } catch {
    locale = undefined;
  }

  const normalized = (locale || '').trim().toLowerCase();
  return normalized.startsWith('tr') ? 'tr' : 'en';
}

export function getCurrentLanguage(): SupportedLanguage {
  return currentLanguage;
}

export function subscribeLanguageChange(
  listener: (lang: SupportedLanguage) => void
): () => void {
  languageListeners.add(listener);
  return () => {
    languageListeners.delete(listener);
  };
}

export function setCurrentLanguage(lang: SupportedLanguage): void {
  const nextLang: SupportedLanguage = lang === 'tr' ? 'tr' : 'en';
  currentLanguage = nextLang;

  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined') {
    try {
      document.documentElement.lang = nextLang;
      document.title = t('app.name');
    } catch {
      // Ignore DOM update errors in restricted environments
    }
  }

  languageListeners.forEach((listener) => {
    try {
      listener(nextLang);
    } catch (err) {
      console.warn('Language listener error:', err);
    }
  });
}

export function t(
  key: TranslationKey,
  params?: Record<string, string | number | undefined | null>
): string {
  const dict = currentLanguage === 'tr' ? tr : en;
  const raw = dict[key] ?? en[key] ?? String(key);
  return interpolate(raw, params);
}

export function translateDynamic(
  key?: string | null,
  params?: Record<string, string | number | undefined | null>,
  fallback?: string
): string {
  if (key && Object.prototype.hasOwnProperty.call(en, key)) {
    return t(key as TranslationKey, params);
  }
  if (fallback !== undefined) {
    return interpolate(fallback, params);
  }
  return key || '';
}

export function getLocaleTag(): 'tr-TR' | 'en-US' {
  return currentLanguage === 'tr' ? 'tr-TR' : 'en-US';
}

export function formatLocaleNumber(n: number): string {
  try {
    return n.toLocaleString(getLocaleTag());
  } catch {
    return String(n);
  }
}

export function toLocaleUpper(str: string): string {
  try {
    return str.toLocaleUpperCase(getLocaleTag());
  } catch {
    return str.toUpperCase();
  }
}

const SINGLE_POSITION_MAP: Record<string, TranslationKey> = {
  kaleci: 'position.gk',
  kl: 'position.gk',
  gk: 'position.gk',
  goalkeeper: 'position.gk',
  defans: 'position.df',
  df: 'position.df',
  defense: 'position.df',
  defence: 'position.df',
  defender: 'position.df',
  'orta saha': 'position.mf',
  ortasaha: 'position.mf',
  os: 'position.mf',
  midfield: 'position.mf',
  midfielder: 'position.mf',
  forvet: 'position.fw',
  fv: 'position.fw',
  forward: 'position.fw',
  striker: 'position.fw',
  'fark etmez': 'position.any',
  any: 'position.any',
  'sol bek': 'position.lb',
  'left back': 'position.lb',
  lb: 'position.lb',
  'sağ bek': 'position.rb',
  'sag bek': 'position.rb',
  'right back': 'position.rb',
  rb: 'position.rb',
  stoper: 'position.cb',
  'center back': 'position.cb',
  'centre back': 'position.cb',
  cb: 'position.cb',
  'sol os': 'position.lm',
  'left midfielder': 'position.lm',
  lm: 'position.lm',
  'merkez os': 'position.cm',
  'os (merkez)': 'position.cm',
  'center midfielder': 'position.cm',
  'central midfielder': 'position.cm',
  cm: 'position.cm',
  'sağ os': 'position.rm',
  'sag os': 'position.rm',
  'right midfielder': 'position.rm',
  rm: 'position.rm',
  'sol kanat': 'position.lw',
  'left wing': 'position.lw',
  lw: 'position.lw',
  'sağ kanat': 'position.rw',
  'sag kanat': 'position.rw',
  'right wing': 'position.rw',
  rw: 'position.rw',
  santrafor: 'position.st',
  st: 'position.st',
  yedek: 'position.sub',
  substitute: 'position.sub',
  sub: 'position.sub',
};

export function translatePosition(pos?: string | null): string {
  if (!pos) return '';
  const trimmed = pos.trim();
  if (!trimmed) return '';

  const normalized = normalizeText(trimmed);
  const directKey = SINGLE_POSITION_MAP[normalized];
  if (directKey) {
    return t(directKey);
  }

  if (trimmed.includes(',')) {
    return trimmed
      .split(',')
      .map((part) => {
        const pNorm = normalizeText(part);
        const key = SINGLE_POSITION_MAP[pNorm];
        return key ? t(key) : part.trim();
      })
      .filter(Boolean)
      .join(', ');
  }

  return trimmed;
}

const LEVEL_MAP: Record<string, TranslationKey> = {
  eğlence: 'level.fun',
  eglence: 'level.fun',
  fun: 'level.fun',
  orta: 'level.intermediate',
  intermediate: 'level.intermediate',
  rekabetçi: 'level.competitive',
  rekabetci: 'level.competitive',
  competitive: 'level.competitive',
  profesyonel: 'level.pro',
  pro: 'level.pro',
  'fark etmez': 'level.any',
  any: 'level.any',
};

export function translateLevel(level?: string | null): string {
  if (!level) return '';
  const trimmed = level.trim();
  if (!trimmed) return '';
  const key = LEVEL_MAP[normalizeText(trimmed)];
  if (key) return t(key);

  if (trimmed.includes(',')) {
    return trimmed
      .split(',')
      .map((part) => {
        const partKey = LEVEL_MAP[normalizeText(part)];
        return partKey ? t(partKey) : part.trim();
      })
      .filter(Boolean)
      .join(', ');
  }

  return trimmed;
}

const SURFACE_MAP: Record<string, TranslationKey> = {
  'suni çim': 'surface.artificialTurf',
  'suni cim': 'surface.artificialTurf',
  'artificial turf': 'surface.artificialTurf',
  'hibrit çim': 'surface.hybridGrass',
  'hibrit cim': 'surface.hybridGrass',
  'hybrid grass': 'surface.hybridGrass',
  'kapalı saha': 'surface.indoorPitch',
  'kapali saha': 'surface.indoorPitch',
  'indoor pitch': 'surface.indoorPitch',
  indoor: 'surface.indoorPitch',
  'açık saha': 'surface.outdoorPitch',
  'acik saha': 'surface.outdoorPitch',
  'outdoor pitch': 'surface.outdoorPitch',
  outdoor: 'surface.outdoorPitch',
};

export function translateSurface(surface?: string | null): string {
  if (!surface) return '';
  const trimmed = surface.trim();
  if (!trimmed) return '';
  const key = SURFACE_MAP[normalizeText(trimmed)];
  return key ? t(key) : trimmed;
}

const MATCH_STATUS_MAP: Record<string, TranslationKey> = {
  active: 'matchStatus.active',
  aktif: 'matchStatus.active',
  open: 'matchStatus.open',
  açık: 'matchStatus.open',
  acik: 'matchStatus.open',
  completed: 'matchStatus.completed',
  tamamlandı: 'matchStatus.completed',
  tamamlandi: 'matchStatus.completed',
  cancelled: 'matchStatus.cancelled',
  canceled: 'matchStatus.cancelled',
  iptal: 'matchStatus.cancelled',
  'iptal edildi': 'matchStatus.cancelled',
  full: 'matchStatus.full',
  dolu: 'matchStatus.full',
};

export function translateMatchStatus(status?: string | null): string {
  if (!status) return '';
  const trimmed = status.trim();
  if (!trimmed) return '';
  const key = MATCH_STATUS_MAP[normalizeText(trimmed)];
  return key ? t(key) : trimmed;
}

const JOIN_POLICY_MAP: Record<string, TranslationKey> = {
  open: 'joinPolicy.open',
  'herkese açık': 'joinPolicy.open',
  'herkese acik': 'joinPolicy.open',
  'open to all': 'joinPolicy.open',
  request: 'joinPolicy.request',
  'onay gerekli': 'joinPolicy.request',
  'approval required': 'joinPolicy.request',
  invite: 'joinPolicy.invite',
  'sadece davet': 'joinPolicy.invite',
  'invite only': 'joinPolicy.invite',
  closed: 'joinPolicy.closed',
  kapalı: 'joinPolicy.closed',
  kapali: 'joinPolicy.closed',
};

export function translateJoinPolicy(policy?: string | null): string {
  if (!policy) return '';
  const trimmed = policy.trim();
  if (!trimmed) return '';
  const key = JOIN_POLICY_MAP[normalizeText(trimmed)];
  return key ? t(key) : trimmed;
}

const DATE_TOKENS_TR_TO_EN: Array<[RegExp, string]> = [
  [/bugün|bugun/gi, 'Today'],
  [/yarın|yarin/gi, 'Tomorrow'],
  [/bu akşam|bu aksam/gi, 'This Evening'],
  [/bu gece/gi, 'Tonight'],
  [/hafta sonu|haftasonu/gi, 'Weekend'],
  [/gelecek hafta/gi, 'Next Week'],
  [/hafta içi|hafta ici/gi, 'Weekdays'],
  [/(^|[\s,;:])bu(?=\s+(?:pazartesi|salı|sali|çarşamba|carsamba|perşembe|persembe|cuma|cumartesi|pazar)(?=$|[\s,;:\-/]))/gi, '$1This'],
  [/pazartesi/gi, 'Monday'],
  [/salı|sali/gi, 'Tuesday'],
  [/çarşamba|carsamba/gi, 'Wednesday'],
  [/perşembe|persembe/gi, 'Thursday'],
  [/cumartesi/gi, 'Saturday'],
  [/cuma/gi, 'Friday'],
  [/pazar/gi, 'Sunday'],
  [/ocak/gi, 'January'],
  [/şubat|subat/gi, 'February'],
  [/mart/gi, 'March'],
  [/nisan/gi, 'April'],
  [/mayıs|mayis/gi, 'May'],
  [/haziran/gi, 'June'],
  [/temmuz/gi, 'July'],
  [/ağustos|agustos/gi, 'August'],
  [/eylül|eylul/gi, 'September'],
  [/ekim/gi, 'October'],
  [/kasım|kasim/gi, 'November'],
  [/aralık|aralik/gi, 'December'],
];

const DATE_TOKENS_EN_TO_TR: Array<[RegExp, string]> = [
  [/\btoday\b/gi, 'Bugün'],
  [/\btomorrow\b/gi, 'Yarın'],
  [/\bthis evening\b/gi, 'Bu Akşam'],
  [/\btonight\b/gi, 'Bu Gece'],
  [/\bthis weekend\b/gi, 'Hafta Sonu'],
  [/\bweekend\b/gi, 'Hafta Sonu'],
  [/\bnext week\b/gi, 'Gelecek Hafta'],
  [/\bweekdays?\b/gi, 'Hafta İçi'],
  [/\bthis(?=\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)\b)/gi, 'Bu'],
  [/\bmonday\b|\bmon\b/gi, 'Pazartesi'],
  [/\btuesday\b|\btue\b/gi, 'Salı'],
  [/\bwednesday\b|\bwed\b/gi, 'Çarşamba'],
  [/\bthursday\b|\bthu\b/gi, 'Perşembe'],
  [/\bfriday\b|\bfri\b/gi, 'Cuma'],
  [/\bsaturday\b|\bsat\b/gi, 'Cumartesi'],
  [/\bsunday\b|\bsun\b/gi, 'Pazar'],
  [/\bjanuary\b|\bjan\b/gi, 'Ocak'],
  [/\bfebruary\b|\bfeb\b/gi, 'Şubat'],
  [/\bmarch\b|\bmar\b/gi, 'Mart'],
  [/\bapril\b|\bapr\b/gi, 'Nisan'],
  [/\bmay\b/gi, 'Mayıs'],
  [/\bjune\b|\bjun\b/gi, 'Haziran'],
  [/\bjuly\b|\bjul\b/gi, 'Temmuz'],
  [/\baugust\b|\baug\b/gi, 'Ağustos'],
  [/\bseptember\b|\bsept?\b/gi, 'Eylül'],
  [/\boctober\b|\boct\b/gi, 'Ekim'],
  [/\bnovember\b|\bnov\b/gi, 'Kasım'],
  [/\bdecember\b|\bdec\b/gi, 'Aralık'],
];

function replaceTokenSafe(input: string, regex: RegExp, replacement: string): string {
  return input.replace(regex, (match, ...args) => {
    // Handle patterns with a leading capture group (like "bu ")
    if (replacement.includes('$1') && typeof args[0] === 'string') {
      return replacement.replace('$1', args[0]);
    }
    return replacement;
  });
}

export function formatMatchDateDisplay(dateTimeStr?: string | null): string {
  if (!dateTimeStr) return '';
  let result = dateTimeStr.trim();
  if (!result) return '';

  if (currentLanguage === 'en') {
    for (const [pattern, replacement] of DATE_TOKENS_TR_TO_EN) {
      // Only replace whole words (Unicode-aware boundary check via manual check or split)
      if (pattern.source.includes('(^|')) {
        result = replaceTokenSafe(result, pattern, replacement);
      } else {
        const boundaryRegex = new RegExp(
          `(^|[\\s,;:\\-/(])(${pattern.source})(?=$|[\\s,;:\\-/.)])`,
          'gi'
        );
        result = result.replace(boundaryRegex, (_m, prefix: string) => `${prefix}${replacement}`);
      }
    }
    return result;
  }

  for (const [pattern, replacement] of DATE_TOKENS_EN_TO_TR) {
    result = replaceTokenSafe(result, pattern, replacement);
  }
  return result;
}
