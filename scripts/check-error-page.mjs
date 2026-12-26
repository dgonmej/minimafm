/*
 * Checks the contact details of the error page (src/error-page/500.html). It is self-contained and cannot read the
 * API, so they are written by hand and it is easy to forget them (RAD-86).
 *   npm run check:error-page      (also part of «npm run check»)
 * Fails if there is placeholder data left or a link does not match its text. If the page differs from what the panel
 * has published, it only warns: a change in the panel must not block the pull requests.
 */
import { readFileSync } from 'node:fs';

const API = process.env.ERROR_PAGE_API ?? 'https://minimafm.com';
const file = 'src/error-page/500.html';
const html = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/data:[^"]+/g, '');
const digits = (text) => text.replace(/\D/g, '');
/** First group of the pattern, or an empty text */
const find = (pattern) => html.match(pattern)?.[1].trim() ?? '';
/** Address and visible text of the link that starts with that */
const link = (start) => {
  const [, href = '', content = ''] = html.match(new RegExp(`<a href="${start}([^"]*)"[^>]*>([\\s\\S]*?)</a>`)) ?? [];
  return { href, text: content.replace(/<[^>]+>/g, '').trim() };
};

const phone = link('tel:');
const whatsapp = link('https://wa\\.me/');
const email = link('mailto:');
const stream = find(/var STREAM = '([^']*)'/);

const errors = [];
const placeholder = html.match(/[\w.@-]*\bexample\b|\b(?:34)?\d{3} ?000 ?000\b|datos de prueba/i);
if (placeholder) errors.push(`queda un dato de prueba: «${placeholder[0]}»`);
if (!phone.href || digits(phone.text) !== digits(phone.href)) errors.push('el enlace del teléfono no coincide con su texto');
if (!whatsapp.href || `34${digits(whatsapp.text)}` !== whatsapp.href) errors.push('el enlace de WhatsApp no coincide con su texto');
if (!email.href || email.text !== email.href) errors.push('el enlace del correo no coincide con su texto');
if (!stream) errors.push('no se encuentra la dirección del directo');
for (const error of errors) console.error(`${file}: ${error}`);
if (errors.length) process.exit(1);

const warn = (text) => console.warn(process.env.GITHUB_ACTIONS ? `::warning file=${file}::${text}` : `Aviso: ${text}`);
try {
  const res = await fetch(`${API}/api/radio`, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`respuesta ${res.status}`);
  const radio = await res.json();
  const pairs = [
    ['teléfono', digits(phone.href), digits(radio.phone)],
    ['WhatsApp', digits(whatsapp.text), digits(radio.whatsapp)],
    ['correo', email.href, radio.email],
    ['directo', stream, radio.stream],
  ];
  const different = pairs.filter(([, page, panel]) => page !== panel).map(([name]) => name);
  if (different.length) warn(`la página de error no coincide con el panel en: ${different.join(', ')}`);
  else console.log('Página de error: contacto y directo iguales que en el panel');
} catch (err) {
  warn(`no se ha podido comparar la página de error con el panel (${err.message})`);
}
