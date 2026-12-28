import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import { request } from 'node:http';

/*
 * The website is rendered on the server on every visit, with data from the Mínima FM API
 * (API_URL, by default http://localhost:3000), so whatever is published in the panel shows at once.
 * SITE: public address of the website (for canonical links and social networks).
 */
export default defineConfig({
  site: process.env.SITE ?? 'http://localhost:8080',
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  trailingSlash: 'always',
  // CSS inside each page (about 5 KB compressed): it does not hold back the first paint on mobile (RAD-98)
  build: { inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
  // /legal/ has no page of its own (DG-68): it leads to the legal notice
  redirects: { '/legal': '/legal/aviso-legal/' },
  // The origin of the forms is checked in src/middleware.ts, which knows the website is behind nginx
  security: { checkOrigin: false },
  // Development only: the «Anúnciate» form posts to /api/messages (RAD-21), which on the server
  // is the API on the same domain (nginx); here it is proxied to the local API
  vite: { plugins: [devApiProxy()] },
});

/** Proxies /api/* to the local API during development (in production nginx does it) */
function devApiProxy() {
  const target = (process.env.API_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  return {
    name: 'minimafm-dev-api-proxy',
    apply: 'serve',
    enforce: 'post',
    // In front of everything, and after Astro adds its own: otherwise its trailing slash check
    // (trailingSlash) would answer 404
    configureServer: (server) => () => {
      server.middlewares.stack.unshift({
        route: '/api',
        // With the original Host header, as nginx does: the API sees the request as same-origin
        handle: (req, res) => {
          const upstream = request(new URL(`/api${req.url}`, target), { method: req.method, headers: req.headers }, (answer) => {
            res.writeHead(answer.statusCode ?? 502, answer.headers);
            answer.pipe(res);
          });
          upstream.on('error', () => {
            res.statusCode = 502;
            res.end('No se puede conectar con la API local');
          });
          req.pipe(upstream);
        },
      });
    },
  };
}
