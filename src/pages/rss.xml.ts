// /rss.xml, where many readers look for the feed, leads to the news one (RAD-77). It isn't in astro.config.mjs's
// «redirects» because with trailingSlash: 'always' it would give 404
import type { APIContext } from 'astro';

export const GET = ({ redirect }: APIContext) => redirect('/noticias/rss.xml', 301);
