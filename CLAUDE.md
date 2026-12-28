# minimafm

Web de Mínima FM 97.9. Astro en modo servidor, lee de `minimafm-api`. Detalle en `README.md`.

- Local: con la API en marcha, `npm run dev` (:4321, API en http://localhost:3000).
- Comprobar: `npm run check`, `npm run build`, `npm run test:e2e` (por defecto contra http://localhost:8080; otra con `WEB_URL`). Los de comentarios arrancan la web compilada, así que antes hace falta el `build`.
- Identidad propia, distinta de la familia dgonmej (manual en `brand/minimafm/`).
- Despliegue: botón «Deploy» de Actions, con confirmación de Diego (skill `deploy`); no se despliega sola al fusionar.
