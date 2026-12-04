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
