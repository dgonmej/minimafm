// Archivo de calendario de un evento (/eventos/<id>/calendario.ics, RAD-14): Apple, Outlook y casi todos
import type { APIContext } from 'astro';
import { getEvent, getRadio } from '../../../lib/api';
import { ics } from '../../../lib/calendar';
import { iso } from '../../../lib/format';

export async function GET({ params, site }: APIContext) {
  const [event, radio] = await Promise.all([getEvent(params.id!), getRadio()]);
  if (!event) return new Response('No existe ese evento', { status: 404 });
  const { titulo, fecha, hora, lugar, resumen } = event.data;
  const url = new URL(`/eventos/${event.id}/`, site).href;
  const body = ics({ id: event.id, title: titulo, day: iso(fecha), time: hora, place: lugar, summary: resumen, url }, radio.nombre);
  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${event.id}.ics"`,
      'Cache-Control': 'public, max-age=300',
    },
  });
}
