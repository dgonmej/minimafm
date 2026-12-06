import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import { request } from 'node:http';

/*
 * La web se genera en el servidor en cada visita, con los datos de la API de Minima FM
 * (API_URL, por defecto http://localhost:3000). Asi lo publicado en el panel sale al momento.
 * SITE: direccion publica de la web (para enlaces canonicos y redes sociales).
 */
export default defineConfig({
  site: process.env.SITE ?? 'http://localhost:8080',
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  // /legal/ no tiene página propia (DG-68): lleva al aviso legal
  redirects: { '/legal': '/legal/aviso-legal/' },
  security: { checkOrigin: true },
  // Solo al desarrollar: el formulario de «Anúnciate» envía a /api/mensajes (RAD-21), que en el servidor
  // es la API en el mismo dominio (nginx); aquí se reenvía a la API local
  vite: { plugins: [devApiProxy()] },
});

/** Reenvía /api/* a la API local mientras se desarrolla (en producción lo hace nginx) */
function devApiProxy() {
  const target = (process.env.API_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  return {
    name: 'minimafm-dev-api-proxy',
    apply: 'serve',
    enforce: 'post',
    // Delante de todo, y después de que Astro ponga los suyos: si no, su comprobación de la barra final
    // (trailingSlash) respondería 404
    configureServer: (server) => () => {
      server.middlewares.stack.unshift({
        route: '/api',
        // Con la cabecera Host original, como hace nginx: la API ve la petición como del mismo origen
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
