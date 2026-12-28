// Copy of minimafm-api/api/src/contract: not edited here, it is updated with «npm run contract» in minimafm-api.
/*
 * How what comes from the panel is validated for each content type and for the station (zod). Used by the API
 * (resources.ts), and the panel and website types come from here (types.ts). Part of the contract (see README.md).
 */
import { z } from 'zod';
import { commentStatuses, eventCategories, newsCategories, programCategories, formatIcons, socialNetworks, adPicks, adModes, adEntries } from './catalogs.ts';

const text = (max: number) => z.string().trim().min(1, 'Este campo es obligatorio').max(max, `Máximo ${max} caracteres`);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha con formato AAAA-MM-DD');
const hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora con formato HH:MM');
const slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Solo minúsculas, números y guiones')
  .max(80);
const position = z.number().int().default(0);
const published = z.boolean().default(true);
/** Scheduled publishing (RAD-18): ISO date and time with zone; empty, it is published on saving */
const publishAt = z.iso.datetime({ offset: true, message: 'Fecha y hora no válidas' }).nullable().default(null);
/** Where the information comes from, if it is not our own (RAD-82 and RAD-81): name and link */
const source = z.string().trim().max(120, 'Máximo 120 caracteres').default('');
const sourceUrl = z.union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Dirección web no válida' }).max(500, 'Máximo 500 caracteres')]).default('');

/** A content's image, as the panel sends it: the already uploaded one and its alt text */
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

/** A show's weekly schedule: days (0 Monday … 6 Sunday) and HH:MM times */
export const slot = z
  .object({
    days: z.array(z.number().int().min(0).max(6)).min(1, 'Elige al menos un día'),
    start: hour,
    end: hour,
  })
  .refine((f) => f.start < f.end, { message: 'La hora de fin debe ser posterior a la de inicio', path: ['end'] });

/** One schema per content type, with the name it has in the URL (/api/{name}) */
export const schemas = {
  programs: z.object({
    id: slug.optional(),
    name: text(120),
    host: text(120),
    category: z.enum(programCategories),
    description: text(2000),
    /** Long text of its page, in Markdown (RAD-78) */
    body: z.string().max(20000).default(''),
    /** Introduction of whoever hosts it (RAD-78) */
    hostBio: z.string().trim().max(600).default(''),
    sections: z.array(text(120)).max(10),
    slots: z.array(slot).min(1, 'Añade al menos un horario'),
    /** AutoDJ playlist during its time slot (RAD-56); without one, the default plays */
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
    /** Where the information comes from (RAD-82): name and link. Empty, it is our own */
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
    /** Where the news item comes from (RAD-81), as in events */
    source,
    sourceUrl,
    image,
    published,
    publishAt,
    /** Takes comments (RAD-85) */
    commentsOpen: z.boolean().default(true),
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
    /** The time slot as days and hours (RAD-96); the website still shows «schedule» */
    slots: z.array(slot).default([]),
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

/** What is playing now on the broadcast (/api/now) */
export const nowSchema = z.object({
  /** The broadcast is working: if false, the rest says nothing */
  streaming: z.boolean(),
  /** A host is connected live */
  live: z.boolean(),
  /** Name of whoever is live (their panel account), if anyone */
  speaker: z.string().nullable(),
  title: z.string().nullable(),
  artist: z.string().nullable(),
});

/** Station data (a single row) */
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

// ---------- Broadcast: music library and playlists (RAD-55) ----------

/** What can be corrected on an already uploaded song */
export const songSchema = z.object({
  title: text(200),
  artist: z.string().trim().max(200, 'Máximo 200 caracteres').default(''),
  active: z.boolean().default(true),
});

export const playlistModes = ['shuffle', 'ordered'] as const;

/** A playlist: its name, whether it plays in order or shuffled, and its songs (ids) in order */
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

/** What plays: the AutoDJ playlist, the jingles one (every how many songs) and the fallback one */
export const broadcastSchema = z.object({
  playlistId: playlistId,
  fallbackPlaylistId: playlistId,
});

// ---------- Scheduled jingles (RAD-96) ----------

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha con formato AAAA-MM-DD');

/** A jingle schedule, as the panel sends it. Times in Canary time; days 0 = Monday. */
export const adScheduleSchema = z
  .object({
    name: text(80),
    playlistId: z.number({ error: 'Elige una lista' }).int().positive('Elige una lista'),
    pick: z.enum(adPicks).default('all'),
    mode: z.enum(adModes, 'Elige cuándo suena'),
    times: z
      .array(hour)
      .max(96, 'Máximo 96 horas')
      .refine((list) => new Set(list).size === list.length, 'Hay horas repetidas')
      .default([]),
    intervalMinutes: z.number().int().min(5, 'Mínimo cada 5 minutos').max(720, 'Máximo cada 12 horas').default(60),
    windowStart: hour.default('00:00'),
    windowEnd: hour.default('23:59'),
    everySongs: z.number().int().min(1, 'Mínimo 1').max(50, 'Máximo 50').default(4),
    days: z.array(z.number().int().min(0).max(6)).min(1, 'Elige al menos un día'),
    startDate: isoDate.nullable().default(null),
    endDate: isoDate.nullable().default(null),
    entry: z.enum(adEntries).default('after_song'),
    maxWait: z.number().int().min(30, 'Mínimo 30 segundos').max(3600, 'Máximo una hora').default(300),
    priority: z.number().int().min(0).max(10).default(0),
    paused: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.mode === 'times' && !v.times.length) ctx.addIssue({ code: 'custom', path: ['times'], message: 'Añade al menos una hora' });
    if (v.mode === 'interval' && v.windowStart >= v.windowEnd) ctx.addIssue({ code: 'custom', path: ['windowEnd'], message: 'La hora de fin debe ser posterior a la de inicio' });
    // It is due when a song starts: cutting would end the song that has just begun
    if (v.mode === 'songs' && v.entry === 'cut') ctx.addIssue({ code: 'custom', path: ['entry'], message: 'Las que van cada tantas canciones entran al acabar la canción' });
    if (v.startDate && v.endDate && v.startDate > v.endDate) ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'La fecha de fin debe ser posterior a la de inicio' });
  });

// ---------- Website messages (RAD-21) ----------

const optional = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres`).default('');

/** Message from the website form (POST /api/messages) */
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

// ---------- Comments on the news (RAD-85) ----------

/** Comment sent from the website (POST /api/news/{id}/comments). Plain text; the email is optional and never published */
export const commentSchema = z.object({
  name: text(80),
  email: z.union([z.literal(''), z.email('Correo no válido').max(191)]).default(''),
  text: z.string().trim().min(1, 'Escribe tu comentario').max(2000, 'Máximo 2000 caracteres'),
});

/** The radio's reply, from the panel */
export const commentReplySchema = z.object({ text: z.string().trim().min(1, 'Escribe la respuesta').max(2000, 'Máximo 2000 caracteres') });

export const commentStatusSchema = z.object({ status: z.enum(commentStatuses) });

/** General switch: closed, no news item takes comments */
export const commentSettingsSchema = z.object({ open: z.boolean() });
