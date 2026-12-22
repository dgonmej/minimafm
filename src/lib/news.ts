/*
 * Secciones, páginas y búsqueda de noticias (RAD-36): /noticias/seccion/{sección}/, /noticias/pagina/{n}/
 * y /noticias/buscar/?q=… Las páginas las pide a la API ya cortadas, sin cargar todas las noticias.
 */
import { categoryNames, type newsCategories } from '../contract/catalogs';
import { getNewsPage } from './api';

export type Section = (typeof categoryNames)[(typeof newsCategories)[number]];

/** Noticias por página en los listados */
export const NEWS_PER_PAGE = 12;

/** Dirección, título y descripción (para buscadores) de cada sección, en el orden del periódico */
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
/** Página del archivo de noticias: la 1 es la portada (/noticias/) */
export const archivePath = (page: number) => `${base}noticias/${page > 1 ? `pagina/${page}/` : ''}`;
export const searchPath = (q: string, page = 1) => `${base}noticias/buscar/?q=${encodeURIComponent(q)}${page > 1 ? `&pagina=${page}` : ''}`;

/** Número de página de la dirección: solo enteros mayores que 1 (la 1 tiene su propia dirección) */
export const pageNumber = (param: string | undefined) => (param && /^[1-9]\d*$/.test(param) ? Number(param) : NaN);

/** Una página de noticias (de una sección, de una búsqueda o de todas) */
export async function newsPage(page: number, filters: { category?: string; q?: string } = {}) {
  const res = await getNewsPage({ page: page, perPage: NEWS_PER_PAGE, ...filters });
  return { ...res, pages: Math.max(1, Math.ceil(res.total / NEWS_PER_PAGE)) };
}
