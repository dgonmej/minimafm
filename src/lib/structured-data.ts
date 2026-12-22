/*
 * Structured data (JSON-LD, schema.org) for search engines (RAD-77): the station on every page
 * and, on top of that, NewsArticle on each news item and Event on each event. Only what the API has is declared:
 * without a photo, «image» is the generated card (RAD-83), and events have no «organizer» because who organises them isn't stored.
 */
import type { EventEntry, NewsEntry, Radio } from './api';
import { isoTimes } from './calendar';
import { iso } from './format';
import { imageUrl, shareImageUrl, type Image } from './image';

export type JsonLd = { '@type': string; [property: string]: unknown };

const stationId = (site: URL) => new URL('/#radio', site).href;

/** The photo's or, without a photo, the generated card (RAD-83) */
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

/** Publication (the scheduled time if it has one; otherwise, the news item's date) and last change, never earlier */
export function newsDates({ publishAt, date, updated }: NewsEntry['data']) {
  const published = publishAt ? new Date(publishAt) : date;
  return { published, modified: new Date(Math.max(published.getTime(), Date.parse(updated))) };
}

export function newsData({ id, data }: NewsEntry, radio: Radio, site: URL, card?: string): JsonLd {
  const url = new URL(`/noticias/${id}/`, site).href;
  const { published, modified } = newsDates(data);
  const station = { '@type': 'RadioStation', '@id': stationId(site), name: radio.name, url: new URL('/', site).href };
  // «Redacción» or the station itself are not a person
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
    // The original, if it comes from another outlet (RAD-81)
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
    // The place is free text in the panel; the events are in the Canary Islands
    location: {
      '@type': 'Place',
      name: data.place,
      address: { '@type': 'PostalAddress', streetAddress: data.place, addressRegion: 'Canarias', addressCountry: 'ES' },
    },
  };
}

/** For embedding in <script>: without «<», a text from the panel can't close the tag */
export const serializeJsonLd = (items: JsonLd[]) =>
  JSON.stringify({ '@context': 'https://schema.org', '@graph': items }).replace(/</g, '\\u003c');
