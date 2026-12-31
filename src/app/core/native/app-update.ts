/**
 * The Android app's updates (pure: the decisions; native-bridge.ts does the work). The site publishes, next to the
 * page, `/app/app-update.json` (scripts/app-update.mjs writes it in CI):
 * - `version`, `url`, `sha256`: the web part of the app (the Capacitor build, zipped), taken without reinstalling
 *   (a live update: downloaded, its SHA-256 checked, applied on a safe screen or the next start, rolled back if it
 *   does not start);
 * - `build`: which deploy that web part is (its commit's time, seconds): it grows with every deploy, whether or not the
 *   version was raised, and it is what decides whether the published web part is newer than the running one;
 * - `minNativeVersion`: the oldest APK (its versionCode) that can run that web part; an older APK asks for the new one
 *   (`apk`), as anything native (Java, the manifest, plugins) only changes with a new APK.
 */
export interface AppUpdateManifest {
  version: string;
  build?: number;
  url: string;
  sha256: string;
  minNativeVersion: number;
  apk: string;
  apkVersion?: string;
  apkVersionCode?: number;
}

const VERSION = /^\d+\.\d+\.\d+$/;
const SHA256 = /^[0-9a-f]{64}$/;

function validBuild(raw: unknown): number | undefined {
  return Number.isSafeInteger(raw) && (raw as number) > 0 ? (raw as number) : undefined;
}

/** The manifest as published, or null when it is not one (missing fields, not https, a malformed checksum). */
export function parseManifest(raw: unknown): AppUpdateManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  const https = (v: unknown): v is string => typeof v === 'string' && /^https:\/\/[^/\s]+\/\S*$/.test(v);
  if (typeof m['version'] !== 'string' || !VERSION.test(m['version'])) return null;
  if (!https(m['url']) || !https(m['apk'])) return null;
  if (typeof m['sha256'] !== 'string' || !SHA256.test(m['sha256'])) return null;
  if (!Number.isInteger(m['minNativeVersion']) || (m['minNativeVersion'] as number) < 1) return null;
  return {
    version: m['version'],
    build: validBuild(m['build']),
    url: m['url'],
    sha256: m['sha256'],
    minNativeVersion: m['minNativeVersion'] as number,
    apk: m['apk'],
    apkVersion: typeof m['apkVersion'] === 'string' ? m['apkVersion'] : undefined,
    apkVersionCode: Number.isInteger(m['apkVersionCode']) ? (m['apkVersionCode'] as number) : undefined,
  };
}

/** Compares two MAIN.FEATURES.FIXES versions: negative, 0 or positive. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

/** A web part: its version and, when it came from a deploy that says so, its build. */
export interface WebPart {
  version: string;
  build?: number;
}

/** The name the updater keeps a web part under: "2.26.0+1797277117" ("2.26.0" without a build), one for each deploy. */
export function webPartName(part: WebPart): string {
  return part.build === undefined ? part.version : `${part.version}+${part.build}`;
}

/** The web part behind a kept name, or null when it is not one (the updater's "builtin"). */
export function parseWebPart(name: string): WebPart | null {
  const [version, build, ...rest] = name.split('+');
  if (!VERSION.test(version) || rest.length || (build !== undefined && !/^\d+$/.test(build))) return null;
  return build === undefined ? { version } : { version, build: validBuild(Number(build)) };
}

/**
 * Whether `candidate` is a later deploy than `running`. By build alone when the running one has it: the same version
 * deployed again is newer, and a change taken back with a new commit is too, even if its version went down. A web part
 * without a build is then older (published before builds existed: an old deploy put back), so the app never goes back
 * by itself. Without a build in the running one (compiled by hand) the versions decide.
 */
export function isNewer(candidate: WebPart, running: WebPart): boolean {
  if (running.build === undefined) return compareVersions(candidate.version, running.version) > 0;
  return candidate.build !== undefined && candidate.build > running.build;
}

/** An APK's versionCode from its versionName (2.7.0 → 20700), as android/app/build.gradle derives it. */
export function versionCode(version: string): number {
  const [major, minor, fixes] = version.split('.').map(Number);
  return major * 10_000 + minor * 100 + fixes;
}

/** What to do with the published manifest. */
export type UpdatePlan =
  | { kind: 'none' }
  /** This APK is too old for the published web part: the player installs the new APK. */
  | { kind: 'native'; apk: string; version?: string }
  /** A newer web part this APK can run: downloaded and applied without reinstalling (`name`: webPartName). */
  | { kind: 'web'; name: string; url: string; sha256: string };

export function planUpdate(manifest: AppUpdateManifest, app: { web: WebPart; nativeVersionCode: number }): UpdatePlan {
  if (manifest.minNativeVersion > app.nativeVersionCode) {
    // An APK that is not newer than this one would not help (a manifest published before its APK)
    if (manifest.apkVersionCode !== undefined && manifest.apkVersionCode <= app.nativeVersionCode) return { kind: 'none' };
    return { kind: 'native', apk: manifest.apk, version: manifest.apkVersion };
  }
  if (isNewer(manifest, app.web)) {
    return { kind: 'web', name: webPartName(manifest), url: manifest.url, sha256: manifest.sha256 };
  }
  return { kind: 'none' };
}

/** How often, at most, the app looks for an update on coming back from the background (opening it always looks). */
export const CHECK_EVERY_MS = 60 * 60_000;

/** Whether to look for an update now: online, and the app just opened or did not look in the last CHECK_EVERY_MS. */
export function shouldCheck(state: { online: boolean; lastCheck: number | null; now: number; opening?: boolean }): boolean {
  return state.online && (state.opening === true || state.lastCheck === null || state.now - state.lastCheck >= CHECK_EVERY_MS);
}

/** The web part tried and how many times (one that does not start is rolled back by the updater). */
export interface UpdateAttempts {
  /** Its webPartName: a new deploy starts over even with the same version. */
  version: string;
  count: number;
}

/** A version is tried at most this many times: one that keeps failing to start is not downloaded again and again. */
export const MAX_ATTEMPTS = 2;

export function mayTry(attempts: UpdateAttempts | null, version: string): boolean {
  return !attempts || attempts.version !== version || attempts.count < MAX_ATTEMPTS;
}

/** Applying `version` once more. */
export function recordAttempt(attempts: UpdateAttempts | null, version: string): UpdateAttempts {
  return { version, count: attempts?.version === version ? attempts.count + 1 : 1 };
}

/** The attempts after starting `running`: a web part that started is done with (its attempts are forgotten). */
export function settleAttempts(attempts: UpdateAttempts | null, running: WebPart): UpdateAttempts | null {
  const tried = attempts && parseWebPart(attempts.version);
  return tried && isNewer(tried, running) ? attempts : null;
}

/** A bundle the updater keeps: its id, the name it was downloaded under (webPartName) and its state. */
export interface KeptBundle {
  id: string;
  version: string;
  status: string;
}

/**
 * The downloaded web part to switch to: the newest kept bundle newer than the running one that did not fail
 * (status 'pending': downloaded, never started; 'success': started before), and that may still be tried.
 */
export function pendingBundle(bundles: readonly KeptBundle[], running: WebPart, attempts: UpdateAttempts | null): KeptBundle | null {
  let newest: { bundle: KeptBundle; part: WebPart } | null = null;
  for (const bundle of bundles) {
    const part = parseWebPart(bundle.version);
    if (!part || (bundle.status !== 'pending' && bundle.status !== 'success')) continue;
    if (!isNewer(part, running) || !mayTry(attempts, bundle.version)) continue;
    if (!newest || isNewer(part, newest.part)) newest = { bundle, part };
  }
  return newest?.bundle ?? null;
}
