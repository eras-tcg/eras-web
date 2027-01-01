/** Media query: a phone, held either way. */
export const PHONE = '(max-width: 47.99rem), (orientation: landscape) and (max-height: 30rem)';

/** Whether the screen is a phone's now (read when something opens, so turning the phone counts). */
export function isPhone(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(PHONE).matches;
}
