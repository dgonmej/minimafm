/*
 * Requests that send data are only accepted from the website itself. It replaces Astro's own check
 * (security.checkOrigin), which compares the whole origin: behind the two nginx the website sees http and no
 * port, so it would reject the forms of https://minimafm.com. Browsers always send Origin with a POST.
 */
import { defineMiddleware } from 'astro:middleware';

const hostname = (address: string) => {
  try {
    return new URL(address).hostname;
  } catch {
    return null;
  }
};

export const onRequest = defineMiddleware(({ request }, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next();
  const origin = request.headers.get('origin');
  const host = hostname(`http://${request.headers.get('host')}`);
  if (origin && (!host || hostname(origin) !== host)) return new Response('Origen no permitido', { status: 403 });
  return next();
});
