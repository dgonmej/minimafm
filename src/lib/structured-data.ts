/*
 * Datos estructurados (JSON-LD, schema.org) para buscadores (RAD-77): la emisora en todas las páginas
 * y, además, NewsArticle en cada noticia y Event en cada evento. Solo se declara lo que hay en la API:
 * sin foto, «image» es la tarjeta generada (RAD-83), y los eventos no llevan «organizer» porque no se guarda quién los organiza.
 */
import type { EventEntry, NewsEntry, Radio } from './api';
import { isoTimes } from './calendar';
import { iso } from './format';
import { imageUrl, shareImageUrl, type Image } from './image';

export type JsonLd = { '@type': string; [property: string]: unknown };

const stationId = (site: URL) => new URL('/#radio', site).href;

/** Las de la foto o, sin foto, la tarjeta generada (RAD-83) */
const images = (image: Image | null, site: URL, card?: string) =>
  image ? [shareImageUrl(image), imageUrl(image, image.width)].map((path) => new URL(path, site).href) : card ? [new URL(card, site).href] : undefined;

export const stationData = (radio: Radio, site: URL): JsonLd => ({
  '@type': 'RadioStation',
  '@id': stationId(site),
  name: radio.name,
  alternateName: `${radio.name} ${radio.frequency}`,
  url: new URL('/', site).href,
  logo: new URL('/android-chrome-512x512.png', site).href,
  image: new URL('/og.png', site).href,
  description: radio.description,
  slogan: radio.slogan,
  areaServed: radio.area,
  address: radio.address,
  sameAs: radio.socials.map((r) => r.url),
});

/** Publicación (la hora programada si la tiene; si no, la fecha de la noticia) y último cambio, nunca anterior */
export function newsDates({ publishAt, date, updated }: NewsEntry['data']) {
  const published = publishAt ? new Date(publishAt) : date;
  return { published, modified: new Date(Math.max(published.getTime(), Date.parse(updated))) };
}

export function newsData({ id, data }: NewsEntry, radio: Radio, site: URL, card?: string): JsonLd {
  const url = new URL(`/noticias/${id}/`, site).href;
  const { published, modified } = newsDates(data);
  const station = { '@type': 'RadioStation', '@id': stationId(site), name: radio.name, url: new URL('/', site).href };
  // «Redacción» o la propia emisora no son una persona
  const isStation = ['redacción', radio.name.toLowerCase()].includes(data.author.trim().toLowerCase());
  return {
    '@type': 'NewsArticle',
    '@id': `${url}#noticia`,
    mainEntityOfPage: url,
    url,
    headline: data.title,
    description: data.summary,
    image: images(data.image, site, card),
    datePublished: published.toISOString(),
    dateModified: modified.toISOString(),
    articleSection: data.category,
    inLanguage: 'es-ES',
    author: isStation ? station : { '@type': 'Person', name: data.author },
    publisher: station,
    // La original, si sale de otro medio (RAD-81)
    ...(data.sourceUrl && { isBasedOn: data.sourceUrl }),
  };
}

export function eventData({ id, data }: EventEntry, site: URL, card?: string): JsonLd {
  const url = new URL(`/eventos/${id}/`, site).href;
  const { start, end } = isoTimes({ day: iso(data.date), time: data.hour });
  return {
    '@type': 'Event',
    '@id': `${url}#evento`,
    url,
    name: data.title,
    description: data.summary,
    image: images(data.image, site, card),
    startDate: start,
    endDate: end,
    // El lugar es texto libre en el panel; la agenda es de Canarias
    location: {
      '@type': 'Place',
      name: data.place,
      address: { '@type': 'PostalAddress', streetAddress: data.place, addressRegion: 'Canarias', addressCountry: 'ES' },
    },
  };
}

/** Para incrustar en <script>: sin «<», un texto del panel no puede cerrar la etiqueta */
export const serializeJsonLd = (items: JsonLd[]) =>
  JSON.stringify({ '@context': 'https://schema.org', '@graph': items }).replace(/</g, '\\u003c');
