// Calendar file for an event (/eventos/<id>/calendario.ics, RAD-14): Apple, Outlook and almost all others
import type { APIContext } from 'astro';
import { getEvent, getRadio } from '../../../lib/api';
import { ics } from '../../../lib/calendar';
import { iso } from '../../../lib/format';

export async function GET({ params, site }: APIContext) {
  const [event, radio] = await Promise.all([getEvent(params.id!), getRadio()]);
  if (!event) return new Response('No existe ese evento', { status: 404 });
  const { title, date, hour, place, summary } = event.data;
  const url = new URL(`/eventos/${event.id}/`, site).href;
  const body = ics({ id: event.id, title: title, day: iso(date), time: hour, place: place, summary: summary, url }, radio.name);
  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${event.id}.ics"`,
      'Cache-Control': 'public, max-age=300',
    },
  });
}
