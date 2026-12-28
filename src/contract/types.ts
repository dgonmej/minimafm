// Copy of minimafm-api/api/src/contract: not edited here, it is updated with «npm run contract» in minimafm-api.
/*
 * Types of what is sent to and received from the API, derived from the schemas (schemas.ts): if a
 * field changes in the API, the panel and the website stop compiling where they use it. Part of the contract (see README.md).
 */
import type { z } from 'zod';
import type { nowSchema, songSchema, broadcastSchema, schemas, slot, playlistSchema, playlistModes, radioSchema, adScheduleSchema } from './schemas.ts';
import type { SocialNetwork, commentStatuses, adPicks, adModes, adEntries, adLogStatuses } from './catalogs.ts';

export type Resource = keyof typeof schemas;

/** What the panel sends when creating or editing a content item */
export type Entry<R extends Resource> = z.input<(typeof schemas)[R]>;

/** Editable fields of a content item */
export type FieldOf<R extends Resource> = R extends Resource ? keyof Entry<R> & string : never;

/** Uploaded image: each width is at /media/{id}-{width}.webp */
export type Image = { id: string; alt: string; width: number; height: number; widths: number[] };

type WithImage = 'programs' | 'events' | 'news' | 'team';
type NumericId = 'team' | 'history' | 'rates' | 'formats';

/**
 * What the public API returns (/api/{resource} and /api/{resource}/{id}): what was saved, with its id and the
 * full image, without «publicado», who created or modified it or the panel's comments switch.
 */
export type Public<R extends Resource> = Omit<z.output<(typeof schemas)[R]>, 'id' | 'image' | 'published' | 'commentsOpen'> & {
  id: R extends NumericId ? number : string;
  /** Date and time (ISO) */
  created: string;
  updated: string;
} & (R extends WithImage ? { image: Image | null } : unknown);

/** What /api/now returns */
export type Now = z.output<typeof nowSchema>;

/** What /api/radio returns */
export type Radio = z.output<typeof radioSchema>;
/** What the panel sends when saving the station */
export type RadioEntry = z.input<typeof radioSchema>;
export type Network = { network: SocialNetwork; url: string };
export type Slot = z.output<typeof slot>;

// ---------- Comments on the news (RAD-85) ----------

export type CommentStatus = (typeof commentStatuses)[number];

/** A reply by the radio, as the website gets it */
export type PublicReply = { id: number; name: string; text: string; created: string };
/** An approved comment with its replies: no email or anything else about whoever wrote it */
export type PublicComment = PublicReply & { replies: PublicReply[] };
/** What /api/news/{id}/comments returns. «open»: new ones can be sent */
export type PublicComments = { open: boolean; items: PublicComment[]; total: number; page: number; perPage: number };

/** A comment in the panel inbox */
export type InboxComment = PublicComment & { newsId: string; newsTitle: string; email: string; status: CommentStatus; suspicious: boolean; reported: boolean };
/** A page of the inbox (/api/admin/comments), with how many there are of each status and the general switch */
export type CommentInbox = { open: boolean; items: InboxComment[]; total: number; page: number; perPage: number; counts: Record<CommentStatus, number> };

// ---------- Broadcast (RAD-55) ----------

/** A library song, as /api/admin/songs returns it */
export type Song = z.output<typeof songSchema> & {
  id: number;
  /** Seconds */
  duration: number;
  format: string;
  bytes: number;
  created: string;
};

export type PlaylistMode = (typeof playlistModes)[number];
export type PlaylistEntry = z.input<typeof playlistSchema>;

/** What a playlist is used for in the broadcast */
export type PlaylistUse = 'autodj' | 'ads' | 'fallback';

/** A playlist in the /api/admin/playlists list */
export type PlaylistSummary = { id: number; name: string; mode: PlaylistMode; songs: number; duration: number; uses: PlaylistUse[]; /** Shows that use it in their schedule */ programs: string[] };

/** A playlist with its songs (ids in order), at /api/admin/playlists/{id} */
export type Playlist = z.output<typeof playlistSchema> & { id: number };

export type Broadcast = z.output<typeof broadcastSchema>;

export type AdPick = (typeof adPicks)[number];
export type AdMode = (typeof adModes)[number];
export type AdEntry = (typeof adEntries)[number];
export type AdLogStatus = (typeof adLogStatuses)[number];
/** What the panel sends to create or change a jingle schedule (RAD-96) */
export type AdScheduleEntry = z.input<typeof adScheduleSchema>;
/** A jingle schedule, at /api/admin/ads */
export type AdSchedule = z.output<typeof adScheduleSchema> & { id: number; playlist: string | null };
/** A jingle that is due: when (ISO, UTC) and which schedule */
export type AdOccurrence = { due: string; scheduleId: number; name: string; priority: number };
/** A row of the broadcast log, at /api/admin/ads/log */
export type AdLogEntry = { id: number; scheduleId: number | null; name: string; due: string; status: AdLogStatus; queued: string | null; played: string | null; reason: string | null };
