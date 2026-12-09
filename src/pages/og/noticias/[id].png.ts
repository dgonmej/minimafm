// Tarjeta para compartir (RAD-83): la imagen al compartir de lo publicado que no tiene foto. Ver src/lib/card.ts
import type { APIContext } from 'astro';
import { getNewsItem } from '../../../lib/api';
import { newsCard, cardResponse } from '../../../lib/card';

export const GET = ({ params }: APIContext) =>
  cardResponse(async () => {
    const entry = await getNewsItem(params.id!);
    return entry && newsCard(entry);
  });
