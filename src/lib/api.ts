/*
 * Website data: read from the Mínima FM API (minimafm-api repository) on the server,
 * on every request, with a short in-memory cache so calls aren't repeated on the same page.
 *
 * Events, news and pages are returned with the same shape Astro's content collections
 * had ({ id, data, cuerpo }), so the templates barely change.
 */
import type { Program } from '../data/radio';
import { categoryName, categoryNames, networkNames, type SocialNetwork } from '../contract/catalogs';
import type { Public, PublicComments, Radio as CurrentRadioApi } from '../contract/types';

export const API_URL = (process.env.API_URL ?? import.meta.env.API_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const TTL = 15_000;
const cache = new Map<string, { at: number; value: Promise<unknown> }>();

export class ApiUnavailable extends Error {}

/** Reads the API without the cache (preview: every link is different and isn't kept) */
async function getFresh<T>(path: string): Promise<T | null> {
  const res = await fetch(`${API_URL}/api${path}`, { headers: { accept: 'application/json' } }).catch(() => {
    throw new ApiUnavailable(`No se puede conectar con la API en ${API_URL}`);
  });
  if (res.status === 403 || res.status === 404) return null;
  if (!res.ok) throw new ApiUnavailable(`La API ha respondido ${res.status} en ${path}`);
  return res.json();
}

async function get<T>(path: string): Promise<T> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < TTL) return hit.value as Promise<T>;
  const value = (async () => {
    const res = await fetch(`${API_URL}/api${path}`, { headers: { accept: 'application/json' } }).catch(() => {
      throw new ApiUnavailable(`No se puede conectar con la API en ${API_URL}`);
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new ApiUnavailable(`La API ha respondido ${res.status} en ${path}`);
    return res.json();
  })();
  cache.set(path, { at: Date.now(), value });
  value.catch(() => cache.delete(path));
  return value as Promise<T>;
}

// ---------- Station ----------

/** The station, with each network's visible name */
export type Radio = Omit<CurrentRadioApi, 'socials'> & { socials: { network: SocialNetwork; name: string; url: string }[] };

/** Visible name of each network (the one in the API contract) */
export const NETWORK_NAMES = networkNames;
export type { SocialNetwork };

// An API older than the list of networks only had Facebook and Instagram as separate fields
type RadioApi = Omit<CurrentRadioApi, 'socials'> & { socials?: CurrentRadioApi['socials']; facebook?: string | null; instagram?: string | null };

export async function getRadio(): Promise<Radio> {
  const r = await get<RadioApi>('/radio');
  if (!r) throw new ApiUnavailable('Faltan los datos de la emisora');
  const { facebook, instagram, socials, ...rest } = r;
  // An API older than the list of networks only had Facebook and Instagram as separate fields
  const networks =
    socials ??
    [
      facebook ? { network: 'facebook' as const, url: facebook } : null,
      instagram ? { network: 'instagram' as const, url: instagram } : null,
    ].filter((x) => x !== null);
  return {
    ...rest,
    socials: networks.filter((x) => x.network in NETWORK_NAMES).map((x) => ({ ...x, name: NETWORK_NAMES[x.network] })),
  };
}

/** The API stores the category in English (RAD-100); the website uses it with its visible name («Música») */
const withCategoryName = <T extends { category: string }>(x: T): T => ({ ...x, category: categoryName(x.category) });
/** The other way round, for filtering: from the visible name to the API value */
const categoryValue = (name: string) => Object.entries(categoryNames).find(([, n]) => n === name)?.[0] ?? name;

export const getPrograms = async () => ((await get<Program[]>('/programs')) ?? []).map(withCategoryName);
export const getProgram = async (id: string) => {
  const r = await get<Program | null>(`/programs/${encodeURIComponent(id)}`);
  return r ? withCategoryName(r) : null;
};

// ---------- Content shaped as a collection ----------

/** YYYY-MM-DD dates become a Date at UTC midnight, as the collections did */
const toDate = (s: string) => new Date(`${s}T00:00:00Z`);

type Entry<D> = { id: string; data: D; body: string };

/** What the website uses from each piece of content: the API fields (see src/contract) with dates as Date */
type EntryData<R extends 'events' | 'news'> = Omit<Public<R>, 'id' | 'body' | 'date' | 'category'> & { date: Date; category: string };

export type EventEntry = Entry<EntryData<'events'>>;
export type NewsEntry = Entry<EntryData<'news'>>;
export type PageEntry = Entry<Omit<Public<'pages'>, 'id' | 'body' | 'updated'> & { updated: Date }>;

// The image may be missing if the API predates images
const toEventEntry = ({ id, body, ...d }: Public<'events'>): EventEntry => ({ id, body, data: { ...d, category: categoryName(d.category), date: toDate(d.date), image: d.image ?? null } });
const toNewsEntry = ({ id, body, ...d }: Public<'news'>): NewsEntry => ({ id, body, data: { ...d, category: categoryName(d.category), date: toDate(d.date), image: d.image ?? null } });
const toPageEntry = ({ id, body, ...d }: Public<'pages'>): PageEntry => ({ id, body, data: { ...d, updated: new Date(d.updated) } });

export const getEvents = async () => ((await get<Public<'events'>[]>('/events')) ?? []).map(toEventEntry);
export const getEvent = async (id: string) => {
  const r = await get<Public<'events'> | null>(`/events/${encodeURIComponent(id)}`);
  return r ? toEventEntry(r) : null;
};

export const getNews = async () => ((await get<Public<'news'>[]>('/news')) ?? []).map(toNewsEntry);
export const getNewsItem = async (id: string) => {
  const r = await get<Public<'news'> | null>(`/news/${encodeURIComponent(id)}`);
  return r ? toNewsEntry(r) : null;
};

/**
 * A page of the approved comments on a news item (RAD-85). Null if they cannot be read: the news item is shown
 * without them, also with an API that does not have them yet.
 */
export const getComments = (id: string, page = 1) =>
  get<PublicComments | null>(`/news/${encodeURIComponent(id)}/comments${page > 1 ? `?page=${page}` : ''}`).catch(() => null);

/** After a change in the comments of a news item, they are read again */
export function forgetComments(id: string) {
  const path = `/news/${encodeURIComponent(id)}/comments`;
  for (const key of cache.keys()) if (key === path || key.startsWith(`${path}?`)) cache.delete(key);
}

/** Paginated response of the public API (RAD-36) */
type ApiPage<T> = { items: T[]; total: number; page: number; perPage: number };
const query = (params: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])).toString();

/** A page of news, newest to oldest (with optional search or section) */
export async function getNewsPage(params: { page: number; perPage: number; category?: string; q?: string }) {
  const r = await get<ApiPage<Public<'news'>>>(`/news?${query({ ...params, category: params.category && categoryValue(params.category) })}`);
  return { items: (r?.items ?? []).map(toNewsEntry), total: r?.total ?? 0 };
}

/** A page of past events (before a date), newest to oldest */
export async function getPastEventsPage(params: { page: number; perPage: number; before: string }) {
  const r = await get<ApiPage<Public<'events'>>>(`/events?${query(params)}`);
  return { items: (r?.items ?? []).map(toEventEntry), total: r?.total ?? 0 };
}

export const getPages = async () => ((await get<Public<'pages'>[]>('/pages')) ?? []).map(toPageEntry);

// ---------- About the radio and advertising ----------

export type TeamMember = Public<'team'>;
export type Milestone = Public<'history'>;
export type Rate = Public<'rates'>;
export type AdFormat = Public<'formats'>;

export const getTeam = async () => (await get<TeamMember[]>('/team')) ?? [];
export const getHistory = async () => (await get<Milestone[]>('/history')) ?? [];
export const getRates = async () => (await get<Rate[]>('/rates')) ?? [];
export const getAdFormats = async () => (await get<AdFormat[]>('/formats')) ?? [];

// ---------- Draft preview (RAD-17) ----------

/** The status of what is shown in a preview */
export type PreviewInfo = { status: 'draft' | 'scheduled' | 'published'; publishAt: string | null };
type Preview<T> = T & { preview: PreviewInfo };
type PreviewResource = 'news' | 'events' | 'programs' | 'pages';

/** Preview token from the address (?vista-previa=…), if any */
export const previewToken = (url: URL) => url.searchParams.get('vista-previa');

const getPreview = <T>(resource: PreviewResource, id: string, token: string) =>
  getFresh<Preview<T>>(`/preview/${resource}/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`);

/**
 * A piece of content for its page: the published one or, with a valid preview token, the saved one even if it's
 * a draft (with its status in `preview`). With an invalid token, the page gives 404 like a draft.
 */
export async function getNewsForPage(id: string, token: string | null) {
  if (!token) return { item: await getNewsItem(id), preview: null };
  const r = await getPreview<Public<'news'>>('news', id, token);
  return r ? { item: toNewsEntry(r), preview: r.preview } : { item: null, preview: null };
}

export async function getEventForPage(id: string, token: string | null) {
  if (!token) return { item: await getEvent(id), preview: null };
  const r = await getPreview<Public<'events'>>('events', id, token);
  return r ? { item: toEventEntry(r), preview: r.preview } : { item: null, preview: null };
}

export async function getProgramPreview(id: string, token: string) {
  const r = await getPreview<Program>('programs', id, token);
  return r ? { item: withCategoryName(r as Program), preview: r.preview } : { item: null, preview: null };
}

export async function getPagePreview(id: string, token: string) {
  const r = await getPreview<Public<'pages'>>('pages', id, token);
  return r ? { item: toPageEntry(r), preview: r.preview } : { item: null, preview: null };
}

/** Response of a preview: nobody caches it (not even nginx) and search engines don't index it */
export function markAsPreview(headers: Headers) {
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
}
