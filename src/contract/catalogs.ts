// Copia de minimafm-api/api/src/contract: no se edita aquí, se actualiza con «npm run contract» en minimafm-api.
/*
 * Listas cerradas que comparten la API, el panel y la web: categorías, redes, iconos, roles…
 * Sin dependencias, para poder usarse también en el navegador. Parte del contrato (ver README.md).
 */

export const roles = ['admin', 'editor'] as const;

/** Redes sociales y plataformas de audio que se pueden enlazar desde la web */
export const socialNetworks = ['facebook', 'instagram', 'youtube', 'tiktok', 'x', 'threads', 'bluesky', 'spotify', 'ivoox', 'apple-podcasts', 'soundcloud', 'twitch'] as const;
export type SocialNetwork = (typeof socialNetworks)[number];

/** Nombre visible de cada red */
export const networkNames = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  x: 'X',
  threads: 'Threads',
  bluesky: 'Bluesky',
  spotify: 'Spotify',
  ivoox: 'iVoox',
  'apple-podcasts': 'Apple Podcasts',
  soundcloud: 'SoundCloud',
  twitch: 'Twitch',
} as const satisfies Record<SocialNetwork, string>;

/** Categorías: el valor que guarda la API y, en categoryNames, el nombre que se ve en el panel y en la web */
export const programCategories = ['current-affairs', 'music', 'sports', 'tradition', 'community'] as const;
export const eventCategories = ['festivities', 'music', 'market', 'nature', 'charity', 'culture', 'sports', 'workshops', 'religion'] as const;
export const newsCategories = ['station', 'town', 'sports', 'culture', 'solidarity'] as const;
export type Category = (typeof programCategories)[number] | (typeof eventCategories)[number] | (typeof newsCategories)[number];

export const categoryNames = {
  'current-affairs': 'Actualidad',
  music: 'Música',
  sports: 'Deportes',
  tradition: 'Tradición',
  community: 'Comunidad',
  festivities: 'Fiestas',
  market: 'Mercado',
  nature: 'Naturaleza',
  charity: 'Solidario',
  culture: 'Cultura',
  workshops: 'Talleres',
  religion: 'Religión',
  station: 'La radio',
  town: 'Municipio',
  solidarity: 'Solidaridad',
} as const satisfies Record<Category, string>;

/** Nombre visible de una categoría (el propio valor si no se conoce) */
export const categoryName = (value: string): string => (categoryNames as Record<string, string>)[value] ?? value;
export const formatIcons = ['shopping-basket', 'mic', 'message-circle', 'party-popper'] as const;

/** Anchos en los que se guarda cada imagen subida (/media/{id}-{ancho}.webp) */
export const imageWidths = [480, 960, 1600] as const;
