/*
 * Datos de la web: se leen de la API de Minima FM (repositorio minimafm-api) en el servidor,
 * en cada peticion, con una cache corta en memoria para no repetir llamadas en la misma pagina.
 *
 * Eventos, noticias y paginas se devuelven con la misma forma que tenian las colecciones de
 * contenido de Astro ({ id, data, cuerpo }), asi las plantillas apenas cambian.
 */
import type { Program } from '../data/radio';
import { categoryName, categoryNames, networkNames, type SocialNetwork } from '../contract/catalogs';
import type { Public, Radio as CurrentRadioApi } from '../contract/types';

const API_URL = (process.env.API_URL ?? import.meta.env.API_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const TTL = 15_000;
const cache = new Map<string, { at: number; value: Promise<unknown> }>();

export class ApiUnavailable extends Error {}

/** Lee la API sin la caché (vista previa: cada enlace es distinto y no se guarda) */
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

// ---------- Emisora ----------

/** La emisora, con el nombre visible de cada red */
export type Radio = Omit<CurrentRadioApi, 'socials'> & { socials: { network: SocialNetwork; name: string; url: string }[] };

/** Nombre visible de cada red (el del contrato de la API) */
export const NETWORK_NAMES = networkNames;
export type { SocialNetwork };

// Una API anterior a la lista de redes solo tenía Facebook e Instagram sueltos
type RadioApi = Omit<CurrentRadioApi, 'socials'> & { socials?: CurrentRadioApi['socials']; facebook?: string | null; instagram?: string | null };

export async function getRadio(): Promise<Radio> {
  const r = await get<RadioApi>('/radio');
  if (!r) throw new ApiUnavailable('Faltan los datos de la emisora');
  const { facebook, instagram, socials, ...rest } = r;
  // Una API anterior a la lista de redes solo tenía Facebook e Instagram sueltos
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

/** La API guarda la categoría en inglés (RAD-100); la web la usa ya con su nombre visible («Música») */
const withCategoryName = <T extends { category: string }>(x: T): T => ({ ...x, category: categoryName(x.category) });
/** Al revés, para filtrar: del nombre visible al valor de la API */
const categoryValue = (name: string) => Object.entries(categoryNames).find(([, n]) => n === name)?.[0] ?? name;

export const getPrograms = async () => ((await get<Program[]>('/programs')) ?? []).map(withCategoryName);
export const getProgram = async (id: string) => {
  const r = await get<Program | null>(`/programs/${encodeURIComponent(id)}`);
  return r ? withCategoryName(r) : null;
};

// ---------- Contenido con forma de coleccion ----------

/** Las fechas AAAA-MM-DD se convierten en Date a medianoche UTC, como hacian las colecciones */
const toDate = (s: string) => new Date(`${s}T00:00:00Z`);

type Entry<D> = { id: string; data: D; body: string };

/** Lo que la web usa de cada contenido: los campos de la API (ver src/contract) con las fechas como Date */
type EntryData<R extends 'events' | 'news'> = Omit<Public<R>, 'id' | 'body' | 'date' | 'category'> & { date: Date; category: string };

export type EventEntry = Entry<EntryData<'events'>>;
export type NewsEntry = Entry<EntryData<'news'>>;
export type PageEntry = Entry<Omit<Public<'pages'>, 'id' | 'body' | 'updated'> & { updated: Date }>;

// La imagen puede faltar si la API es anterior a las imágenes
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

/** Respuesta paginada de la API pública (RAD-36) */
type ApiPage<T> = { items: T[]; total: number; page: number; perPage: number };
const query = (params: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])).toString();

/** Una página de noticias, de la más reciente a la más antigua (con búsqueda o sección opcionales) */
export async function getNewsPage(params: { page: number; perPage: number; category?: string; q?: string }) {
  const r = await get<ApiPage<Public<'news'>>>(`/news?${query({ ...params, category: params.category && categoryValue(params.category) })}`);
  return { items: (r?.items ?? []).map(toNewsEntry), total: r?.total ?? 0 };
}

/** Una página de eventos pasados (antes de una fecha), del más reciente al más antiguo */
export async function getPastEventsPage(params: { page: number; perPage: number; before: string }) {
  const r = await get<ApiPage<Public<'events'>>>(`/events?${query(params)}`);
  return { items: (r?.items ?? []).map(toEventEntry), total: r?.total ?? 0 };
}

export const getPages = async () => ((await get<Public<'pages'>[]>('/pages')) ?? []).map(toPageEntry);

// ---------- La radio y publicidad ----------

export type TeamMember = Public<'team'>;
export type Milestone = Public<'history'>;
export type Rate = Public<'rates'>;
export type AdFormat = Public<'formats'>;

export const getTeam = async () => (await get<TeamMember[]>('/team')) ?? [];
export const getHistory = async () => (await get<Milestone[]>('/history')) ?? [];
export const getRates = async () => (await get<Rate[]>('/rates')) ?? [];
export const getAdFormats = async () => (await get<AdFormat[]>('/formats')) ?? [];

// ---------- Vista previa de borradores (RAD-17) ----------

/** En qué estado está lo que se ve en una vista previa */
export type PreviewInfo = { status: 'draft' | 'scheduled' | 'published'; publishAt: string | null };
type Preview<T> = T & { preview: PreviewInfo };
type PreviewResource = 'news' | 'events' | 'programs' | 'pages';

/** Token de vista previa de la dirección (?vista-previa=…), si lo hay */
export const previewToken = (url: URL) => url.searchParams.get('vista-previa');

const getPreview = <T>(resource: PreviewResource, id: string, token: string) =>
  getFresh<Preview<T>>(`/preview/${resource}/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`);

/**
 * Un contenido para su página: el publicado o, con un token de vista previa válido, el guardado aunque sea
 * un borrador (con su estado en `preview`). Con un token que no vale, la página da 404 como un borrador.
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

/** Respuesta de una vista previa: que no la guarde nadie (ni nginx) ni la indexen los buscadores */
export function markAsPreview(headers: Headers) {
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
}
