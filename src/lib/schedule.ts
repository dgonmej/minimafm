/*
 * Schedule utilities. Used on the server (to render the schedule) and in the
 * browser (to know what's playing now, in Canary Islands time). They take the list of programmes:
 * in the browser it comes from parrilla(), which reads it from the page itself.
 */
import { fallbackProgram, type Program } from '../data/radio';

export type Airing = {
  program: Program;
  day: number;
  start: string;
  end: string;
};

const minutesOf = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

/** Programmes embedded in the page by Layout.astro (browser only). */
export function scheduleFromPage(): Program[] {
  try {
    return JSON.parse(document.getElementById('schedule-data')?.textContent ?? '[]');
  } catch {
    return [];
  }
}

/** Broadcasts of a day (0 = Monday), sorted by time. */
export function airingsOfDay(day: number, programs: Program[]): Airing[] {
  return programs
    .flatMap((program) =>
      program.slots.filter((f) => f.days.includes(day)).map((f) => ({ program, day, start: f.start, end: f.end }))
    )
    .sort((a, b) => minutesOf(a.start) - minutesOf(b.start));
}

/** Current day (0 = Monday) and minute of the day in Canary Islands time. */
export function nowInCanaries(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Atlantic/Canary',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const valueOf = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(valueOf('weekday'));
  const minute = (Number(valueOf('hour')) % 24) * 60 + Number(valueOf('minute'));
  return { day, minute };
}

/** What's playing now and what's next (it may be on another day). */
export function onAirNow(programs: Program[], date = new Date()) {
  const { day, minute } = nowInCanaries(date);
  const today = airingsOfDay(day, programs);
  const current = today.find((e) => minutesOf(e.start) <= minute && minute < minutesOf(e.end)) ?? null;

  // Next broadcast: the next one today, or the first one on the following days
  let next = today.find((e) => minutesOf(e.start) > minute) ?? null;
  for (let i = 1; !next && i <= 7; i++) {
    next = airingsOfDay((day + i) % 7, programs)[0] ?? null;
  }
  return { current, next, day, fallback: fallbackProgram };
}

/** Next broadcast of a programme (or the current one, if it's playing). */
export function nextAiring(id: string, programs: Program[], date = new Date()) {
  const { day, minute } = nowInCanaries(date);
  for (let i = 0; i <= 7; i++) {
    const d = (day + i) % 7;
    const e = airingsOfDay(d, programs).find((e) => e.program.id === id && (i > 0 || minutesOf(e.end) > minute));
    if (e) return { airing: e, inDays: i, playing: i === 0 && minutesOf(e.start) <= minute };
  }
  return null;
}
