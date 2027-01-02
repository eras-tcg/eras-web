import { inGame } from '@core/version/version.service';

/** When the app asks whether there is something new (Freshness). */
export type Moment = 'resume' | 'menu' | 'gameOver' | 'online' | 'connected' | 'timer';

/** How often it asks by itself while it is open. */
export const TIMER_MS = 10 * 60_000;
/** At least this long between two looks at the site's static files (a few bytes). */
export const SITE_GAP_MS = 60_000;
/** At least this long between two reads of the catalog. */
export const CATALOG_GAP_MS = 5 * 60_000;
/** Nobody touching the app for this long: the timer leaves the server alone, so it can go to sleep. */
export const QUIET_AFTER_MS = 10 * 60_000;

/** The moment going from a screen to another is, or null (most of them). */
export function momentOf(from: string, to: string): Moment | null {
  if (inGame(from) && !inGame(to)) return 'gameOver';
  if (/^\/simulator(?:[?#]|$)/.test(to)) return 'online';
  return /^\/(?:home|play)(?:[?#]|$)/.test(to) ? 'menu' : null;
}

/** Whether to ask now: never over a game, and not again so soon. */
export function dueNow(state: { url: string; now: number; last: number | null; gap: number }): boolean {
  return !inGame(state.url) && (state.last === null || state.now - state.last >= state.gap);
}
