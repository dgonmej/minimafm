/*
 * Every page of the website loads with data from the API, with no console errors and no horizontal
 * overflow, on mobile, tablet and desktop, in light and dark (RAD-47).
 */
import { expect, test, type Page } from '@playwright/test';

const WIDTHS = [320, 375, 768, 1280];
const THEMES = ['light', 'dark'] as const;

/** One published item of each type, to test the detail pages */
async function firstId(request: import('@playwright/test').APIRequestContext, type: string) {
  const res = await request.get(`/api/${type}?limit=1`);
  expect(res.ok(), `The API does not respond at /api/${type}`).toBeTruthy();
  const [row] = await res.json();
  expect(row, `No published ${type} to test`).toBeTruthy();
  return row.id as string;
}

/** How far the page overflows horizontally (0 if not at all) and the element to blame, for the error message */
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
    test(`every page at ${width} px in ${theme}`, async ({ page }) => {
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
        expect(excess, `${route} overflows by ${excess} px because of ${culprit}`).toBe(0);
      }
      expect(errors).toEqual([]);
    });

test('an address that does not exist gives the 404 page', async ({ page }) => {
  const res = await page.goto('/no-existe-esta-pagina/');
  expect(res?.status()).toBe(404);
  await expect(page.locator('main')).toBeVisible();
});

test('the overflow check detects one added on purpose', async ({ page }) => {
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

test('without a photo, events and news are shared with their own card (RAD-83)', async ({ page, request }) => {
  for (const [type, path] of [['events', 'eventos'], ['news', 'noticias']]) {
    const res = await request.get(`/api/${type}?limit=50`);
    const item = (await res.json()).find((r: { image: unknown }) => !r.image);
    if (!item) continue;
    await page.goto(`/${path}/${item.id}/`);
    const og = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(og, `og:image of /${path}/${item.id}/`).toMatch(new RegExp(`/og/${path}/${item.id}\\.png\\?v=[0-9a-f]{10}$`));
    const image = await request.get(new URL(og!).pathname + new URL(og!).search);
    expect(image.headers()['content-type']).toBe('image/png');
    // Width and height, from the PNG header
    const png = await image.body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    const data = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
    expect(JSON.stringify(data)).toContain(`/og/${path}/${item.id}.png`);
  }
  expect((await request.get('/og/noticias/no-existe.png')).status()).toBe(404);
});

test('in the news header, «Compartir» sits apart from the byline (RAD-110)', async ({ page, request }) => {
  const newsItem = await firstId(request, 'news');
  for (const width of [320, 375, 660, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/noticias/${newsItem}/`);
    const byline = (await page.locator('.byline').boundingBox())!;
    const author = (await page.locator('.byline-author').boundingBox())!;
    const share = (await page.locator('.byline-share').boundingBox())!;
    expect(share.x + share.width, `right edge at ${width} px`).toBeCloseTo(byline.x + byline.width, 0);
    const beside = share.x >= author.x + author.width + 12;
    const below = share.y >= author.y + author.height + 12;
    expect(beside || below, `gap at ${width} px`).toBe(true);
  }
});
