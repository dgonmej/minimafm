// /rss.xml, donde muchos lectores buscan el feed, lleva al de noticias (RAD-77). No va en «redirects» de
// astro.config.mjs porque con trailingSlash: 'always' daría 404
import type { APIContext } from 'astro';

export const GET = ({ redirect }: APIContext) => redirect('/noticias/rss.xml', 301);
