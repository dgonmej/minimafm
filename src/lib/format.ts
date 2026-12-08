import { DAY_NAMES, type Franja } from '../data/radio';

const longDateFormat = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Atlantic/Canary' });
const shortDateFormat = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Atlantic/Canary' });
const shortMonthFormat = new Intl.DateTimeFormat('es-ES', { month: 'short', timeZone: 'Atlantic/Canary' });
const dayOfMonthFormat = new Intl.DateTimeFormat('es-ES', { day: 'numeric', timeZone: 'Atlantic/Canary' });

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "sábado, 19 de diciembre de 2026" -> con mayuscula inicial */
export const formatLongDate = (d: Date) => capitalize(longDateFormat.format(d));
/** "19 de diciembre de 2026" */
export const formatDate = (d: Date) => shortDateFormat.format(d);
/** Para el bloque de fecha de los eventos: { dia: '19', mes: 'dic' } */
export const dateParts = (d: Date) => ({ day: dayOfMonthFormat.format(d), month: shortMonthFormat.format(d).replace('.', '') });
/** Fecha ISO (AAAA-MM-DD) para el atributo datetime */
export const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Dias de una franja en lenguaje natural: "De lunes a viernes", "Lunes, miércoles y viernes" */
export function describeDays(days: number[]) {
  const sorted = [...days].sort((a, b) => a - b);
  const consecutive = sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1);
  if (sorted.length >= 3 && consecutive) {
    return `De ${DAY_NAMES[sorted[0]].toLowerCase()} a ${DAY_NAMES[sorted[sorted.length - 1]].toLowerCase()}`;
  }
  const names = sorted.map((d, i) => (i === 0 ? DAY_NAMES[d] : DAY_NAMES[d].toLowerCase()));
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}` : names[0];
}

/** "De lunes a viernes, de 07:00 a 10:00" */
export const describeSlot = (f: Franja) => `${describeDays(f.dias)}, de ${f.inicio} a ${f.fin}`;

/** Icono (de Icon.astro) para cada categoria de evento */
export const EVENT_ICONS = {
  Fiestas: 'party-popper',
  Música: 'headphones',
  Mercado: 'shopping-basket',
  Naturaleza: 'leaf',
  Solidario: 'heart-handshake',
  Deportes: 'trophy',
  Talleres: 'palette',
  Religión: 'church',
  Cultura: 'landmark',
} as const;

/** Icono para cada categoria de programa */
export const PROGRAM_ICONS = {
  Actualidad: 'newspaper',
  Música: 'headphones',
  Deportes: 'trophy',
  Tradición: 'landmark',
  Comunidad: 'users',
} as const;

/** Tono de color (clase .tone-* de global.css) para cada categoria de programa */
export const PROGRAM_TONES = {
  Actualidad: 'tone-indigo',
  Música: 'tone-sunset',
  Deportes: 'tone-banana',
  Tradición: 'tone-ochre',
  Comunidad: 'tone-garnet',
} as const;
