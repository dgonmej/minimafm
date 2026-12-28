/*
 * Comments on the news (RAD-85). They need states that only the panel can create, so the built website
 * (npm run build) is started here against a fake API that answers the comments and gets the rest from the real one.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

const REAL = process.env.WEB_URL ?? 'http://localhost:8080';
type Reply = { status: number; body: unknown };
type Received = { id: string; forwarded?: string; body: Record<string, unknown> };
const lists = new Map<string, Record<string, unknown>>();
const received: Received[] = [];
let answer: Reply = { status: 201, body: { ok: true } };
let api: Server;
let web: ChildProcess;
let site: string;
let count = 0;

const comment = (n: number, extra = {}) => ({ id: n, name: `Vecina ${n}`, text: `Comentario ${n}`, created: '2026-12-20T10:00:00.000Z', replies: [], ...extra });
/** A news item of its own for each test, since the website keeps the answers for a few seconds */
const news = (list: Record<string, unknown>) => {
  const id = `e2e-${++count}`;
  lists.set(id, { open: true, items: [], total: 0, page: 1, perPage: 20, ...list });
  return { id, path: `${site}/noticias/${id}/` };
};

test.beforeAll(async ({ request }) => {
  expect(existsSync('dist/server/entry.mjs'), 'Build the website first: npm run build').toBeTruthy();
  const [sample] = await (await request.get(`${REAL}/api/news?limit=1`)).json();
  api = createServer(async (req, res) => {
    const url = new URL(req.url!, 'http://api');
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const reported = url.pathname.match(/^\/api\/news\/(e2e-\d+)\/comments\/(\d+)\/report$/);
    if (reported && req.method === 'POST') {
      received.push({ id: reported[1], forwarded: req.headers['x-forwarded-for'] as string, body: { report: reported[2] } });
      // As the API does: the comment is no longer in the list
      if ((answer.body as { reviewed?: boolean }).reviewed === false) lists.set(reported[1], { ...lists.get(reported[1])!, items: [], total: 0 });
      return send(answer.status, answer.body);
    }
    const [, id, comments] = url.pathname.match(/^\/api\/news\/(e2e-\d+)(\/comments)?$/) ?? [];
    if (id && !comments) return send(200, { ...sample, id });
    if (id && req.method === 'POST') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      received.push({ id, forwarded: req.headers['x-forwarded-for'] as string, body: JSON.parse(raw) });
      return send(answer.status, answer.body);
    }
    if (id) {
      const page = Number(url.searchParams.get('page') ?? 1);
      const list = lists.get(id)! as { items: unknown[]; perPage: number };
      return send(200, { ...list, page, items: list.items.slice((page - 1) * list.perPage, page * list.perPage) });
    }
    const real = await fetch(`${REAL}${req.url}`);
    send(real.status, await real.json().catch(() => null));
  });
  await new Promise<void>((done) => api.listen(0, '127.0.0.1', done));
  // A free port for the website
  const probe = createServer();
  await new Promise<void>((done) => probe.listen(0, '127.0.0.1', done));
  const { port } = probe.address() as AddressInfo;
  await new Promise((done) => probe.close(done));
  site = `http://127.0.0.1:${port}`;
  web = spawn('node', ['dist/server/entry.mjs'], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), API_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}` },
    stdio: 'ignore',
  });
  await expect.poll(() => fetch(`${site}/noticias/rss.xml`).then((r) => r.status, () => 0), { timeout: 15_000 }).not.toBe(0);
});

test.afterAll(async () => {
  web?.kill();
  api?.closeAllConnections();
  api?.close();
});

test.beforeEach(() => {
  received.length = 0;
  answer = { status: 201, body: { ok: true } };
});

/** With JavaScript the browser writes to /api, which nginx sends to the API: here, to the fake one */
const routeApi = (page: Page) =>
  page.route('**/api/news/*/comments', async (route) => {
    const res = await fetch(`http://127.0.0.1:${(api.address() as AddressInfo).port}${new URL(route.request().url()).pathname}`, { method: 'POST', body: route.request().postData() });
    await route.fulfill({ status: res.status, contentType: 'application/json', body: await res.text() });
  });

test('shows the comments as plain text, with the replies, the number and the pages', async ({ page }) => {
  const items = Array.from({ length: 21 }, (_, i) => comment(i + 1));
  items[0] = comment(1, { text: '<b>Hola</b>\nhttps://ejemplo.com', replies: [{ id: 99, name: 'Mínima FM', text: 'Gracias', created: '2026-12-20T11:00:00.000Z' }] });
  const { path } = news({ items, total: 21 });
  await page.goto(path);
  const section = page.locator('#comentarios');
  await expect(page.getByRole('link', { name: '21 comentarios' })).toHaveAttribute('href', '#comentarios');
  await expect(section.getByText('<b>Hola</b>')).toBeVisible();
  await expect(section.locator('.text a, .text b')).toHaveCount(0);
  await expect(section.getByRole('article', { name: 'Respuesta de Mínima FM a Vecina 1', exact: true })).toContainText('Gracias');
  await page.goto(`${path}?comentarios=2`);
  await expect(section.locator('li > article')).toHaveCount(1);
  await expect(section).toContainText('Comentario 21');
  await page.goto(`${path}?comentarios=900`);
  await expect(section).toContainText('Comentario 1');
});

test('closed: without comments nothing is shown, and with them there is no form', async ({ page }) => {
  await page.goto(news({ open: false }).path);
  await expect(page.locator('article').first()).toBeVisible();
  await expect(page.locator('#comentarios, .comments-link')).toHaveCount(0);
  await page.goto(news({ open: false, items: [comment(1)], total: 1 }).path);
  await expect(page.getByRole('link', { name: '1 comentario' })).toBeVisible();
  await expect(page.getByText('Los comentarios de esta noticia están cerrados.')).toBeVisible();
  await expect(page.locator('#comentar')).toHaveCount(0);
});

test('with JavaScript it is checked, sent and another can be written', async ({ page }) => {
  await routeApi(page);
  const { id, path } = news({});
  await page.goto(path);
  await expect(page.getByText('Todavía no hay comentarios.')).toBeVisible();
  const send = page.getByRole('button', { name: 'Enviar comentario' });
  await expect(send).toHaveCount(1);
  await send.click();
  await expect(page.getByText('Escribe tu nombre.')).toBeVisible();
  await expect(page.getByText('Escribe tu comentario.')).toBeVisible();
  expect(received).toEqual([]);

  await page.getByRole('textbox', { name: 'Tu nombre' }).fill('Ana');
  await page.getByRole('textbox', { name: 'Correo' }).fill('ana@');
  await page.getByRole('textbox', { name: 'Comentario' }).fill('Muy bien');
  await send.click();
  await expect(page.getByText('Revisa el correo')).toBeVisible();
  await page.getByRole('textbox', { name: 'Correo' }).fill('ana@e2e.example');

  answer = { status: 429, body: { error: 'x' } };
  await send.click();
  await expect(page.getByRole('alert')).toContainText('Espera unos minutos');
  answer = { status: 201, body: { ok: true } };
  await send.click();
  await expect(page.getByText('Gracias por tu comentario')).toBeVisible();
  expect(received.at(-1)).toMatchObject({ id, body: { name: 'Ana', email: 'ana@e2e.example', text: 'Muy bien', web: '' } });
  expect(received.at(-1)!.body.start).toEqual(expect.any(Number));

  await page.getByRole('link', { name: 'Escribir otro' }).click();
  await expect(page.getByRole('textbox', { name: 'Comentario' })).toBeFocused();
  await expect(page.getByRole('textbox', { name: 'Comentario' })).toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'Tu nombre' })).toHaveValue('Ana');
});

test('without JavaScript it is sent too, and an error keeps what was written', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, extraHTTPHeaders: { 'x-forwarded-for': '203.0.113.7' } });
  const page = await context.newPage();
  const { id, path } = news({});
  await page.goto(path);
  await page.getByLabel('Tu nombre').fill('Ana');
  await page.getByLabel('Comentario', { exact: true }).fill('Primera línea\nSegunda');
  answer = { status: 400, body: { error: 'x', fields: { text: 'Demasiado largo.' } } };
  const refused = page.waitForResponse((r) => r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Enviar comentario' }).click();
  expect((await refused).status()).toBe(400);
  await expect(page.getByText('Demasiado largo.')).toBeVisible();
  await expect(page.getByLabel('Tu nombre')).toHaveValue('Ana');
  await expect(page.getByLabel('Comentario', { exact: true })).toHaveValue(/Primera línea\s+Segunda/);

  // The API fails: the page is still the news item, with the text
  answer = { status: 500, body: { error: 'x' } };
  await page.getByRole('button', { name: 'Enviar comentario' }).click();
  await expect(page.getByRole('alert')).toContainText('No se ha podido enviar');
  await expect(page.getByLabel('Tu nombre')).toHaveValue('Ana');

  answer = { status: 201, body: { ok: true } };
  await page.getByRole('button', { name: 'Enviar comentario' }).click();
  await expect(page).toHaveURL(/\?comentario=enviado#comentar$/);
  await expect(page.getByText('Gracias por tu comentario')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar comentario' })).toHaveCount(0);
  expect(received.at(-1)).toMatchObject({ id, forwarded: '203.0.113.7', body: { name: 'Ana', text: 'Primera línea\nSegunda', web: '' } });
  // The time the form was opened is kept between attempts
  expect(new Set(received.map((r) => r.body.start)).size).toBe(1);
  await page.getByRole('link', { name: 'Escribir otro' }).click();
  await expect(page.getByLabel('Tu nombre')).toBeVisible();
  await context.close();
});

for (const javaScriptEnabled of [true, false])
  test(`a comment is reported ${javaScriptEnabled ? 'with' : 'without'} JavaScript`, async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled, extraHTTPHeaders: { 'x-forwarded-for': '203.0.113.7' } });
    const page = await context.newPage();
    const { id, path } = news({ open: false, items: [comment(7)], total: 1 });
    const report = async () => {
      await page.getByText('Denunciar', { exact: true }).click();
      await page.getByRole('button', { name: 'Denunciar comentario' }).click();
    };
    await page.goto(path);
    answer = { status: 200, body: { ok: true, reviewed: true } };
    await report();
    await expect(page.getByText('Ya habíamos revisado ese comentario')).toBeInViewport();
    answer = { status: 500, body: {} };
    await report();
    await expect(page.getByText('No se ha podido enviar la denuncia')).toBeInViewport();
    answer = { status: 200, body: { ok: true, reviewed: false } };
    await report();
    await expect(page.getByText('Gracias por avisar')).toBeInViewport();
    expect((await fetch(`${path}?denuncia=recibida`)).headers.get('cache-control')).toContain('no-store');
    if (javaScriptEnabled) {
      // The player, fixed at the bottom, does not cover it
      const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
      await expect.poll(async () => (await box('#report-notice')).y + (await box('#report-notice')).height < (await box('.player')).y).toBe(true);
    }
    await expect(page.getByText('Comentario 7')).toHaveCount(0);
    expect(received.map((r) => [r.id, r.forwarded, r.body.report])).toEqual(Array(3).fill([id, '203.0.113.7', '7']));
    await context.close();
  });

test('the form says the rules, the minimum age and how to have a comment deleted', async ({ page }) => {
  await page.goto(news({}).path);
  await expect(page.getByText('al menos 14 años')).toBeVisible();
  await page.getByText('Normas de participación').click();
  await expect(page.getByText('Habla con respeto')).toBeVisible();
  await expect(page.locator('.rules a')).toHaveAttribute('href', /^mailto:.+@/);
});

test('a form from another website is not accepted', async () => {
  const { path } = news({});
  const post = (origin: string) => fetch(path, { method: 'POST', redirect: 'manual', headers: { origin, 'content-type': 'application/x-www-form-urlencoded' }, body: 'name=Ana&text=Hola&start=1' });
  expect((await post('https://otra.example')).status).toBe(403);
  expect((await post('null')).status).toBe(403);
  expect(received).toEqual([]);
  expect((await post(site)).status).toBe(303);
});
