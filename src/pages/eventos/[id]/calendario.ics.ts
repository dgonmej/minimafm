// Archivo de calendario de un evento (/eventos/<id>/calendario.ics, RAD-14): Apple, Outlook y casi todos
import type { APIContext } from 'astro';
import { getEvento, getRadio } from '../../../lib/api';
import { ics } from '../../../lib/calendar';
import { iso } from '../../../lib/format';

export async function GET({ params, site }: APIContext) {
  const [evento, radio] = await Promise.all([getEvento(params.id!), getRadio()]);
  if (!evento) return new Response('No existe ese evento', { status: 404 });
  const { titulo, fecha, hora, lugar, resumen } = evento.data;
  const url = new URL(`/eventos/${evento.id}/`, site).href;
  const cuerpo = ics({ id: evento.id, titulo, dia: iso(fecha), hora, lugar, resumen, url }, radio.nombre);
  return new Response(cuerpo, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${evento.id}.ics"`,
      'Cache-Control': 'public, max-age=300',
    },
  });
}
