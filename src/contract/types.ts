// Copia de minimafm-api/api/src/contract: no se edita aquí, se actualiza con «npm run contract» en minimafm-api.
/*
 * Tipos de lo que se envía y se recibe de la API, sacados de los esquemas (schemas.ts): si cambia un
 * campo en la API, el panel y la web dejan de compilar donde lo usan. Parte del contrato (ver README.md).
 */
import type { z } from 'zod';
import type { nowSchema, songSchema, broadcastSchema, schemas, slot, playlistSchema, playlistModes, radioSchema } from './schemas.ts';
import type { SocialNetwork } from './catalogs.ts';

export type Resource = keyof typeof schemas;

/** Lo que envía el panel al crear o editar un contenido */
export type Entry<R extends Resource> = z.input<(typeof schemas)[R]>;

/** Campos que se pueden editar de un contenido */
export type FieldOf<R extends Resource> = R extends Resource ? keyof Entry<R> & string : never;

/** Imagen subida: cada ancho está en /media/{id}-{ancho}.webp */
export type Image = { id: string; alt: string; width: number; height: number; widths: number[] };

type WithImage = 'programs' | 'events' | 'news' | 'team';
type NumericId = 'team' | 'history' | 'rates' | 'formats';

/**
 * Lo que devuelve la API pública (/api/{recurso} y /api/{recurso}/{id}): lo guardado, con su id y la
 * imagen completa, sin «publicado» ni quién lo creó o modificó.
 */
export type Public<R extends Resource> = Omit<z.output<(typeof schemas)[R]>, 'id' | 'image' | 'published'> & {
  id: R extends NumericId ? number : string;
  /** Fecha y hora (ISO) */
  created: string;
  updated: string;
} & (R extends WithImage ? { image: Image | null } : unknown);

/** Lo que devuelve /api/now */
export type Now = z.output<typeof nowSchema>;

/** Lo que devuelve /api/radio */
export type Radio = z.output<typeof radioSchema>;
/** Lo que envía el panel al guardar la emisora */
export type RadioEntry = z.input<typeof radioSchema>;
export type Network = { network: SocialNetwork; url: string };
export type Slot = z.output<typeof slot>;

// ---------- Emisión (RAD-55) ----------

/** Una canción de la biblioteca, tal como la devuelve /api/admin/songs */
export type Song = z.output<typeof songSchema> & {
  id: number;
  /** Segundos */
  duration: number;
  format: string;
  bytes: number;
  created: string;
};

export type PlaylistMode = (typeof playlistModes)[number];
export type PlaylistEntry = z.input<typeof playlistSchema>;

/** Para qué se usa una lista en la emisión */
export type PlaylistUse = 'autodj' | 'ads' | 'fallback';

/** Una lista en el listado de /api/admin/playlists */
export type PlaylistSummary = { id: number; name: string; mode: PlaylistMode; songs: number; duration: number; uses: PlaylistUse[]; /** Programas que la usan en su horario */ programs: string[] };

/** Una lista con sus canciones (ids en orden), en /api/admin/playlists/{id} */
export type Playlist = z.output<typeof playlistSchema> & { id: number };

export type Broadcast = z.output<typeof broadcastSchema>;
