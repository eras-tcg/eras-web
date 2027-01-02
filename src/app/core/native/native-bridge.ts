import { CapacitorHttp } from '@capacitor/core';
import { App } from '@capacitor/app';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { PICTURES_WORKER_URL } from '../pwa/app-offline';
import {
  type UpdateAttempts,
  type WebPart,
  mayTry,
  parseManifest,
  pendingBundle,
  planUpdate,
  recordAttempt,
  settleAttempts,
  shouldCheck,
} from './app-update';

/**
 * The Android app's native side, loaded only there (its own chunk: the site never downloads @capacitor/* code).
 * - Back button: closes an open dialog, goes back a screen, and leaves the app from the hub.
 * - The card pictures' service worker (eras-pictures-sw.js): the app's code is in the APK, the pictures come from the
 *   image host and are kept (OfflinePicturesAuto fills the same cache) for playing without the connection.
 * - Updates (app-update.ts): reads the site's /app/app-update.json (a static file on the CDN: it never wakes the
 *   backend) when the app asks ("Jugar", back on the menu…) and, at most hourly, on coming back to it while connected; downloads the web part of a later deploy (the
 *   updater checks its SHA-256) and hands it to VersionService, which switches to it on a safe screen (never during a
 *   game) or on the next start; a web part that does not start (no notifyAppReady) is rolled back by the updater. An
 *   APK too old for the published web part shows the notice to install the new one (the shell's banner).
 */
export interface NativeHooks {
  /** The public site (https://www.erastcg.com). */
  siteUrl: string;
  /** The web part running now. */
  running: WebPart;
  /** Live updates of the web part (environment.liveUpdates); off, it only tells when a new APK is needed. */
  liveUpdates: boolean;
  /** A downloaded web part is ready: `apply` switches to it (reloads the page). */
  webUpdateReady(version: string, apply: () => Promise<void>): void;
  /** This APK is too old: the new one is at `apk`. */
  nativeUpdateNeeded(apk: string): void;
  /** The current screen's URL (the router's). */
  url(): string;
  /** The player is connected: coming back to the app may look for updates. */
  mayCheck(): boolean;
}

export interface NativeBridge {
  /** Looks for an update now; resolved once it is downloaded and handed over (or there is none). */
  check(): Promise<void>;
}

const ATTEMPTS_KEY = 'eras-app-update-attempts';
const LAST_CHECK_KEY = 'eras-app-update-checked';

export async function startNativeBridge(hooks: NativeHooks): Promise<NativeBridge> {
  // First of all: this web part started (without it the updater would roll back to the previous one)
  await CapacitorUpdater.notifyAppReady().catch(() => undefined);
  listenBackButton(hooks);
  void navigator.serviceWorker?.register(PICTURES_WORKER_URL).catch(() => undefined);
  writeAttempts(settleAttempts(readAttempts(), hooks.running));
  if (hooks.liveUpdates) await offerDownloaded(hooks);
  void App.addListener('resume', () => hooks.mayCheck() && void checkForUpdate(hooks, false).catch(() => undefined));
  return { check: () => checkForUpdate(hooks, true) };
}

function listenBackButton(hooks: NativeHooks): void {
  void App.addListener('backButton', ({ canGoBack }) => {
    // An open dialog closes first (the CDK dialogs close on Escape)
    if (document.querySelector('.cdk-overlay-container .cdk-dialog-container')) {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      return;
    }
    const path = hooks.url().split(/[?#]/)[0];
    if (!canGoBack || path === '/' || path === '/home' || path === '') {
      void App.exitApp();
      return;
    }
    history.back();
  });
}

/** A web part downloaded earlier (and not started yet; `name`: only that one): offered at once, without the network. */
async function offerDownloaded(hooks: NativeHooks, name?: string): Promise<boolean> {
  const { bundles } = await CapacitorUpdater.list().catch(() => ({ bundles: [] }));
  const bundle = pendingBundle(bundles, hooks.running, readAttempts());
  if (!bundle || (name && bundle.version !== name)) return false;
  hooks.webUpdateReady(bundle.version, async () => {
    writeAttempts(recordAttempt(readAttempts(), bundle.version));
    await CapacitorUpdater.set({ id: bundle.id });
  });
  return true;
}

let checking: Promise<void> | null = null;

/** One look at a time: asked again meanwhile, it waits for the one under way (its download included). */
function checkForUpdate(hooks: NativeHooks, opening: boolean): Promise<void> {
  checking ??= lookForUpdate(hooks, opening).finally(() => (checking = null));
  return checking;
}

async function lookForUpdate(hooks: NativeHooks, opening: boolean): Promise<void> {
  const now = Date.now();
  if (!shouldCheck({ online: navigator.onLine !== false, lastCheck: readNumber(LAST_CHECK_KEY), now, opening })) return;
  // Native HTTP: the CDN's static file needs no CORS this way
  const response = await CapacitorHttp.get({
    url: `${hooks.siteUrl}/app/app-update.json?t=${now}`,
    headers: { 'Cache-Control': 'no-cache' },
    responseType: 'json',
    connectTimeout: 10_000,
    readTimeout: 10_000,
  });
  if (response.status !== 200) return;
  writeNumber(LAST_CHECK_KEY, now);
  const manifest = parseManifest(typeof response.data === 'string' ? JSON.parse(response.data) : response.data);
  if (!manifest) return;
  const info = await App.getInfo();
  const plan = planUpdate(manifest, { web: hooks.running, nativeVersionCode: Number(info.build) || 0 });
  if (plan.kind === 'native') hooks.nativeUpdateNeeded(plan.apk);
  if (plan.kind !== 'web' || !hooks.liveUpdates || !mayTry(readAttempts(), plan.name)) return;
  if (await offerDownloaded(hooks, plan.name)) return;
  // Downloaded and checked natively (SHA-256 of the zip against the manifest's); kept until it is switched to
  await CapacitorUpdater.download({ url: plan.url, version: plan.name, checksum: plan.sha256 });
  await offerDownloaded(hooks, plan.name);
}

function readAttempts(): UpdateAttempts | null {
  try {
    const raw = localStorage.getItem(ATTEMPTS_KEY);
    return raw ? (JSON.parse(raw) as UpdateAttempts) : null;
  } catch {
    return null;
  }
}

function writeAttempts(attempts: UpdateAttempts | null): void {
  try {
    if (attempts) localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(attempts));
    else localStorage.removeItem(ATTEMPTS_KEY);
  } catch {
    // no storage: attempts are not limited
  }
}

function readNumber(key: string): number | null {
  try {
    const value = Number(localStorage.getItem(key));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function writeNumber(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // checked again next time
  }
}
