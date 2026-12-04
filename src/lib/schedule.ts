/*
 * Utilidades de la parrilla. Se usan en el servidor (para pintar la parrilla) y en el
 * navegador (para saber que suena ahora, en hora canaria). Reciben la lista de programas:
 * en el navegador sale de parrilla(), que la lee de la propia pagina.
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

/** Programas incrustados en la pagina por Layout.astro (solo en el navegador). */
export function scheduleFromPage(): Program[] {
  try {
    return JSON.parse(document.getElementById('schedule-data')?.textContent ?? '[]');
  } catch {
    return [];
  }
}

/** Emisiones de un dia (0 = lunes), ordenadas por hora. */
export function airingsOfDay(day: number, programs: Program[]): Airing[] {
  return programs
    .flatMap((program) =>
      program.franjas.filter((f) => f.dias.includes(day)).map((f) => ({ program, day, start: f.inicio, end: f.fin }))
    )
    .sort((a, b) => minutesOf(a.start) - minutesOf(b.start));
}

/** Dia (0 = lunes) y minuto del dia actuales en hora de Canarias. */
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

/** Lo que suena ahora y lo siguiente (puede ser de otro dia). */
export function onAirNow(programs: Program[], date = new Date()) {
  const { day, minute } = nowInCanaries(date);
  const today = airingsOfDay(day, programs);
  const current = today.find((e) => minutesOf(e.start) <= minute && minute < minutesOf(e.end)) ?? null;

  // Siguiente emision: la proxima de hoy, o la primera de los dias siguientes
  let next = today.find((e) => minutesOf(e.start) > minute) ?? null;
  for (let i = 1; !next && i <= 7; i++) {
    next = airingsOfDay((day + i) % 7, programs)[0] ?? null;
  }
  return { current, next, day, fallback: fallbackProgram };
}

/** Proxima emision de un programa (o la actual, si esta sonando). */
export function nextAiring(id: string, programs: Program[], date = new Date()) {
  const { day, minute } = nowInCanaries(date);
  for (let i = 0; i <= 7; i++) {
    const d = (day + i) % 7;
    const e = airingsOfDay(d, programs).find((e) => e.program.id === id && (i > 0 || minutesOf(e.end) > minute));
    if (e) return { airing: e, inDays: i, playing: i === 0 && minutesOf(e.start) <= minute };
  }
  return null;
}
