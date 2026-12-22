// Copia de minimafm-api/api/src/contract: no se edita aquí, se actualiza con «npm run contract» en minimafm-api.
/*
 * Closed lists shared by the API, the panel and the website: categories, networks, icons, roles…
 * No dependencies, so they can also be used in the browser. Part of the contract (see README.md).
 */

export const roles = ['admin', 'editor'] as const;

/** Social networks and audio platforms that can be linked from the website */
export const socialNetworks = ['facebook', 'instagram', 'youtube', 'tiktok', 'x', 'threads', 'bluesky', 'spotify', 'ivoox', 'apple-podcasts', 'soundcloud', 'twitch'] as const;
export type SocialNetwork = (typeof socialNetworks)[number];

/** Visible name of each network */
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

/** Categories: the value the API stores and, in categoryNames, the name shown in the panel and on the website */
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

/** Visible name of a category (the value itself if unknown) */
export const categoryName = (value: string): string => (categoryNames as Record<string, string>)[value] ?? value;
export const formatIcons = ['shopping-basket', 'mic', 'message-circle', 'party-popper'] as const;

/** Widths each uploaded image is stored at (/media/{id}-{width}.webp) */
export const imageWidths = [480, 960, 1600] as const;
