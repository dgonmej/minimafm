/*
 * Tarjetas para compartir eventos y noticias sin foto (RAD-83): 1200 × 630, con la marca de la radio, como la
 * imagen general (public/og.png, hecha con brand-generator). Se dibujan al vuelo en SVG, con el texto convertido en
 * trazados (fontkit) para no depender de las fuentes del servidor, y sharp las pasa a PNG.
 * En los eventos, un calendario con el día; en las noticias, el logo.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as fontkit from 'fontkit';
import sharp from 'sharp';
import { ApiUnavailable, type EventEntry, type NewsEntry } from './api';

export const W = 1200;
export const H = 630;

/** Paleta del manual de la radio (brand/minimafm) */
const R = { anil: '#38197a', ciruela: '#91247b', naranja: '#fa681c', mango: '#febb08', mangoTinta: '#4a2c00', vinilo: '#121016', papel: '#f7f5f2', texto2: '#5f5850' };

type Font = fontkit.Font;

// ---------- Fuentes y logo, una vez por proceso ----------

const fontCache: Record<string, Font> = {};
/** Las fuentes variables de la web (las mismas que usa en pantalla) en un peso concreto */
function font(name: 'bricolage-grotesque' | 'dm-sans', weight: number): Font {
  const key = `${name}${weight}`;
  if (!fontCache[key]) {
    const file = join(process.cwd(), 'node_modules/@fontsource-variable', name, 'files', `${name}-latin-wght-normal.woff2`);
    const base = fontkit.create(readFileSync(file)) as Font;
    fontCache[key] = base.getVariation({ wght: weight });
  }
  return fontCache[key];
}

let logoData: string | undefined;
/** El logo cuadrado (public/android-chrome-512x512.png); en el servidor, la carpeta pública está en dist/client */
function logo() {
  if (logoData) return logoData;
  const name = 'android-chrome-512x512.png';
  const file = [join(process.cwd(), 'dist/client', name), join(process.cwd(), 'public', name)].find((f) => existsSync(f));
  if (!file) throw new Error(`No encuentro ${name}`);
  return (logoData = `data:image/png;base64,${readFileSync(file).toString('base64')}`);
}

// ---------- Texto en trazados ----------

const r2 = (n: number) => Math.round(n * 100) / 100;

function width(f: Font, t: string, size: number, ls = 0) {
  const p = f.layout(t).positions;
  return (p.reduce((w, g) => w + g.xAdvance, 0) + ls * f.unitsPerEm * Math.max(0, p.length - 1)) * (size / f.unitsPerEm);
}

/** Una línea con la base en y */
function line(f: Font, t: string, size: number, x: number, y: number, fill: string, { ls = 0, anchor = 'start' }: { ls?: number; anchor?: 'start' | 'middle' } = {}) {
  const run = f.layout(t);
  const s = size / f.unitsPerEm;
  let x0 = anchor === 'middle' ? x - width(f, t, size, ls) / 2 : x;
  let out = `<g fill="${fill}">`;
  run.glyphs.forEach((g, i) => {
    out += `<path transform="translate(${r2(x0)} ${r2(y)}) scale(${r2(s * 1000) / 1000} ${-r2(s * 1000) / 1000})" d="${g.path.toSVG()}"/>`;
    x0 += (run.positions[i].xAdvance + ls * f.unitsPerEm) * s;
  });
  return out + '</g>';
}

/** El texto en líneas de como mucho «max» de ancho */
export function wrap(f: Font, t: string, size: number, max: number, ls = 0) {
  const lines: string[] = [];
  let cur = '';
  for (const word of t.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && width(f, next, size, ls) > max) {
      lines.push(cur);
      cur = word;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Recorta con «…» lo que no cabe */
export function fit(f: Font, t: string, size: number, max: number, ls = 0) {
  if (width(f, t, size, ls) <= max) return t;
  // Búsqueda binaria del corte más largo que cabe: pocas medidas aunque el texto sea largo
  let [lo, hi] = [1, t.length - 1];
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (width(f, `${t.slice(0, mid)}…`, size, ls) <= max) lo = mid;
    else hi = mid - 1;
  }
  return `${t.slice(0, lo).trimEnd().replace(/[,.;:]$/, '')}…`;
}

/** Base de una línea de alto lh que empieza en top, con el texto centrado en ella */
const baseline = (f: Font, size: number, lh: number, top: number) => {
  const s = size / f.unitsPerEm;
  return top + (lh - (f.ascent - f.descent) * s) / 2 + f.ascent * s;
};

/** Pastilla de una línea; devuelve su SVG y su tamaño */
function pill(f: Font, t: string, size: number, x: number, y: number, fill: string, color: string) {
  const [pt, px] = [9, 20];
  const lh = size * 1.2;
  const w = width(f, t, size) + px * 2;
  const h = lh + pt * 2;
  return { w, h, svg: `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="${r2(h / 2)}" fill="${fill}"/>${line(f, t, size, x + px, baseline(f, size, lh, y + pt), color)}` };
}

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- La tarjeta ----------

export type CardData = {
  /** La pastilla de arriba: la categoría */
  tag: string;
  title: string;
  /** Una o dos líneas debajo del título */
  info: string[];
  /** Calendario (eventos) o logo (noticias) */
  side: { day: string; month: string; weekday: string } | 'logo';
};

/** Tamaño del título: el mayor con el que cabe en tres líneas, o en cuatro si es muy largo */
const TITLE_SIZES: [size: number, lines: number][] = [[76, 3], [66, 3], [58, 3], [54, 4], [50, 4]];
const COLUMN = 600;

export function cardSvg({ tag, title, info, side }: CardData) {
  const display8 = font('bricolage-grotesque', 800);
  const display7 = font('bricolage-grotesque', 700);
  const dm5 = font('dm-sans', 500);
  const dm6 = font('dm-sans', 600);

  const tagPill = pill(display7, fit(display7, tag, 26, COLUMN - 40), 26, 72, 64, R.mango, R.mangoTinta);
  const [size, maxLines] = TITLE_SIZES.find(([s, n]) => wrap(display8, title, s, COLUMN, -0.03).length <= n) ?? TITLE_SIZES.at(-1)!;
  let lines = wrap(display8, title, size, COLUMN, -0.03);
  if (lines.length > maxLines) lines = [...lines.slice(0, maxLines - 1), fit(display8, lines.slice(maxLines - 1).join(' '), size, COLUMN, -0.03)];
  const tLh = size * 1.06;
  const iSize = 30;
  const iLh = iSize * 1.35;
  const infoLines = info.filter(Boolean).slice(0, 2).map((l) => fit(dm5, l, iSize, COLUMN));
  const domain = pill(dm6, 'minimafm.com', 26, 72, 0, R.anil, '#ffffff');
  const domainTop = 614 - 56 - domain.h;
  // El bloque de título e información, centrado entre la pastilla de arriba y la de abajo
  const blockH = lines.length * tLh + (infoLines.length ? 22 + infoLines.length * iLh : 0);
  const space = [64 + tagPill.h + 28, domainTop - 28];
  const top = Math.max(space[0], space[0] + (space[1] - space[0] - blockH) / 2);
  const titleSvg = lines.map((l, i) => line(display8, l, size, 72, baseline(display8, size, tLh, top + i * tLh), R.vinilo, { ls: -0.03 })).join('');
  const infoTop = top + lines.length * tLh + 22;
  const infoSvg = infoLines.map((l, i) => line(dm5, l, iSize, 72, baseline(dm5, iSize, iLh, infoTop + i * iLh), R.texto2)).join('');

  const px = W - 72 - 420;
  const py = Math.round((614 - 420) / 2);
  let sideSvg: string;
  if (side === 'logo') {
    sideSvg = `<image href="${logo()}" x="${px + 40}" y="${py + 40}" width="340" height="340"/>`;
  } else {
    // Hoja de calendario: el mes en la franja de arriba, el día grande y el día de la semana
    const band = 112;
    sideSvg =
      `<rect x="${px}" y="${py}" width="420" height="${band}" fill="url(#sun)" clip-path="url(#tile)"/>` +
      line(dm6, side.month, 40, px + 210, baseline(dm6, 40, 48, py + (band - 48) / 2), '#ffffff', { anchor: 'middle' }) +
      line(display8, side.day, 190, px + 210, py + band + 200, R.vinilo, { anchor: 'middle', ls: -0.04 }) +
      line(dm5, side.weekday, 38, px + 210, py + 420 - 40, R.texto2, { anchor: 'middle' });
  }

  const glow = (id: string, cx: number, cy: number, rx: number, ry: number, color: string, alpha: number) =>
    `<radialGradient id="${id}" cx="0" cy="0" r="1" gradientTransform="translate(${cx} ${cy}) scale(${rx} ${ry})"><stop offset="0" stop-color="${color}" stop-opacity="${alpha}"/><stop offset="0.7" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<title>${escape(title)}</title>
<defs>
${glow('g1', 1, 0, 0.7, 0.9, R.mango, 0.3)}${glow('g2', 0, 0, 0.6, 0.7, R.anil, 0.12)}${glow('g3', 0.75, 1.1, 0.6, 0.5, R.naranja, 0.16)}
<linearGradient id="sun" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${R.anil}"/><stop offset="0.35" stop-color="${R.ciruela}"/><stop offset="0.7" stop-color="${R.naranja}"/><stop offset="1" stop-color="${R.mango}"/></linearGradient>
<filter id="ps" x="-30%" y="-30%" width="160%" height="180%"><feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="${R.anil}" flood-opacity="0.08"/><feDropShadow dx="0" dy="28" stdDeviation="32" flood-color="${R.anil}" flood-opacity="0.18"/></filter>
<clipPath id="tile"><rect x="${px}" y="${py}" width="420" height="420" rx="40"/></clipPath>
</defs>
<rect width="${W}" height="${H}" fill="${R.papel}"/>${['g1', 'g2', 'g3'].map((g) => `<rect width="${W}" height="${H}" fill="url(#${g})"/>`).join('')}
<rect x="0" y="614" width="${W}" height="16" fill="url(#sun)"/>
${tagPill.svg}${titleSvg}${infoSvg}
<g transform="translate(0 ${r2(domainTop)})">${domain.svg}</g>
<rect x="${px}" y="${py}" width="420" height="420" rx="40" fill="#ffffff" filter="url(#ps)"/>
${sideSvg}
</svg>`;
}

// ---------- De un evento o una noticia ----------

const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-ES', { ...options, timeZone: 'UTC' });
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** «18:00» → «A las 18:00»; «18:00 - 21:00» → «De 18:00 a 21:00»; lo demás, tal cual */
export function describeTime(hora: string) {
  const range = /^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/.exec(hora.trim());
  if (range) return `De ${range[1]} a ${range[2]}`;
  if (/^\d{1,2}:\d{2}$/.test(hora.trim())) return `A las ${hora.trim()}`;
  return /^por confirmar$/i.test(hora.trim()) ? 'Hora por confirmar' : hora;
}

/** Lo que no cabe en la tarjeta ni con la letra más pequeña se corta antes de medir */
const clamp = (s: string, max: number) => (s.length > max ? s.slice(0, max) : s);

export const eventCard = ({ data }: EventEntry): CardData => ({
  tag: clamp(data.categoria, 60),
  title: clamp(data.titulo, 240),
  info: [clamp(describeTime(data.hora), 160), clamp(data.lugar, 160)],
  side: { day: String(data.fecha.getUTCDate()), month: capitalize(fmt({ month: 'long' }).format(data.fecha)), weekday: fmt({ weekday: 'long' }).format(data.fecha) },
});

export const newsCard = ({ data }: NewsEntry): CardData => ({
  tag: clamp(data.categoria, 60),
  title: clamp(data.titulo, 240),
  info: [capitalize(fmt({ day: 'numeric', month: 'long', year: 'numeric' }).format(data.fecha)), data.fuente ? clamp(`Fuente: ${data.fuente}`, 160) : ''],
  side: 'logo',
});

/** Dirección de la tarjeta; cambia si cambia lo que se dibuja, así las redes no se quedan con la vieja */
export const cardPath = (kind: 'eventos' | 'noticias', id: string, card: CardData) =>
  `/og/${kind}/${encodeURIComponent(id)}.png?v=${createHash('sha256').update(JSON.stringify(card)).digest('hex').slice(0, 10)}`;

/**
 * Las últimas dibujadas, para no repetir el trabajo con cada visita de un robot. Se guarda la promesa, así
 * varias peticiones a la vez de la misma tarjeta esperan al mismo dibujo; la que se usa pasa al final.
 */
const rendered = new Map<string, Promise<Buffer>>();
const MAX_CACHED = 200;

export function renderCard(card: CardData): Promise<Buffer> {
  const key = JSON.stringify(card);
  let png = rendered.get(key);
  if (png) rendered.delete(key);
  else {
    png = sharp(Buffer.from(cardSvg(card))).png({ compressionLevel: 9 }).toBuffer();
    png.catch(() => rendered.delete(key));
  }
  rendered.set(key, png);
  if (rendered.size > MAX_CACHED) rendered.delete(rendered.keys().next().value!);
  return png;
}

/** La respuesta de una ruta de tarjeta: 404 si no existe y 503, sin detalles, si la API no responde */
export async function cardResponse(load: () => Promise<CardData | null>) {
  let card: CardData | null;
  try {
    card = await load();
  } catch (error) {
    if (error instanceof ApiUnavailable) return new Response('No disponible', { status: 503, headers: { 'retry-after': '60' } });
    throw error;
  }
  if (!card) return new Response('No encontrado', { status: 404 });
  const png = await renderCard(card);
  // La dirección lleva una huella de lo que se dibuja (?v=): si cambia el título, cambia la dirección
  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=604800' } });
}
