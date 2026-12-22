// Sitemap with the fixed pages and the content published in the API (programmes, news, events and legal pages)
import { getEvents, getNews, getPages, getPrograms } from '../lib/api';
import { SECTIONS } from '../lib/news';

const staticRoutes = ['/', '/programas/', '/horarios/', '/eventos/', '/eventos/pasados/', '/noticias/', '/la-radio/', '/anunciate/', ...SECTIONS.map((s) => `/noticias/seccion/${s.slug}/`)];
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export async function GET({ site }: { site: URL }) {
  const [programs, news, events, pages] = await Promise.all([getPrograms(), getNews(), getEvents(), getPages()]);
  const urls: { path: string; date?: string }[] = [
    ...staticRoutes.map((path) => ({ path })),
    ...programs.map((p) => ({ path: `/programas/${p.id}/` })),
    ...news.map((n) => ({ path: `/noticias/${n.id}/`, date: isoDay(n.data.date) })),
    ...events.map((e) => ({ path: `/eventos/${e.id}/` })),
    ...pages.map((p) => ({ path: `/legal/${p.id}/`, date: isoDay(p.data.updated) })),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${new URL(u.path, site).href}</loc>${u.date ? `<lastmod>${u.date}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
