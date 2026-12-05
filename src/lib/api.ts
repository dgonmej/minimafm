/*
 * Datos de la web: se leen de la API de Minima FM (repositorio minimafm-api) en el servidor,
 * en cada peticion, con una cache corta en memoria para no repetir llamadas en la misma pagina.
 *
 * Eventos, noticias y paginas se devuelven con la misma forma que tenian las colecciones de
 * contenido de Astro ({ id, data, cuerpo }), asi las plantillas apenas cambian.
 */
import type { Program } from '../data/radio';
import { nombresRedes, type RedSocial } from '../contract/catalogs';
import type { Publico, Radio as CurrentRadioApi } from '../contract/types';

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
export type Radio = Omit<CurrentRadioApi, 'redes'> & { redes: { red: RedSocial; nombre: string; url: string }[] };

/** Nombre visible de cada red (el del contrato de la API) */
export const NETWORK_NAMES = nombresRedes;
export type { RedSocial };

// Una API anterior a la lista de redes solo tenía Facebook e Instagram sueltos
type RadioApi = Omit<CurrentRadioApi, 'redes'> & { redes?: CurrentRadioApi['redes']; facebook?: string | null; instagram?: string | null };

export async function getRadio(): Promise<Radio> {
  const r = await get<RadioApi>('/radio');
  if (!r) throw new ApiUnavailable('Faltan los datos de la emisora');
  const { facebook, instagram, redes, ...rest } = r;
  // Una API anterior a la lista de redes solo tenía Facebook e Instagram sueltos
  const networks =
    redes ??
    [
      facebook ? { red: 'facebook' as const, url: facebook } : null,
      instagram ? { red: 'instagram' as const, url: instagram } : null,
    ].filter((x) => x !== null);
  return {
    ...rest,
    redes: networks.filter((x) => x.red in NETWORK_NAMES).map((x) => ({ ...x, nombre: NETWORK_NAMES[x.red] })),
  };
}

export const getPrograms = async () => (await get<Program[]>('/programas')) ?? [];
export const getProgram = (id: string) => get<Program | null>(`/programas/${encodeURIComponent(id)}`);

// ---------- Contenido con forma de coleccion ----------

/** Las fechas AAAA-MM-DD se convierten en Date a medianoche UTC, como hacian las colecciones */
const toDate = (s: string) => new Date(`${s}T00:00:00Z`);

type Entry<D> = { id: string; data: D; cuerpo: string };

/** Lo que la web usa de cada contenido: los campos de la API (ver src/contract) con las fechas como Date */
type EntryData<R extends 'eventos' | 'noticias'> = Omit<Publico<R>, 'id' | 'cuerpo' | 'fecha'> & { fecha: Date };

export type EventEntry = Entry<EntryData<'eventos'>>;
export type NewsEntry = Entry<EntryData<'noticias'>>;
export type PageEntry = Entry<Omit<Publico<'paginas'>, 'id' | 'cuerpo' | 'actualizado'> & { actualizado: Date }>;

// La imagen puede faltar si la API es anterior a las imágenes
const toEventEntry = ({ id, cuerpo, ...d }: Publico<'eventos'>): EventEntry => ({ id, cuerpo, data: { ...d, fecha: toDate(d.fecha), imagen: d.imagen ?? null } });
const toNewsEntry = ({ id, cuerpo, ...d }: Publico<'noticias'>): NewsEntry => ({ id, cuerpo, data: { ...d, fecha: toDate(d.fecha), imagen: d.imagen ?? null } });
const toPageEntry = ({ id, cuerpo, ...d }: Publico<'paginas'>): PageEntry => ({ id, cuerpo, data: { ...d, actualizado: new Date(d.actualizado) } });

export const getEvents = async () => ((await get<Publico<'eventos'>[]>('/eventos')) ?? []).map(toEventEntry);
export const getEvent = async (id: string) => {
  const r = await get<Publico<'eventos'> | null>(`/eventos/${encodeURIComponent(id)}`);
  return r ? toEventEntry(r) : null;
};

export const getNews = async () => ((await get<Publico<'noticias'>[]>('/noticias')) ?? []).map(toNewsEntry);
export const getNewsItem = async (id: string) => {
  const r = await get<Publico<'noticias'> | null>(`/noticias/${encodeURIComponent(id)}`);
  return r ? toNewsEntry(r) : null;
};

/** Respuesta paginada de la API pública (RAD-36) */
type ApiPage<T> = { items: T[]; total: number; pagina: number; porPagina: number };
const query = (params: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])).toString();

/** Una página de noticias, de la más reciente a la más antigua (con búsqueda o sección opcionales) */
export async function getNewsPage(params: { pagina: number; porPagina: number; categoria?: string; q?: string }) {
  const r = await get<ApiPage<Publico<'noticias'>>>(`/noticias?${query(params)}`);
  return { items: (r?.items ?? []).map(toNewsEntry), total: r?.total ?? 0 };
}

/** Una página de eventos pasados (antes de una fecha), del más reciente al más antiguo */
export async function getPastEventsPage(params: { pagina: number; porPagina: number; antes: string }) {
  const r = await get<ApiPage<Publico<'eventos'>>>(`/eventos?${query(params)}`);
  return { items: (r?.items ?? []).map(toEventEntry), total: r?.total ?? 0 };
}

export const getPages = async () => ((await get<Publico<'paginas'>[]>('/paginas')) ?? []).map(toPageEntry);

// ---------- La radio y publicidad ----------

export type TeamMember = Publico<'equipo'>;
export type Milestone = Publico<'historia'>;
export type Rate = Publico<'tarifas'>;
export type AdFormat = Publico<'formatos'>;

export const getTeam = async () => (await get<TeamMember[]>('/equipo')) ?? [];
export const getHistory = async () => (await get<Milestone[]>('/historia')) ?? [];
export const getRates = async () => (await get<Rate[]>('/tarifas')) ?? [];
export const getAdFormats = async () => (await get<AdFormat[]>('/formatos')) ?? [];

// ---------- Vista previa de borradores (RAD-17) ----------

/** En qué estado está lo que se ve en una vista previa */
export type PreviewInfo = { estado: 'borrador' | 'programado' | 'publicado'; publicarEl: string | null };
type Preview<T> = T & { vistaPrevia: PreviewInfo };
type PreviewResource = 'noticias' | 'eventos' | 'programas' | 'paginas';

/** Token de vista previa de la dirección (?vista-previa=…), si lo hay */
export const previewToken = (url: URL) => url.searchParams.get('vista-previa');

const getPreview = <T>(resource: PreviewResource, id: string, token: string) =>
  getFresh<Preview<T>>(`/vista-previa/${resource}/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`);

/**
 * Un contenido para su página: el publicado o, con un token de vista previa válido, el guardado aunque sea
 * un borrador (con su estado en `preview`). Con un token que no vale, la página da 404 como un borrador.
 */
export async function getNewsForPage(id: string, token: string | null) {
  if (!token) return { item: await getNewsItem(id), preview: null };
  const r = await getPreview<Publico<'noticias'>>('noticias', id, token);
  return r ? { item: toNewsEntry(r), preview: r.vistaPrevia } : { item: null, preview: null };
}

export async function getEventForPage(id: string, token: string | null) {
  if (!token) return { item: await getEvent(id), preview: null };
  const r = await getPreview<Publico<'eventos'>>('eventos', id, token);
  return r ? { item: toEventEntry(r), preview: r.vistaPrevia } : { item: null, preview: null };
}

export async function getProgramPreview(id: string, token: string) {
  const r = await getPreview<Program>('programas', id, token);
  return r ? { item: r as Program, preview: r.vistaPrevia } : { item: null, preview: null };
}

export async function getPagePreview(id: string, token: string) {
  const r = await getPreview<Publico<'paginas'>>('paginas', id, token);
  return r ? { item: toPageEntry(r), preview: r.vistaPrevia } : { item: null, preview: null };
}

/** Respuesta de una vista previa: que no la guarde nadie (ni nginx) ni la indexen los buscadores */
export function markAsPreview(headers: Headers) {
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
}
