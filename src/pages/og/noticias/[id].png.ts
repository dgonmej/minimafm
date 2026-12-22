// Card for sharing (RAD-83): the sharing image of published content that has no photo. See src/lib/card.ts
import type { APIContext } from 'astro';
import { getNewsItem } from '../../../lib/api';
import { newsCard, cardResponse } from '../../../lib/card';

export const GET = ({ params }: APIContext) =>
  cardResponse(async () => {
    const entry = await getNewsItem(params.id!);
    return entry && newsCard(entry);
  });
