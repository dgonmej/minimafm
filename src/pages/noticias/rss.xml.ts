// Feed RSS de noticias (/noticias/rss.xml): las 30 más recientes, para lectores de feeds y agregadores
import { getNews, getRadio } from '../../lib/api';

const escapeXml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);

export async function GET({ site }: { site: URL }) {
  const [news, radio] = await Promise.all([getNews(), getRadio()]);
  const recent = news.sort((a, b) => b.data.fecha.getTime() - a.data.fecha.getTime()).slice(0, 30);
  const web = new URL('/noticias/', site).href;
  const items = recent
    .map((n) => {
      const url = new URL(`/noticias/${n.id}/`, site).href;
      return `    <item>
      <title>${escapeXml(n.data.titulo)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <description>${escapeXml(n.data.resumen)}</description>
      <category>${escapeXml(n.data.categoria)}</category>
      <dc:creator>${escapeXml(n.data.autor)}</dc:creator>
      <pubDate>${n.data.fecha.toUTCString()}</pubDate>
    </item>`;
    })
    .join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Noticias de ${escapeXml(radio.nombre)} ${escapeXml(radio.frecuencia)}</title>
    <link>${web}</link>
    <description>${escapeXml(`Las noticias de ${radio.nombre} y de la actualidad del ${radio.zona}.`)}</description>
    <language>es-ES</language>
    <atom:link href="${new URL('/noticias/rss.xml', site).href}" rel="self" type="application/rss+xml" />
${recent[0] ? `    <lastBuildDate>${recent[0].data.fecha.toUTCString()}</lastBuildDate>\n` : ''}${items}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=900' } });
}
