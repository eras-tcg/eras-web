import { Browser, BrowserContext, Page, expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { enterOffline, signIn } from '../fixtures';
import { AWS_ROOT, PWA_PORT, PwaServers, startPwaServers } from './pwa-server';

/**
 * The installed app's start screen ("Jugar" / "Jugar sin conexión") and its promise: nothing connects by itself. The
 * production build with a backend that sleeps (the AWS one), the internet always available.
 */
const BASE = `http://localhost:${PWA_PORT}`;
const SHOTS = process.env['E2E_SHOTS'] ?? join(__dirname, '../../test-results/pwa');

/** Every screen of the site (app.routes.ts) but the game's tables. What needs the server offers to connect. */
const WITH_A_COPY: [url: string, screen: string][] = [
  ['/home', 'home'],
  ['/play', 'play'],
  ['/library', 'library'],
  ['/social', 'social'],
  ['/cards', 'cards'],
  ['/cards/editions', 'card-editions'],
  ['/cards/collection', 'card-editions'],
  ['/my-decks', 'my-decks'],
  ['/deck/e2e-own-deck', 'deck-view'],
  ['/deck-builder', 'deck-builder'],
  ['/deck-builder?id=e2e-own-deck', 'deck-builder'],
  ['/profile', 'profile'],
  ['/ruling', 'ruling'],
];
const NEEDS_THE_SERVER = ['/missions', '/editions', '/editions/E1', '/booster-result', '/profile/history', '/public-decks', '/tierlist', '/ranking', '/simulator', '/simulator/abc', '/admin', '/users-manager', '/activity-log', '/roles', '/permissions', '/card-ref', '/games-manager', '/card-editor', '/card-meta'];
const PERMISSIONS = ['manage_users', 'manage_roles', 'manage_permissions', 'manage_cards', 'manage_decks', 'manage_home', 'manage_editions'];

test.setTimeout(150_000);

let servers: PwaServers | null = null;
test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));
test.beforeEach(async () => {
  servers = await startPwaServers({ root: AWS_ROOT, wakeAfterMs: 4000 });
});
test.afterEach(async () => {
  await servers?.close();
  servers = null;
});

async function app(browser: Browser, size = { width: 844, height: 390 }): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-CL' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query: string) =>
      query.includes('display-mode: standalone') ? ({ ...original(query), matches: true, media: query } as MediaQueryList) : original(query);
  });
  return { context, page };
}

/** Goes to a screen as a link inside the app does (no reload). */
async function open(page: Page, url: string): Promise<void> {
  await page.evaluate((to) => {
    history.pushState({}, '', to);
    window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, url);
}

test('«Jugar»: nada se pide hasta tocarlo; enciende el servidor, revisa la cuenta y entra, todo en la misma pantalla', async ({ browser }) => {
  const { context, page } = await app(browser);
  await signIn(page);
  await page.goto(`${BASE}/`);
  const play = page.getByRole('button', { name: 'Jugar', exact: true });
  await expect(play).toBeVisible();
  await expect(page.getByRole('button', { name: 'Jugar sin conexión' })).toBeVisible();
  await page.waitForTimeout(3000);
  expect(servers!.backendHits).toEqual([]);
  await page.screenshot({ path: join(SHOTS, 'inicio-horizontal.png') });

  await play.click();
  await expect(page.getByText('Encendiendo el servidor…')).toBeVisible({ timeout: 15_000 });
  // One progress, here: not the warm-up's screen too
  await expect(page.locator('eras-warmup-screen')).toHaveCount(0);
  await page.screenshot({ path: join(SHOTS, 'inicio-encendiendo.png') });
  await expect(page.locator('eras-start-page')).toHaveCount(0, { timeout: 30_000 });
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole('button', { name: /^Conectado/ })).toBeVisible();
  expect(servers!.backendHits).toContain('POST /wake');
  expect(servers!.backendHits).toContain('GET /api/cards/search');
  // A reload does not show it again in this visit
  await page.reload();
  await expect(page.getByRole('button', { name: /^Conectado/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('eras-start-page')).toHaveCount(0);
  await context.close();
});

test('sin cuenta: «Iniciar sesión» lleva al login; «Jugar sin conexión» explica qué hace falta, sin pedir nada', async ({ browser }) => {
  const { context, page } = await app(browser, { width: 390, height: 844 });
  await page.goto(`${BASE}/`);
  await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible();
  await page.screenshot({ path: join(SHOTS, 'inicio-vertical-sin-cuenta.png') });
  await page.getByRole('button', { name: 'Jugar sin conexión' }).click();
  await expect(page.getByText(/inicia sesión una vez en este dispositivo/)).toBeVisible();
  await page.screenshot({ path: join(SHOTS, 'inicio-vertical-sin-cuenta-aviso.png') });
  await page.waitForTimeout(1500);
  expect(servers!.backendHits).toEqual([]);

  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL(/\/login$/, { timeout: 30_000 });
  await expect(page.getByLabel('Usuario')).toBeVisible();
  await context.close();
});

test('si el servidor no enciende, «Jugar sin conexión» corta la espera y deja de pedir', async ({ browser }) => {
  await servers?.close();
  servers = await startPwaServers({ root: AWS_ROOT, wakeAfterMs: 600_000 });
  const { context, page } = await app(browser);
  await signIn(page);
  await page.goto(`${BASE}/`);
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await expect(page.getByText('Encendiendo el servidor…')).toBeVisible({ timeout: 15_000 });
  await enterOffline(page);
  await expect(page.getByRole('button', { name: /Conectar con el servidor/ })).toBeVisible();
  await page.waitForTimeout(500);
  const asked = servers.backendHits.length;
  await page.waitForTimeout(7000);
  expect(servers.backendHits.length).toBe(asked);
  await context.close();
});

test('sin conexión, con internet disponible: se recorren todos los módulos y nada llega al servidor', async ({ browser }) => {
  // With what an earlier connected visit keeps on the device
  const { context, page } = await app(browser);
  await signIn(page, PERMISSIONS);
  await page.goto(`${BASE}/`);
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Conectado/ })).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(5000);
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(`${BASE}/`);
  await enterOffline(page);
  await expect(page.getByRole('button', { name: /Conectar con el servidor/ })).toBeVisible();
  servers!.backendHits.length = 0;

  for (const [url, screen] of WITH_A_COPY) {
    await open(page, url);
    await expect(page.locator(`eras-${screen}-page`), url).toBeVisible();
    await page.waitForTimeout(700);
    await expect(page.getByRole('dialog'), url).toHaveCount(0);
    expect(servers!.backendHits, url).toEqual([]);
  }
  await open(page, '/cards');
  await expect(page.locator('eras-cards-page img').first()).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(SHOTS, 'sin-conexion-cartas.png') });
  await open(page, '/home');
  await expect(page.locator('eras-home-page')).toBeVisible();
  for (const url of NEEDS_THE_SERVER) {
    await open(page, url);
    const dialog = page.getByRole('dialog');
    await expect(dialog, url).toContainText('Necesita conexión');
    if (url === '/editions') await page.screenshot({ path: join(SHOTS, 'sin-conexion-aviso.png') });
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog, url).toHaveCount(0);
    await expect(page, url).toHaveURL(/\/home$/);
    expect(servers!.backendHits, url).toEqual([]);
  }
  // The missions' link in the top bar, and coming back to the app or to the internet
  await open(page, '/play');
  await expect(page.locator('eras-play-page')).toBeVisible();
  await page.getByRole('link', { name: /Misiones/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Necesita conexión');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  await expect(page).toHaveURL(/\/play$/);
  await context.setOffline(true);
  await page.waitForTimeout(300);
  await context.setOffline(false);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(5000);
  expect(servers!.backendHits).toEqual([]);
  await context.close();
});
