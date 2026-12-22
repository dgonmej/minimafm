/*
 * Cada página de la web carga con datos de la API, sin errores en la consola y sin desbordar a lo
 * ancho, en móvil, tableta y escritorio, en claro y en oscuro (RAD-47).
 */
import { expect, test, type Page } from '@playwright/test';

const WIDTHS = [320, 375, 768, 1280];
const THEMES = ['light', 'dark'] as const;

/** Un elemento publicado de cada tipo, para probar las páginas de detalle */
async function firstId(request: import('@playwright/test').APIRequestContext, type: string) {
  const res = await request.get(`/api/${type}?limit=1`);
  expect(res.ok(), `La API no responde en /api/${type}`).toBeTruthy();
  const [row] = await res.json();
  expect(row, `No hay ${type} publicados para probar`).toBeTruthy();
  return row.id as string;
}

/** Lo que sobresale a lo ancho (0 si nada) y el elemento responsable, para el mensaje de error */
async function overflow(page: Page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const excess = document.documentElement.scrollWidth - width;
    if (excess <= 0) return { excess: 0, culprit: '' };
    const culprit = [...document.querySelectorAll('body *')].find((el) => el.getBoundingClientRect().right > width + 1);
    const describe = (el: Element) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList.length ? `.${[...el.classList].join('.')}` : ''}`;
    return { excess, culprit: culprit ? describe(culprit) : '' };
  });
}

let pages: string[] = [];
test.beforeAll(async ({ request }) => {
  const [program, event, newsItem, legal] = await Promise.all(['programs', 'events', 'news', 'pages'].map((t) => firstId(request, t)));
  pages = ['/', '/programas/', `/programas/${program}/`, '/horarios/', '/noticias/', `/noticias/${newsItem}/`, '/eventos/', `/eventos/${event}/`, '/la-radio/', '/anunciate/', `/legal/${legal}/`];
});

for (const theme of THEMES)
  for (const width of WIDTHS)
    test(`todas las páginas a ${width} px en ${theme === 'light' ? 'claro' : 'oscuro'}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.setViewportSize({ width, height: 800 });
      const errors: string[] = [];
      page.on('console', (m) => m.type() === 'error' && errors.push(`${page.url()}: ${m.text()}`));
      page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`));

      for (const route of pages) {
        const res = await page.goto(route);
        expect(res?.status(), route).toBe(200);
        await expect(page.locator('main')).toBeVisible();
        const { excess, culprit } = await overflow(page);
        expect(excess, `${route} desborda ${excess} px por ${culprit}`).toBe(0);
      }
      expect(errors).toEqual([]);
    });

test('una dirección que no existe da la página 404', async ({ page }) => {
  const res = await page.goto('/no-existe-esta-pagina/');
  expect(res?.status()).toBe(404);
  await expect(page.locator('main')).toBeVisible();
});

test('la comprobación de desbordes detecta uno puesto a propósito', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/');
  expect((await overflow(page)).excess).toBe(0);
  await page.evaluate(() => {
    const wide = document.createElement('div');
    wide.id = 'too-wide';
    wide.style.width = '600px';
    wide.style.height = '1px';
    document.querySelector('main')!.append(wide);
  });
  const { excess, culprit } = await overflow(page);
  expect(excess).toBeGreaterThan(0);
  expect(culprit).toContain('too-wide');
});

test('sin foto, eventos y noticias se comparten con su propia tarjeta (RAD-83)', async ({ page, request }) => {
  for (const [type, path] of [['events', 'eventos'], ['news', 'noticias']]) {
    const res = await request.get(`/api/${type}?limit=50`);
    const item = (await res.json()).find((r: { image: unknown }) => !r.image);
    if (!item) continue;
    await page.goto(`/${path}/${item.id}/`);
    const og = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(og, `og:image de /${path}/${item.id}/`).toMatch(new RegExp(`/og/${path}/${item.id}\\.png\\?v=[0-9a-f]{10}$`));
    const image = await request.get(new URL(og!).pathname + new URL(og!).search);
    expect(image.headers()['content-type']).toBe('image/png');
    // Ancho y alto, de la cabecera del PNG
    const png = await image.body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    const data = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
    expect(JSON.stringify(data)).toContain(`/og/${path}/${item.id}.png`);
  }
  expect((await request.get('/og/noticias/no-existe.png')).status()).toBe(404);
});
