// Card for sharing (RAD-83): the sharing image of published content that has no photo. See src/lib/card.ts
import type { APIContext } from 'astro';
import { getEvent } from '../../../lib/api';
import { eventCard, cardResponse } from '../../../lib/card';

export const GET = ({ params }: APIContext) =>
  cardResponse(async () => {
    const entry = await getEvent(params.id!);
    return entry && eventCard(entry);
  });
