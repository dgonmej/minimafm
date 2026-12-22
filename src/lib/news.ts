/*
 * News sections, pages and search (RAD-36): /noticias/seccion/{sección}/, /noticias/pagina/{n}/
 * and /noticias/buscar/?q=… Pages are requested from the API already sliced, without loading all the news.
 */
import { categoryNames, type newsCategories } from '../contract/catalogs';
import { getNewsPage } from './api';

export type Section = (typeof categoryNames)[(typeof newsCategories)[number]];

/** News items per page in the lists */
export const NEWS_PER_PAGE = 12;

/** Address, title and description (for search engines) of each section, in newspaper order */
export const SECTIONS: { name: Section; slug: string; title: string; description: string }[] = [
  { name: 'La radio', slug: 'la-radio', title: 'Noticias de la radio', description: 'Lo que pasa en Mínima FM: programas nuevos, voces, aniversarios y novedades de la emisora.' },
  { name: 'Municipio', slug: 'municipio', title: 'Noticias del municipio', description: 'Actualidad de Güímar y del Valle: plenos, obras, servicios y lo que afecta a los vecinos.' },
  { name: 'Deportes', slug: 'deportes', title: 'Deportes', description: 'Resultados, crónicas y protagonistas del deporte de Tenerife y Canarias, con el del Valle en primera fila.' },
  { name: 'Cultura', slug: 'cultura', title: 'Cultura', description: 'Música, teatro, libros, exposiciones y tradiciones de Tenerife y Canarias.' },
  { name: 'Solidaridad', slug: 'solidaridad', title: 'Solidaridad', description: 'Campañas, asociaciones y gente que echa una mano, en el Valle y en toda la isla.' },
];

const base = import.meta.env.BASE_URL;

export const sectionBySlug = (slug: string) => SECTIONS.find((s) => s.slug === slug);
export const sectionPath = (name: string, page = 1) => {
  const s = SECTIONS.find((x) => x.name === name);
  return s ? `${base}noticias/seccion/${s.slug}/${page > 1 ? `pagina/${page}/` : ''}` : `${base}noticias/`;
};
/** Page of the news archive: page 1 is the front page (/noticias/) */
export const archivePath = (page: number) => `${base}noticias/${page > 1 ? `pagina/${page}/` : ''}`;
export const searchPath = (q: string, page = 1) => `${base}noticias/buscar/?q=${encodeURIComponent(q)}${page > 1 ? `&pagina=${page}` : ''}`;

/** Page number from the address: only integers greater than 1 (page 1 has its own address) */
export const pageNumber = (param: string | undefined) => (param && /^[1-9]\d*$/.test(param) ? Number(param) : NaN);

/** A page of news (from a section, a search or all of them) */
export async function newsPage(page: number, filters: { category?: string; q?: string } = {}) {
  const res = await getNewsPage({ page: page, perPage: NEWS_PER_PAGE, ...filters });
  return { ...res, pages: Math.max(1, Math.ceil(res.total / NEWS_PER_PAGE)) };
}
