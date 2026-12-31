import { siteOrigin } from '@core/http/api-config';
import { isNativeApp } from '@core/pwa/app-mode';
import { KeyValueStore, erasStore } from '@core/storage/kv-store';
import { CARDS_ID, CARDS_NUMBER, ENGINE_ID } from './engine-build';
import type { CardsVersion } from './engine-protocol';

/**
 * The programmed cards published apart from the site (`/card-data`, DriveManager's workflow "Publicar cartas"), for the
 * games without the connection: the server runs the same ones (DriveManager's PublishedCards). They replace the site's own
 * (vendor/eras-engine) only when they are newer and made for this very engine; the last ones taken are kept on the device.
 * Anything wrong with them (no connection, damaged, for another engine) leaves the ones there were.
 */
export interface PublishedVersion {
  number: number;
  /** The engine they were tested with (ENGINE_ID). */
  engine: string;
  file: string;
  sha256: string;
}

/** Published cards kept on the device: their version and the card bundle's text. */
export interface KeptCards extends PublishedVersion {
  bundle: string;
}

/** The site's own cards: what they are, and the engine that runs them. */
export interface OwnCards extends CardsVersion {
  engine: string;
}

export const OWN_CARDS: OwnCards = { number: CARDS_NUMBER, id: CARDS_ID, engine: ENGINE_ID };

const FORMAT = 'eras-card-data/1';
const KEY = 'published-cards';
/** A game without the connection does not wait longer than this for newer cards. */
export const TIMEOUT_MS = 6000;

/** `current.json` as published, or null when it is not one (the page itself, on a site without published cards). */
export function parseVersion(raw: unknown): PublishedVersion | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Record<string, unknown>;
  if (v['format'] !== FORMAT || !Number.isSafeInteger(v['number'])) return null;
  if (
    typeof v['engine'] !== 'string' ||
    typeof v['file'] !== 'string' ||
    typeof v['sha256'] !== 'string'
  )
    return null;
  if (!/^\d+-[0-9a-f]{16}\.json$/.test(v['file']) || !/^[0-9a-f]{64}$/.test(v['sha256']))
    return null;
  return {
    number: v['number'] as number,
    engine: v['engine'],
    file: v['file'],
    sha256: v['sha256'],
  };
}

/** The SHA-256 of a bundle's text, its last line break left out (as DriveManager's PublishedCards sums it up). */
export async function bundleSum(bundle: string): Promise<string> {
  const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(bundle.trimEnd()));
  return [...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** An address as text. The Android app asks natively: the site's static files give no CORS to its page. */
async function readText(url: string): Promise<string> {
  if (isNativeApp()) {
    const { CapacitorHttp } = await import('@capacitor/core');
    const r = await CapacitorHttp.get({
      url,
      responseType: 'text',
      connectTimeout: TIMEOUT_MS,
      readTimeout: TIMEOUT_MS,
    });
    if (r.status !== 200) throw new Error(`${url}: ${r.status}`);
    return typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
  }
  const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.text();
}

export class PublishedCards {
  private running: Promise<void> | null = null;

  constructor(
    private readonly store: KeyValueStore = erasStore,
    private readonly own: OwnCards = OWN_CARDS,
    private readonly read: (url: string) => Promise<string> = readText,
    private readonly base: () => string = () => `${siteOrigin()}/card-data`,
  ) {}

  /** The cards a game without the connection uses now: the published ones kept here, or null for the site's own. */
  async kept(): Promise<KeptCards | null> {
    const kept = await this.store.get<KeptCards>(KEY);
    return kept && this.fits(kept) ? kept : null;
  }

  /** Takes the published cards when they are newer than those here (once at a time); without them nothing changes. */
  refresh(): Promise<void> {
    this.running ??= this.take()
      .catch((e: unknown) => console.warn('[cartas publicadas]', e))
      .finally(() => (this.running = null));
    return this.running;
  }

  /** Newer than the site's own, for this engine. A local build of the engine (number 0) runs its own cards. */
  private fits(version: PublishedVersion): boolean {
    return (
      this.own.number > 0 && version.number > this.own.number && version.engine === this.own.engine
    );
  }

  private async take(): Promise<void> {
    if (!this.own.number || (typeof navigator !== 'undefined' && navigator.onLine === false))
      return;
    const text = await this.read(`${this.base()}/current.json`);
    // A site without published cards answers with its page
    const current = text.trimStart().startsWith('{') ? parseVersion(JSON.parse(text)) : null;
    if (!current || !this.fits(current)) return;
    const kept = await this.kept();
    if (kept && kept.number >= current.number) return;
    const bundle =
      kept?.sha256 === current.sha256
        ? kept.bundle
        : await this.read(`${this.base()}/${current.file}`);
    if ((await bundleSum(bundle)) !== current.sha256)
      throw new Error(`${current.file} llegó dañado`);
    await this.store.set(KEY, { ...current, bundle } satisfies KeptCards);
  }
}

export const publishedCards = new PublishedCards();
