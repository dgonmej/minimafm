// Tarjeta para compartir (RAD-83): la imagen al compartir de lo publicado que no tiene foto. Ver src/lib/card.ts
import type { APIContext } from 'astro';
import { getEvent } from '../../../lib/api';
import { eventCard, cardResponse } from '../../../lib/card';

export const GET = ({ params }: APIContext) =>
  cardResponse(async () => {
    const entry = await getEvent(params.id!);
    return entry && eventCard(entry);
  });
