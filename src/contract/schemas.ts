// Copia de minimafm-api/api/src/contract: no se edita aquí, se actualiza con «npm run contract» en minimafm-api.
/*
 * Cómo se valida lo que llega del panel para cada contenido y para la emisora (zod). Lo usa la API
 * (resources.ts) y de aquí salen los tipos del panel y de la web (types.ts). Parte del contrato (ver README.md).
 */
import { z } from 'zod';
import { eventCategories, newsCategories, programCategories, formatIcons, socialNetworks } from './catalogs.ts';

const text = (max: number) => z.string().trim().min(1, 'Este campo es obligatorio').max(max, `Máximo ${max} caracteres`);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha con formato AAAA-MM-DD');
const hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora con formato HH:MM');
const slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Solo minúsculas, números y guiones')
  .max(80);
const position = z.number().int().default(0);
const published = z.boolean().default(true);
/** Publicación programada (RAD-18): fecha y hora ISO con zona; vacía, se publica al guardar */
const publishAt = z.iso.datetime({ offset: true, message: 'Fecha y hora no válidas' }).nullable().default(null);
/** De dónde sale la información, si no es propia (RAD-82 y RAD-81): nombre y enlace */
const source = z.string().trim().max(120, 'Máximo 120 caracteres').default('');
const sourceUrl = z.union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Dirección web no válida' }).max(500, 'Máximo 500 caracteres')]).default('');

/** Imagen de un contenido, tal como la envía el panel: la ya subida y su texto alternativo */
export const image = z
  .object({
    id: z.string().regex(/^[a-f0-9]{24}$/, 'Imagen no válida'),
    alt: z
      .string()
      .trim()
      .min(1, 'Describe la imagen para quien no puede verla')
      .max(300, 'Máximo 300 caracteres'),
  })
  .nullable()
  .default(null);

/** Horario semanal de un programa: días (0 lunes … 6 domingo) y horas HH:MM */
export const slot = z
  .object({
    days: z.array(z.number().int().min(0).max(6)).min(1, 'Elige al menos un día'),
    start: hour,
    end: hour,
  })
  .refine((f) => f.start < f.end, { message: 'La hora de fin debe ser posterior a la de inicio', path: ['end'] });

/** Un esquema por contenido, con el nombre que lleva en la URL (/api/{nombre}) */
export const schemas = {
  programs: z.object({
    id: slug.optional(),
    name: text(120),
    host: text(120),
    category: z.enum(programCategories),
    description: text(2000),
    /** Texto largo de su página, en Markdown (RAD-78) */
    body: z.string().max(20000).default(''),
    /** Presentación de quien lo conduce (RAD-78) */
    hostBio: z.string().trim().max(600).default(''),
    sections: z.array(text(120)).max(10),
    slots: z.array(slot).min(1, 'Añade al menos un horario'),
    /** Lista de música del AutoDJ durante su horario (RAD-56); sin lista, suena la de por defecto */
    playlistId: z.number().int().positive().nullable().default(null),
    position,
    image,
    published,
  }),
  events: z.object({
    id: slug.optional(),
    title: text(160),
    date,
    hour: text(20),
    place: text(160),
    category: z.enum(eventCategories),
    summary: text(400),
    body: z.string().max(20000).default(''),
    /** De dónde sale la información (RAD-82): nombre y enlace. Vacíos, es propia */
    source,
    sourceUrl,
    image,
    published,
    publishAt,
  }),
  news: z.object({
    id: slug.optional(),
    title: text(160),
    date,
    category: z.enum(newsCategories),
    author: text(120),
    summary: text(400),
    body: z.string().max(40000).default(''),
    /** De dónde sale la noticia (RAD-81), como en los eventos */
    source,
    sourceUrl,
    image,
    published,
    publishAt,
  }),
  pages: z.object({
    id: slug.optional(),
    title: text(160),
    summary: text(400),
    body: z.string().max(60000).default(''),
    position,
    published,
  }),
  team: z.object({ name: text(120), role: text(120), position, image, published }),
  history: z.object({ year: text(10), title: text(120), text: text(600), position, published }),
  rates: z.object({
    name: text(80),
    schedule: text(160),
    price20: z.number().int().min(0),
    price30: z.number().int().min(0),
    featured: z.boolean().default(false),
    position,
    published,
  }),
  formats: z.object({
    name: text(80),
    price: text(40),
    unit: text(40),
    text: text(600),
    icon: z.enum(formatIcons),
    position,
    published,
  }),
};

/** Lo que suena ahora en la emisión (/api/now) */
export const nowSchema = z.object({
  /** La emisión funciona: si es false, el resto no dice nada */
  streaming: z.boolean(),
  /** Hay un locutor conectado en directo */
  live: z.boolean(),
  /** Nombre de quien está en directo (su cuenta del panel), si lo hay */
  speaker: z.string().nullable(),
  title: z.string().nullable(),
  artist: z.string().nullable(),
});

/** Datos de la emisora (una sola fila) */
export const radioSchema = z.object({
  name: text(80),
  frequency: text(10),
  slogan: text(120),
  area: text(120),
  description: text(600),
  stream: z.url('Dirección web no válida'),
  phone: text(30),
  whatsapp: text(30),
  email: z.email('Correo no válido'),
  address: text(255),
  socials: z
    .array(z.object({ network: z.enum(socialNetworks, 'Elige una red'), url: z.url('Dirección web no válida') }))
    .max(12, 'Máximo 12 redes')
    .default([]),
});

// ---------- Emisión: biblioteca de música y listas (RAD-55) ----------

/** Lo que se puede corregir de una canción ya subida */
export const songSchema = z.object({
  title: text(200),
  artist: z.string().trim().max(200, 'Máximo 200 caracteres').default(''),
  active: z.boolean().default(true),
});

export const playlistModes = ['shuffle', 'ordered'] as const;

/** Una lista: su nombre, si suena en orden o al azar, y sus canciones (ids) en orden */
export const playlistSchema = z.object({
  name: text(80),
  mode: z.enum(playlistModes, 'Elige un modo').default('shuffle'),
  songs: z
    .array(z.number().int().positive())
    .max(2000, 'Máximo 2000 canciones por lista')
    .refine((ids) => new Set(ids).size === ids.length, 'Hay canciones repetidas')
    .default([]),
});

const playlistId = z.number().int().positive().nullable().default(null);

/** Qué suena: la lista del AutoDJ, la de cuñas (cada cuántas canciones) y la de reserva */
export const broadcastSchema = z.object({
  playlistId: playlistId,
  adsPlaylistId: playlistId,
  adsEvery: z.number().int().min(0, 'Mínimo 0 (sin cuñas)').max(20, 'Máximo 20').default(4),
  fallbackPlaylistId: playlistId,
});

// ---------- Mensajes de la web (RAD-21) ----------

const optional = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres`).default('');

/** Mensaje del formulario de la web (POST /api/messages) */
export const messageSchema = z
  .object({
    name: text(120),
    email: z.union([z.literal(''), z.email('Correo no válido').max(191)]).default(''),
    phone: optional(30),
    business: optional(160),
    kind: optional(80),
    text: z.string().trim().min(1, 'Cuéntanos qué necesitas').max(4000, 'Máximo 4000 caracteres'),
    origin: z.enum(['anunciate']).default('anunciate'),
  })
  .refine((m) => m.email || m.phone, { message: 'Déjanos un correo o un teléfono para poder responderte', path: ['email'] });
