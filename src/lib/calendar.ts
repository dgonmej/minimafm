/*
 * Añadir un evento al calendario (RAD-14): el archivo .ics (Apple, Outlook y casi todos) y el enlace de
 * Google Calendar. La hora del evento es texto libre en el panel («20:30», «18:00 - 21:00», «Todo el día»):
 * se toman las horas que aparezcan. Con una sola hora, el evento dura 2 horas; sin ninguna, es de día
 * completo. Las horas son de Canarias y se pasan a UTC teniendo en cuenta el horario de verano.
 */
const TIME_ZONE = 'Atlantic/Canary';
const DEFAULT_DURATION_MS = 2 * 3_600_000;

export type CalendarEvent = {
  id: string;
  title: string;
  /** AAAA-MM-DD */
  day: string;
  time: string;
  place: string;
  summary: string;
  url: string;
};

/** Horas «HH:MM» (o «H:MM», «20h», «20.30») que aparezcan en el texto, como minutos del día */
export function timesIn(text: string): number[] {
  const times: number[] = [];
  for (const m of text.matchAll(/\b([01]?\d|2[0-3])(?:[:.h]\s?([0-5]\d))?\s*h?\b/gi)) {
    // Un número suelto solo cuenta como hora si lleva minutos o una «h» detrás («20h»)
    if (m[2] === undefined && !/h/i.test(m[0])) continue;
    times.push(Number(m[1]) * 60 + Number(m[2] ?? 0));
  }
  return times;
}

/** Diferencia de Canarias con UTC en ese momento, en minutos (0 en invierno, 60 en verano) */
function utcOffset(utc: number) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(utc);
  const v = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const local = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour') % 24, v('minute'));
  return Math.round((local - utc) / 60_000);
}

/** Instante UTC de una hora de Canarias en un día */
function toUtc(day: string, minutes: number) {
  const [a, m, d] = day.split('-').map(Number);
  const guess = Date.UTC(a, m - 1, d, 0, minutes);
  return guess - utcOffset(guess) * 60_000;
}

/** Inicio y fin en UTC, o null si es de día completo */
export function timeRange(event: Pick<CalendarEvent, 'day' | 'time'>): { start: number; end: number } | null {
  const [from, to] = timesIn(event.time);
  if (from === undefined) return null;
  const start = toUtc(event.day, from);
  let end = to === undefined ? start + DEFAULT_DURATION_MS : toUtc(event.day, to);
  // «22:00 - 02:00»: acaba al día siguiente
  if (end <= start) end += 24 * 3_600_000;
  return { start, end };
}

/** Instante en hora de Canarias con su diferencia: «2026-07-12T20:30:00+01:00» */
function localIso(ms: number) {
  const offset = utcOffset(ms);
  return `${new Date(ms + offset * 60_000).toISOString().slice(0, 19)}+${String(offset / 60).padStart(2, '0')}:00`;
}

/** Inicio y fin en ISO 8601 (RAD-77): solo el día si no hay hora, y sin fin si no se indica */
export function isoTimes(event: Pick<CalendarEvent, 'day' | 'time'>): { start: string; end?: string } {
  const range = timeRange(event);
  if (!range) return { start: event.day };
  return { start: localIso(range.start), end: timesIn(event.time).length > 1 ? localIso(range.end) : undefined };
}

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const nextDay = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10).replace(/-/g, '');

/** Texto para el .ics: escapes del formato y líneas de 75 octetos como mucho */
const escapeText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function foldLine(line: string) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const chunks: string[] = [];
  let current = '';
  for (const c of line) {
    if (new TextEncoder().encode(current + c).length > (chunks.length ? 74 : 75)) {
      chunks.push(current);
      current = '';
    }
    current += c;
  }
  chunks.push(current);
  return chunks.join('\r\n ');
}

export function ics(event: CalendarEvent, radioName: string, now = Date.now()) {
  const range = timeRange(event);
  const dates = range
    ? [`DTSTART:${stamp(range.start)}`, `DTEND:${stamp(range.end)}`]
    : [`DTSTART;VALUE=DATE:${event.day.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${nextDay(event.day)}`];
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${escapeText(radioName)}//Agenda//ES`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.id}@${new URL(event.url).host}`,
    `DTSTAMP:${stamp(now)}`,
    ...dates,
    `SUMMARY:${escapeText(event.title)}`,
    `LOCATION:${escapeText(event.place)}`,
    `DESCRIPTION:${escapeText(`${event.summary}\n\n${event.url}`)}`,
    `URL:${event.url}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

/** Enlace para crear el evento en Google Calendar */
export function googleCalendarLink(event: CalendarEvent) {
  const range = timeRange(event);
  const dates = range ? `${stamp(range.start)}/${stamp(range.end)}` : `${event.day.replace(/-/g, '')}/${nextDay(event.day)}`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: event.title, dates, details: `${event.summary}\n\n${event.url}`, location: event.place, ctz: TIME_ZONE });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/** El evento ya ha terminado (o, si es de día completo, ya pasó su día) */
export function isPast(event: Pick<CalendarEvent, 'day' | 'time'>, now = Date.now()) {
  const range = timeRange(event);
  return range ? range.end < now : toUtc(event.day, 24 * 60) < now;
}
