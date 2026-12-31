/** Set by the CI when it compiles the Android app's web part (`ng build --define`); it does not exist anywhere else. */
declare const ERAS_APP_BUILD: string | undefined;

/**
 * Which deploy this web part of the Android app is: its commit's time, in seconds (`git log -1 --format=%ct`), the
 * same as `build` in /app/app-update.json. Undefined on the site, in tests and in an app compiled by hand.
 */
export const APP_BUILD: number | undefined = parseAppBuild(typeof ERAS_APP_BUILD === 'undefined' ? undefined : ERAS_APP_BUILD);

export function parseAppBuild(raw: string | undefined): number | undefined {
  return raw && /^[1-9]\d*$/.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : undefined;
}
