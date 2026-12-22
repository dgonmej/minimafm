/*
 * Add an event to the calendar (RAD-14): the .ics file (Apple, Outlook and almost all others) and the
 * Google Calendar link. The event time is free text in the panel («20:30», «18:00 - 21:00», «Todo el día»):
 * whatever times appear are taken. With a single time, the event lasts 2 hours; with none, it is all
 * day. Times are Canary Islands time and are converted to UTC taking summer time into account.
 */
const TIME_ZONE = 'Atlantic/Canary';
const DEFAULT_DURATION_MS = 2 * 3_600_000;

export type CalendarEvent = {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  day: string;
  time: string;
  place: string;
  summary: string;
  url: string;
};

/** «HH:MM» times (or «H:MM», «20h», «20.30») that appear in the text, as minutes of the day */
export function timesIn(text: string): number[] {
  const times: number[] = [];
  for (const m of text.matchAll(/\b([01]?\d|2[0-3])(?:[:.h]\s?([0-5]\d))?\s*h?\b/gi)) {
    // A bare number only counts as a time if it has minutes or an «h» after it («20h»)
    if (m[2] === undefined && !/h/i.test(m[0])) continue;
    times.push(Number(m[1]) * 60 + Number(m[2] ?? 0));
  }
  return times;
}

/** Canary Islands offset from UTC at that moment, in minutes (0 in winter, 60 in summer) */
function utcOffset(utc: number) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(utc);
  const v = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const local = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour') % 24, v('minute'));
  return Math.round((local - utc) / 60_000);
}

/** UTC instant of a Canary Islands time on a day */
function toUtc(day: string, minutes: number) {
  const [a, m, d] = day.split('-').map(Number);
  const guess = Date.UTC(a, m - 1, d, 0, minutes);
  return guess - utcOffset(guess) * 60_000;
}

/** Start and end in UTC, or null if it's all day */
export function timeRange(event: Pick<CalendarEvent, 'day' | 'time'>): { start: number; end: number } | null {
  const [from, to] = timesIn(event.time);
  if (from === undefined) return null;
  const start = toUtc(event.day, from);
  let end = to === undefined ? start + DEFAULT_DURATION_MS : toUtc(event.day, to);
  // «22:00 - 02:00»: it ends the next day
  if (end <= start) end += 24 * 3_600_000;
  return { start, end };
}

/** Instant in Canary Islands time with its offset: «2026-07-12T20:30:00+01:00» */
function localIso(ms: number) {
  const offset = utcOffset(ms);
  return `${new Date(ms + offset * 60_000).toISOString().slice(0, 19)}+${String(offset / 60).padStart(2, '0')}:00`;
}

/** Start and end in ISO 8601 (RAD-77): only the day if there's no time, and no end if none is given */
export function isoTimes(event: Pick<CalendarEvent, 'day' | 'time'>): { start: string; end?: string } {
  const range = timeRange(event);
  if (!range) return { start: event.day };
  return { start: localIso(range.start), end: timesIn(event.time).length > 1 ? localIso(range.end) : undefined };
}

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const nextDay = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10).replace(/-/g, '');

/** Text for the .ics: the format's escapes and lines of 75 octets at most */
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

/** Link to create the event in Google Calendar */
export function googleCalendarLink(event: CalendarEvent) {
  const range = timeRange(event);
  const dates = range ? `${stamp(range.start)}/${stamp(range.end)}` : `${event.day.replace(/-/g, '')}/${nextDay(event.day)}`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: event.title, dates, details: `${event.summary}\n\n${event.url}`, location: event.place, ctz: TIME_ZONE });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/** The event has already ended (or, if it's all day, its day has passed) */
export function isPast(event: Pick<CalendarEvent, 'day' | 'time'>, now = Date.now()) {
  const range = timeRange(event);
  return range ? range.end < now : toUtc(event.day, 24 * 60) < now;
}
