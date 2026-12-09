// Tarjeta para compartir (RAD-83): la imagen al compartir de lo publicado que no tiene foto. Ver src/lib/card.ts
import type { APIContext } from 'astro';
import { getNewsItem } from '../../../lib/api';
import { newsCard, renderCard } from '../../../lib/card';

export async function GET({ params }: APIContext) {
  const entry = await getNewsItem(params.id!);
  if (!entry) return new Response('No encontrado', { status: 404 });
  const png = await renderCard(newsCard(entry));
  // La dirección lleva una huella de lo que se dibuja (?v=): si cambia el título, cambia la dirección
  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=604800' } });
}
