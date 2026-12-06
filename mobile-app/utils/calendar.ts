import { Linking, Platform } from 'react-native';

export interface CalendarEventParams {
  title: string;
  location: string;
  description: string;
  startTimestamp: number;
  durationMinutes?: number;
}

function formatIcsUtcDate(timestamp: number): string {
  const safeTs = Number.isFinite(timestamp) ? timestamp : Date.now();
  const d = new Date(safeTs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}` +
    `${pad(d.getUTCMonth() + 1)}` +
    `${pad(d.getUTCDate())}T` +
    `${pad(d.getUTCHours())}` +
    `${pad(d.getUTCMinutes())}` +
    `${pad(d.getUTCSeconds())}Z`
  );
}

function escapeIcsText(value: string): string {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildIcsContent({
  title,
  location,
  description,
  startTimestamp,
  durationMinutes = 60,
}: CalendarEventParams): string {
  const safeStart = Number.isFinite(startTimestamp) ? startTimestamp : Date.now();
  const safeDuration = Number.isFinite(durationMinutes) && durationMinutes > 0 ? durationMinutes : 60;
  const endTimestamp = safeStart + safeDuration * 60 * 1000;

  const dtStamp = formatIcsUtcDate(Date.now());
  const dtStart = formatIcsUtcDate(safeStart);
  const dtEnd = formatIcsUtcDate(endTimestamp);
  const uid = `hiv-match-${safeStart}-${Math.random().toString(36).slice(2, 10)}@hiv-halisaha`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//H.I.V.//Halisaha Ihtiyacim Var//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(title)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.join('\r\n');
}

export function buildGoogleCalendarUrl({
  title,
  location,
  description,
  startTimestamp,
  durationMinutes = 60,
}: CalendarEventParams): string {
  const safeStart = Number.isFinite(startTimestamp) ? startTimestamp : Date.now();
  const safeDuration = Number.isFinite(durationMinutes) && durationMinutes > 0 ? durationMinutes : 60;
  const endTimestamp = safeStart + safeDuration * 60 * 1000;

  const datesParam = `${formatIcsUtcDate(safeStart)}/${formatIcsUtcDate(endTimestamp)}`;
  const query = [
    'action=TEMPLATE',
    `text=${encodeURIComponent(title || '')}`,
    `dates=${encodeURIComponent(datesParam)}`,
    `location=${encodeURIComponent(location || '')}`,
    `details=${encodeURIComponent(description || '')}`,
  ].join('&');

  return `https://calendar.google.com/calendar/render?${query}`;
}

export async function addMatchToCalendar(
  params: CalendarEventParams
): Promise<'downloaded' | 'opened' | 'error'> {
  if (Platform.OS === 'web') {
    if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
      return 'error';
    }
    try {
      const icsContent = buildIcsContent(params);
      const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = 'hiv-match.ics';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // ignore revoke failures
        }
      }, 1000);
      return 'downloaded';
    } catch {
      return 'error';
    }
  }

  try {
    const calendarUrl = buildGoogleCalendarUrl(params);
    await Linking.openURL(calendarUrl);
    return 'opened';
  } catch {
    return 'error';
  }
}
