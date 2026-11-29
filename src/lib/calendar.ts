/*
 * Añadir un evento al calendario (RAD-14): el archivo .ics (Apple, Outlook y casi todos) y el enlace de
 * Google Calendar. La hora del evento es texto libre en el panel («20:30», «18:00 - 21:00», «Todo el día»):
 * se toman las horas que aparezcan. Con una sola hora, el evento dura 2 horas; sin ninguna, es de día
 * completo. Las horas son de Canarias y se pasan a UTC teniendo en cuenta el horario de verano.
 */
const ZONA = 'Atlantic/Canary';
const DURACION_MS = 2 * 3_600_000;

export type Cita = {
  id: string;
  titulo: string;
  /** AAAA-MM-DD */
  dia: string;
  hora: string;
  lugar: string;
  resumen: string;
  url: string;
};

/** Horas «HH:MM» (o «H:MM», «20h», «20.30») que aparezcan en el texto, como minutos del día */
export function horasDe(texto: string): number[] {
  const horas: number[] = [];
  for (const m of texto.matchAll(/\b([01]?\d|2[0-3])(?:[:.h]\s?([0-5]\d))?\s*h?\b/gi)) {
    // Un número suelto solo cuenta como hora si lleva minutos o una «h» detrás («20h»)
    if (m[2] === undefined && !/h/i.test(m[0])) continue;
    horas.push(Number(m[1]) * 60 + Number(m[2] ?? 0));
  }
  return horas;
}

/** Diferencia de Canarias con UTC en ese momento, en minutos (0 en invierno, 60 en verano) */
function desfase(utc: number) {
  const partes = new Intl.DateTimeFormat('en-GB', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(utc);
  const v = (t: string) => Number(partes.find((p) => p.type === t)?.value);
  const local = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour') % 24, v('minute'));
  return Math.round((local - utc) / 60_000);
}

/** Instante UTC de una hora de Canarias en un día */
function enUtc(dia: string, minutos: number) {
  const [a, m, d] = dia.split('-').map(Number);
  const supuesto = Date.UTC(a, m - 1, d, 0, minutos);
  return supuesto - desfase(supuesto) * 60_000;
}

/** Inicio y fin en UTC, o null si es de día completo */
export function intervalo(cita: Pick<Cita, 'dia' | 'hora'>): { inicio: number; fin: number } | null {
  const [desde, hasta] = horasDe(cita.hora);
  if (desde === undefined) return null;
  const inicio = enUtc(cita.dia, desde);
  let fin = hasta === undefined ? inicio + DURACION_MS : enUtc(cita.dia, hasta);
  // «22:00 - 02:00»: acaba al día siguiente
  if (fin <= inicio) fin += 24 * 3_600_000;
  return { inicio, fin };
}

const sello = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const diaSiguiente = (dia: string) => new Date(Date.parse(`${dia}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10).replace(/-/g, '');

/** Texto para el .ics: escapes del formato y líneas de 75 octetos como mucho */
const escapar = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function plegar(linea: string) {
  const bytes = new TextEncoder().encode(linea);
  if (bytes.length <= 75) return linea;
  const trozos: string[] = [];
  let actual = '';
  for (const c of linea) {
    if (new TextEncoder().encode(actual + c).length > (trozos.length ? 74 : 75)) {
      trozos.push(actual);
      actual = '';
    }
    actual += c;
  }
  trozos.push(actual);
  return trozos.join('\r\n ');
}

export function ics(cita: Cita, radio: string, ahora = Date.now()) {
  const tramo = intervalo(cita);
  const fechas = tramo
    ? [`DTSTART:${sello(tramo.inicio)}`, `DTEND:${sello(tramo.fin)}`]
    : [`DTSTART;VALUE=DATE:${cita.dia.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${diaSiguiente(cita.dia)}`];
  const lineas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${escapar(radio)}//Agenda//ES`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${cita.id}@${new URL(cita.url).host}`,
    `DTSTAMP:${sello(ahora)}`,
    ...fechas,
    `SUMMARY:${escapar(cita.titulo)}`,
    `LOCATION:${escapar(cita.lugar)}`,
    `DESCRIPTION:${escapar(`${cita.resumen}\n\n${cita.url}`)}`,
    `URL:${cita.url}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lineas.map(plegar).join('\r\n') + '\r\n';
}

/** Enlace para crear el evento en Google Calendar */
export function enlaceGoogle(cita: Cita) {
  const tramo = intervalo(cita);
  const fechas = tramo ? `${sello(tramo.inicio)}/${sello(tramo.fin)}` : `${cita.dia.replace(/-/g, '')}/${diaSiguiente(cita.dia)}`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: cita.titulo, dates: fechas, details: `${cita.resumen}\n\n${cita.url}`, location: cita.lugar, ctz: ZONA });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/** El evento ya ha terminado (o, si es de día completo, ya pasó su día) */
export function pasado(cita: Pick<Cita, 'dia' | 'hora'>, ahora = Date.now()) {
  const tramo = intervalo(cita);
  return tramo ? tramo.fin < ahora : enUtc(cita.dia, 24 * 60) < ahora;
}
