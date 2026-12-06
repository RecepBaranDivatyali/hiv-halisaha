/**
 * H.İ.V. Halısaha - Tarih ve Saat Ayrıştırma Yardımcı Fonksiyonları
 */
import { getCurrentLanguage, t } from '@/i18n';

export const TURKISH_MONTHS: Record<string, number> = {
  ocak: 0,
  subat: 1,
  şubat: 1,
  mart: 2,
  nisan: 3,
  mayis: 4,
  mayıs: 4,
  haziran: 5,
  temmuz: 6,
  agustos: 7,
  ağustos: 7,
  eylul: 8,
  eylül: 8,
  ekim: 9,
  kasim: 10,
  kasım: 10,
  aralik: 11,
  aralık: 11,
};

export const ENGLISH_MONTHS: Record<string, number> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sept: 8,
  sep: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

export const ALL_MONTHS: Record<string, number> = {
  ...TURKISH_MONTHS,
  ...ENGLISH_MONTHS,
};

const SORTED_MONTH_KEYS = Object.keys(ALL_MONTHS).sort((a, b) => b.length - a.length);

const DAY_MONTH_REGEX = new RegExp(
  '(\\d{1,2})\\s+(' + SORTED_MONTH_KEYS.join('|') + ')(?:\\s+(\\d{4}))?(?=$|[\\s,;:-])',
  'i'
);

const MONTH_DAY_REGEX = new RegExp(
  '(?:^|[\\s,;:])(' + SORTED_MONTH_KEYS.join('|') + ')\\s+(\\d{1,2})(?:\\s*,?\\s*(\\d{4}))?(?=$|[\\s,;:-])',
  'i'
);

const TURKISH_MONTH_NAMES = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

const ENGLISH_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const TURKISH_DAY_NAMES = [
  'Pazar',
  'Pazartesi',
  'Salı',
  'Çarşamba',
  'Perşembe',
  'Cuma',
  'Cumartesi',
];

const ENGLISH_DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function formatConcreteDateLabel(date: Date = new Date()): string {
  const lang = getCurrentLanguage();
  const months = lang === 'tr' ? TURKISH_MONTH_NAMES : ENGLISH_MONTH_NAMES;
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatFullMatchDateTime(
  date: Date,
  endHour?: number,
  endMinute?: number
): string {
  const lang = getCurrentLanguage();
  const days = lang === 'tr' ? TURKISH_DAY_NAMES : ENGLISH_DAY_NAMES;
  const months = lang === 'tr' ? TURKISH_MONTH_NAMES : ENGLISH_MONTH_NAMES;
  const pad = (n: number) => String(n).padStart(2, '0');
  const startH = date.getHours();
  const startM = date.getMinutes();
  const resolvedEndH = endHour !== undefined ? endHour : (startH + 1) % 24;
  const resolvedEndM = endMinute !== undefined ? endMinute : startM;

  return `${days[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}, ${pad(startH)}:${pad(startM)} - ${pad(resolvedEndH)}:${pad(resolvedEndM)}`;
}

function isFlexibleTimeString(dateTime: string): boolean {
  if (/(\d{1,2}):(\d{2})/.test(dateTime)) return false;
  const lower = dateTime.toLocaleLowerCase('tr-TR').replace(/\u0307/g, '').trim();
  return (
    lower.includes('esnek saat') ||
    lower.includes('saat esnek') ||
    /\bflexible(\s+time)?\b/.test(lower) ||
    /\besnek\b/.test(lower)
  );
}

/**
 * Verilen serbest metinli halısaha tarih/saat bilgisini timestamp değerine dönüştürür.
 * Türkçe ve İngilizce tarih/saat ifadelerini destekler:
 * - "Salı, 15 Eylül 2026, 22:00 - 23:00" / "Tuesday, 15 September 2026, 22:00 - 23:00"
 * - "15 Eylül 2026, 21:00" / "September 15, 2026, 21:00"
 * - "15 Eylül 2026 - Esnek Saat" / "15 September 2026 - Flexible Time" (saati 23:59 kabul edilir)
 * - "15.11.2026, 21:00"
 * - "Bugün, 22:00" / "Today, 22:00"
 * - "Yarın, 19:00" / "Tomorrow, 19:00"
 * - "Hafta Sonu, 20:00" / "This Weekend, 20:00"
 * - "21:00"
 */
export function parseTargetTimestamp(dateTime?: string, targetHours: number = 2): number {
  const defaultFuture = Date.now() + (targetHours * 3600 + 30 * 60) * 1000;
  if (!dateTime || typeof dateTime !== 'string') return defaultFuture;

  const now = new Date();
  const trimmed = dateTime.trim();
  const lower = trimmed.toLocaleLowerCase('tr-TR').replace(/\u0307/g, '');

  // Saat bilgisini çek (HH:mm) ve doğrula; esnek saatlerde gün sonu (23:59) kullan
  const timeMatch = trimmed.match(/(\d{1,2}):(\d{2})/);
  const isFlexible = isFlexibleTimeString(trimmed);
  const rawHour = timeMatch ? parseInt(timeMatch[1], 10) : (isFlexible ? 23 : 21);
  const rawMinute = timeMatch ? parseInt(timeMatch[2], 10) : (isFlexible ? 59 : 0);
  const isValidTime = rawHour >= 0 && rawHour <= 23 && rawMinute >= 0 && rawMinute <= 59;
  const hour = isValidTime ? rawHour : (isFlexible ? 23 : 21);
  const minute = isValidTime ? rawMinute : (isFlexible ? 59 : 0);

  // 1. Standart Türk noktalı/tireli/eğik çizgili tarih formatı (GG.AA.YYYY, GG/AA/YYYY veya GG-AA-YYYY)
  // ABD MM/DD/YYYY yorumlamasını önlemek için new Date(dateTime) kontrolünden ÖNCE çalışır.
  if (!/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const dotDateMatch = trimmed.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
    if (dotDateMatch) {
      if (!isValidTime) return defaultFuture;
      const day = parseInt(dotDateMatch[1], 10);
      const month = parseInt(dotDateMatch[2], 10) - 1; // 0-indexed ay
      const year = parseInt(dotDateMatch[3], 10);
      const d = new Date(year, month, day, hour, minute, 0, 0);
      if (
        !isNaN(d.getTime()) &&
        d.getFullYear() === year &&
        d.getMonth() === month &&
        d.getDate() === day
      ) {
        return d.getTime();
      }
      return defaultFuture;
    }
  }

  // 2. Katı ISO 8601 formatı kontrolü (YYYY-MM-DDTHH:mm veya YYYY-MM-DD)
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      const year = parseInt(isoMatch[1], 10);
      const month = parseInt(isoMatch[2], 10) - 1;
      const day = parseInt(isoMatch[3], 10);
      const checkDate = new Date(year, month, day);
      if (
        checkDate.getFullYear() === year &&
        checkDate.getMonth() === month &&
        checkDate.getDate() === day &&
        isValidTime
      ) {
        if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})/.test(trimmed)) {
          const directDate = new Date(trimmed);
          if (!isNaN(directDate.getTime()) && directDate.getFullYear() > 2020) {
            return directDate.getTime();
          }
        } else if (/^\d{4}-\d{2}-\d{2}(?:$|[\s,;:-])/.test(trimmed)) {
          const d = new Date(year, month, day, hour, minute, 0, 0);
          if (!isNaN(d.getTime()) && d.getFullYear() > 2020) {
            return d.getTime();
          }
        }
      }
    }
    return defaultFuture;
  }

  if (
    lower.includes('bugün') ||
    lower.includes('bugun') ||
    lower.includes('bu akşam') ||
    lower.includes('bu aksam') ||
    lower.includes('bu gece') ||
    /\btoday\b/.test(lower) ||
    /\btonight\b/.test(lower) ||
    /\bthis evening\b/.test(lower)
  ) {
    const d = new Date();
    if (hour >= 0 && hour < 4 && now.getHours() >= 12) {
      d.setDate(d.getDate() + 1);
    }
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  }

  if (lower.includes('yarın') || lower.includes('yarin') || /\btomorrow\b/.test(lower)) {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  }

  // 3. "15 Eylül 2026" / "15 September 2026" veya "September 15, 2026" deseni
  const dayMonthMatch = lower.match(DAY_MONTH_REGEX);
  if (dayMonthMatch) {
    if (!isValidTime) return defaultFuture;
    const day = parseInt(dayMonthMatch[1], 10);
    const monthName = dayMonthMatch[2].toLocaleLowerCase('tr-TR').replace(/\u0307/g, '');
    const year = dayMonthMatch[3] ? parseInt(dayMonthMatch[3], 10) : now.getFullYear();

    if (ALL_MONTHS[monthName] !== undefined) {
      const month = ALL_MONTHS[monthName];
      const d = new Date(year, month, day, hour, minute, 0, 0);
      if (
        !isNaN(d.getTime()) &&
        d.getFullYear() === year &&
        d.getMonth() === month &&
        d.getDate() === day
      ) {
        // Aralık -> Ocak yıl geçişi: Yıl belirtilmemişse ve tarih >180 gün gerideyse gelecek yıla sar
        if (!dayMonthMatch[3] && now.getTime() - d.getTime() > 180 * 24 * 60 * 60 * 1000) {
          d.setFullYear(year + 1);
        }
        return d.getTime();
      }
      return defaultFuture;
    }
  }

  const monthDayMatch = lower.match(MONTH_DAY_REGEX);
  if (monthDayMatch) {
    if (!isValidTime) return defaultFuture;
    const monthName = monthDayMatch[1].toLocaleLowerCase('tr-TR').replace(/\u0307/g, '');
    const day = parseInt(monthDayMatch[2], 10);
    const year = monthDayMatch[3] ? parseInt(monthDayMatch[3], 10) : now.getFullYear();

    if (ALL_MONTHS[monthName] !== undefined) {
      const month = ALL_MONTHS[monthName];
      const d = new Date(year, month, day, hour, minute, 0, 0);
      if (
        !isNaN(d.getTime()) &&
        d.getFullYear() === year &&
        d.getMonth() === month &&
        d.getDate() === day
      ) {
        if (!monthDayMatch[3] && now.getTime() - d.getTime() > 180 * 24 * 60 * 60 * 1000) {
          d.setFullYear(year + 1);
        }
        return d.getTime();
      }
      return defaultFuture;
    }
  }

  // 3.5. Göreli gün ifadeleri ("Bu Cumartesi 20:00", "This Saturday 20:00", "Hafta Sonu", "Weekend", "Next Week" vb.)
  const TURKISH_WEEKDAYS: Record<string, number> = {
    pazartesi: 1,
    pazar: 0,
    salı: 2,
    sali: 2,
    çarşamba: 3,
    carsamba: 3,
    perşembe: 4,
    persembe: 4,
    cumartesi: 6,
    cuma: 5,
  };

  for (const [dayName, targetDow] of Object.entries(TURKISH_WEEKDAYS)) {
    if (lower.includes(dayName)) {
      const d = new Date();
      const currentDow = d.getDay();
      let diff = (targetDow - currentDow + 7) % 7;
      if (diff === 0) {
        const candidate = new Date();
        candidate.setHours(hour, minute, 0, 0);
        if (candidate.getTime() <= Date.now()) {
          diff = 7;
        }
      }
      d.setDate(d.getDate() + diff);
      d.setHours(hour, minute, 0, 0);
      return d.getTime();
    }
  }

  const ENGLISH_WEEKDAYS: Array<[RegExp, number]> = [
    [/\b(sunday|sun)\b/, 0],
    [/\b(monday|mon)\b/, 1],
    [/\b(tuesday|tue)\b/, 2],
    [/\b(wednesday|wed)\b/, 3],
    [/\b(thursday|thu)\b/, 4],
    [/\b(friday|fri)\b/, 5],
    [/\b(saturday|sat)\b/, 6],
  ];

  for (const [dayRegex, targetDow] of ENGLISH_WEEKDAYS) {
    if (dayRegex.test(lower)) {
      const d = new Date();
      const currentDow = d.getDay();
      let diff = (targetDow - currentDow + 7) % 7;
      if (diff === 0) {
        const candidate = new Date();
        candidate.setHours(hour, minute, 0, 0);
        if (candidate.getTime() <= Date.now()) {
          diff = 7;
        }
      }
      d.setDate(d.getDate() + diff);
      d.setHours(hour, minute, 0, 0);
      return d.getTime();
    }
  }

  if (
    lower.includes('hafta sonu') ||
    lower.includes('haftasonu') ||
    /\b(this\s+)?weekend\b/.test(lower)
  ) {
    const d = new Date();
    const currentDow = d.getDay();
    let diff = 0;
    if (currentDow === 6) {
      const candidate = new Date();
      candidate.setHours(hour, minute, 0, 0);
      diff = candidate.getTime() > Date.now() ? 0 : 1;
    } else if (currentDow === 0) {
      const candidate = new Date();
      candidate.setHours(hour, minute, 0, 0);
      diff = candidate.getTime() > Date.now() ? 0 : 6;
    } else {
      diff = (6 - currentDow + 7) % 7;
    }
    d.setDate(d.getDate() + diff);
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  }

  if (
    lower.includes('gelecek hafta') ||
    lower.includes('hafta içi') ||
    lower.includes('hafta ici') ||
    /\bnext week\b/.test(lower) ||
    /\bweekdays?\b/.test(lower)
  ) {
    const d = new Date();
    const daysUntilMonday = (8 - d.getDay()) % 7 || 7;
    d.setDate(d.getDate() + daysUntilMonday);
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  }

  // 4. Sadece saat girilmişse
  if (timeMatch && isValidTime) {
    const d = new Date();
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  }

  return defaultFuture;
}

/**
 * Verilen maç tarih/saat metninden maçın bitiş timestamp'ini hesaplar.
 * Örnek: "30 Eylül 2026, 21:00 - 22:00" -> 22:00 timestamp'i
 */
export function getMatchEndTimestamp(dateTime?: string): number {
  const startTs = parseTargetTimestamp(dateTime);
  if (!dateTime || typeof dateTime !== 'string') {
    return startTs + 60 * 60 * 1000;
  }

  // İki saat aralığı varsa ("21:00 - 22:00" gibi), ikinci saat maçın bitiş dakikasıdır
  const times = dateTime.match(/(\d{1,2}):(\d{2})/g);
  if (times && times.length >= 2) {
    const parts = times[1].split(':');
    const endH = parseInt(parts[0], 10);
    const endM = parseInt(parts[1], 10);
    if (endH >= 0 && endH <= 23 && endM >= 0 && endM <= 59) {
      const d = new Date(startTs);
      // Gece yarısı geçişi (örn: 23:00 - 00:00 veya 23:30 - 23:00)
      if (endH < d.getHours() || (endH === d.getHours() && endM <= d.getMinutes())) {
        d.setDate(d.getDate() + 1);
      }
      d.setHours(endH, endM, 0, 0);
      return d.getTime();
    }
  }

  // Esnek saatli ve tarih içeren ifadelerde gün bitimine (23:59:59.999) kadar aktif say
  if (isFlexibleTimeString(dateTime)) {
    const d = new Date(startTs);
    if (d.getHours() === 23 && d.getMinutes() === 59 && d.getSeconds() === 0 && d.getMilliseconds() === 0) {
      d.setSeconds(59, 999);
      return d.getTime();
    }
  }

  // Aralık belirtilmemişse standart 60 dakika sonra biter
  return startTs + 60 * 60 * 1000;
}

/**
 * Maçın bitiş dakikasının gelip gelmediğini kontrol eder.
 * Bitiş saati ve dakikası geldiğinde veya geçtiğinde true döner.
 */
export function isMatchEnded(dateTime?: string): boolean {
  if (!dateTime) return false;
  return Date.now() >= getMatchEndTimestamp(dateTime);
}

/**
 * Maçın sona erip ermediğini belirler.
 * Maçın bitiş dakikası geldiğinde maç geçmiş kabul edilir.
 */
export function isMatchPast(dateTime?: string): boolean {
  if (!dateTime) return false;
  return isMatchEnded(dateTime);
}

/**
 * Maçın şu anda canlı olarak oynanıp oynanmadığını kontrol eder (başlangıç ile bitiş arası).
 */
export function isMatchLive(dateTime?: string): boolean {
  if (!dateTime) return false;
  const startTs = parseTargetTimestamp(dateTime);
  const endTs = getMatchEndTimestamp(dateTime);
  const now = Date.now();
  return now >= startTs && now < endTs;
}

/**
 * Maça kalan süreyi aktif dilde biçimlendirir.
 */
export function formatMatchCountdown(
  dateTime?: string,
  targetHours: number = 2
): { text: string; isLive: boolean; isEnded: boolean; remainingMs: number } {
  const startTs = parseTargetTimestamp(dateTime, targetHours);
  const endTs = getMatchEndTimestamp(dateTime);
  const now = Date.now();

  if (now >= endTs) {
    return { text: t('date.ended'), isLive: false, isEnded: true, remainingMs: 0 };
  }
  if (now >= startTs) {
    return { text: t('date.live'), isLive: true, isEnded: false, remainingMs: endTs - now };
  }

  const remainingMs = startTs - now;
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return {
      text: t('date.countdownDayHour', { days, hours }),
      isLive: false,
      isEnded: false,
      remainingMs,
    };
  }
  if (hours > 0) {
    return {
      text: t('date.countdownHourMin', { hours, minutes }),
      isLive: false,
      isEnded: false,
      remainingMs,
    };
  }
  return {
    text: t('date.countdownMinSec', { minutes, seconds }),
    isLive: false,
    isEnded: false,
    remainingMs,
  };
}
