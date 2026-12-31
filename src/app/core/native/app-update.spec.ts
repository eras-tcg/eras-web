import {
  CHECK_EVERY_MS,
  MAX_ATTEMPTS,
  compareVersions,
  isNewer,
  mayTry,
  parseManifest,
  parseWebPart,
  pendingBundle,
  planUpdate,
  recordAttempt,
  settleAttempts,
  shouldCheck,
  versionCode,
  webPartName,
  type AppUpdateManifest,
} from './app-update';

const SHA = 'a'.repeat(64);
const manifest = (over: Partial<AppUpdateManifest> = {}): AppUpdateManifest => ({
  version: '2.7.1',
  url: 'https://www.erastcg.com/app/web-2.7.1.zip',
  sha256: SHA,
  minNativeVersion: 20700,
  apk: 'https://www.erastcg.com/app/ERAS.apk',
  apkVersion: '2.7.1',
  apkVersionCode: 20701,
  ...over,
});

describe('parseManifest', () => {
  it('takes the published manifest', () => {
    expect(parseManifest(manifest())).toEqual(manifest());
    expect(parseManifest({ ...manifest(), apkVersion: undefined, apkVersionCode: undefined })).toEqual({
      ...manifest(),
      apkVersion: undefined,
      apkVersionCode: undefined,
    });
  });

  it('takes the build of the deploy, and ignores one that is not a whole number', () => {
    expect(parseManifest({ ...manifest(), build: 1797277117 })?.build).toBe(1797277117);
    for (const build of ['1797277117', 1.5, 0, -1, null]) expect(parseManifest({ ...manifest(), build })?.build).toBeUndefined();
  });

  it('refuses what is not one: a malformed version or checksum, plain http, a missing native version', () => {
    expect(parseManifest(null)).toBeNull();
    expect(parseManifest('x')).toBeNull();
    expect(parseManifest({ ...manifest(), version: '2.7' })).toBeNull();
    expect(parseManifest({ ...manifest(), sha256: 'ABC' })).toBeNull();
    expect(parseManifest({ ...manifest(), sha256: SHA.toUpperCase() })).toBeNull();
    expect(parseManifest({ ...manifest(), url: 'http://www.erastcg.com/app/web.zip' })).toBeNull();
    expect(parseManifest({ ...manifest(), apk: '/app/ERAS.apk' })).toBeNull();
    expect(parseManifest({ ...manifest(), minNativeVersion: undefined })).toBeNull();
    expect(parseManifest({ ...manifest(), minNativeVersion: 1.5 })).toBeNull();
  });
});

describe('versions', () => {
  it('compares MAIN.FEATURES.FIXES by number, not as text', () => {
    expect(compareVersions('2.7.0', '2.7.0')).toBe(0);
    expect(compareVersions('2.7.1', '2.7.0')).toBeGreaterThan(0);
    expect(compareVersions('2.10.0', '2.9.9')).toBeGreaterThan(0);
    expect(compareVersions('2.6.9', '3.0.0')).toBeLessThan(0);
  });

  it("derives the APK's versionCode from its versionName (as build.gradle does)", () => {
    expect(versionCode('2.7.0')).toBe(20700);
    expect(versionCode('2.10.3')).toBe(21003);
    expect(versionCode('3.0.0')).toBe(30000);
  });
});

describe('planUpdate', () => {
  it('a newer web part this APK can run: a live update', () => {
    expect(planUpdate(manifest(), { web: { version: '2.7.0' }, nativeVersionCode: 20700 })).toEqual({
      kind: 'web',
      name: '2.7.1',
      url: manifest().url,
      sha256: SHA,
    });
  });

  it('the same or an older web part: nothing (a rolled back or newer APK keeps what it has)', () => {
    expect(planUpdate(manifest(), { web: { version: '2.7.1' }, nativeVersionCode: 20700 })).toEqual({ kind: 'none' });
    expect(planUpdate(manifest(), { web: { version: '2.8.0' }, nativeVersionCode: 20800 })).toEqual({ kind: 'none' });
  });

  it('an APK older than minNativeVersion: the new APK, never the web part it cannot run', () => {
    const m = manifest({ version: '2.8.0', minNativeVersion: 20800, apkVersion: '2.8.0', apkVersionCode: 20800 });
    expect(planUpdate(m, { web: { version: '2.7.0' }, nativeVersionCode: 20700 })).toEqual({ kind: 'native', apk: m.apk, version: '2.8.0' });
    expect(planUpdate(m, { web: { version: '2.8.0' }, nativeVersionCode: 20800 })).toEqual({ kind: 'none' });
  });

  it('a published APK that is not newer than this one is not offered', () => {
    const m = manifest({ minNativeVersion: 20800, apkVersionCode: 20700 });
    expect(planUpdate(m, { web: { version: '2.7.0' }, nativeVersionCode: 20700 })).toEqual({ kind: 'none' });
  });
});

describe('isNewer (which deploy is later)', () => {
  const running = { version: '2.26.0', build: 200 };

  it('the same version deployed again is newer; the same deploy is not', () => {
    expect(isNewer({ version: '2.26.0', build: 201 }, running)).toBe(true);
    expect(isNewer({ version: '2.26.0', build: 200 }, running)).toBe(false);
  });

  it('a change reverted with a new commit is newer even if its version went down', () => {
    expect(isNewer({ version: '2.25.0', build: 201 }, running)).toBe(true);
  });

  it('an earlier deploy put back is never newer, whatever its version, nor one from before builds existed', () => {
    expect(isNewer({ version: '2.27.0', build: 199 }, running)).toBe(false);
    expect(isNewer({ version: '2.27.0' }, running)).toBe(false);
  });

  it('an app compiled without a build compares versions', () => {
    expect(isNewer({ version: '2.26.1', build: 201 }, { version: '2.26.0' })).toBe(true);
    expect(isNewer({ version: '2.26.0', build: 201 }, { version: '2.26.0' })).toBe(false);
  });

  it('names each deploy apart for the updater, and reads the name back', () => {
    for (const part of [running, { version: '2.26.0' }]) expect(parseWebPart(webPartName(part))).toEqual(part);
    expect(webPartName(running)).toBe('2.26.0+200');
    for (const name of ['builtin', '', '2.26', '2.26.0+', '2.26.0+x', '2.26.0+1+2']) expect(parseWebPart(name), name).toBeNull();
  });
});

describe('planUpdate by deploy', () => {
  const app = { web: { version: '2.26.0', build: 200 }, nativeVersionCode: 22600 };

  it('the same version deployed again reaches the app, without a new APK', () => {
    expect(planUpdate(manifest({ version: '2.26.0', build: 201 }), app)).toMatchObject({ kind: 'web', name: '2.26.0+201' });
    expect(planUpdate(manifest({ version: '2.26.0', build: 200 }), app)).toEqual({ kind: 'none' });
  });

  it('the site rolled back to an earlier deploy: the app keeps what it has', () => {
    expect(planUpdate(manifest({ version: '2.26.0', build: 199 }), app)).toEqual({ kind: 'none' });
    expect(planUpdate(manifest({ version: '2.25.0' }), app)).toEqual({ kind: 'none' });
  });
});

describe('when to check', () => {
  it('online, once an hour at most (the manifest is a file on the CDN: the backend is never woken)', () => {
    expect(shouldCheck({ online: true, lastCheck: null, now: 1000 })).toBe(true);
    expect(shouldCheck({ online: false, lastCheck: null, now: 1000 })).toBe(false);
    expect(shouldCheck({ online: true, lastCheck: 1000, now: 1000 + CHECK_EVERY_MS - 1 })).toBe(false);
    expect(shouldCheck({ online: true, lastCheck: 1000, now: 1000 + CHECK_EVERY_MS })).toBe(true);
    // Opening the app always looks: a deploy (or the notice of a new APK) does not wait an hour
    expect(shouldCheck({ online: true, lastCheck: 1000, now: 1001, opening: true })).toBe(true);
    expect(shouldCheck({ online: false, lastCheck: 1000, now: 1001, opening: true })).toBe(false);
  });
});

describe('attempts (a web part that does not start is rolled back, and not tried forever)', () => {
  it(`tries a version ${MAX_ATTEMPTS} times at most`, () => {
    let attempts = recordAttempt(null, '2.7.1');
    expect(mayTry(attempts, '2.7.1')).toBe(true);
    attempts = recordAttempt(attempts, '2.7.1');
    expect(attempts).toEqual({ version: '2.7.1', count: 2 });
    expect(mayTry(attempts, '2.7.1')).toBe(false);
    // A newer version starts over
    expect(mayTry(attempts, '2.7.2')).toBe(true);
    expect(recordAttempt(attempts, '2.7.2')).toEqual({ version: '2.7.2', count: 1 });
  });

  it('forgets them once that version (or a newer one) runs', () => {
    expect(settleAttempts({ version: '2.7.1', count: 1 }, { version: '2.7.1' })).toBeNull();
    expect(settleAttempts({ version: '2.7.1', count: 1 }, { version: '2.8.0' })).toBeNull();
    expect(settleAttempts({ version: '2.7.1', count: 1 }, { version: '2.7.0' })).toEqual({ version: '2.7.1', count: 1 });
    expect(settleAttempts(null, { version: '2.7.0' })).toBeNull();
  });
});

describe('attempts by deploy', () => {
  it('a deploy that failed is not tried again; the next one is, with the same version', () => {
    const running = { version: '2.26.0', build: 200 };
    const failed = { version: '2.26.0+201', count: MAX_ATTEMPTS };
    expect(settleAttempts(failed, running)).toEqual(failed);
    expect(mayTry(failed, '2.26.0+201')).toBe(false);
    expect(mayTry(failed, '2.26.0+202')).toBe(true);
    expect(settleAttempts(failed, { version: '2.26.0', build: 201 })).toBeNull();
    // The one the app before builds recorded when it switched to this one
    expect(settleAttempts({ version: '2.26.0', count: 1 }, running)).toBeNull();
  });
});

describe('pendingBundle', () => {
  const bundles = [
    { id: 'builtin', version: 'builtin', status: 'success' },
    { id: 'a', version: '2.7.1', status: 'pending' },
    { id: 'b', version: '2.7.2', status: 'error' },
    { id: 'c', version: '2.6.0', status: 'success' },
  ];

  it('the newest downloaded web part newer than the running one, that did not fail', () => {
    expect(pendingBundle(bundles, { version: '2.7.0' }, null)?.id).toBe('a');
    expect(pendingBundle([...bundles, { id: 'd', version: '2.7.3', status: 'success' }], { version: '2.7.0' }, null)?.id).toBe('d');
    expect(pendingBundle(bundles, { version: '2.7.1' }, null)).toBeNull();
    expect(pendingBundle([], { version: '2.7.0' }, null)).toBeNull();
  });

  it('not one tried too many times', () => {
    expect(pendingBundle(bundles, { version: '2.7.0' }, { version: '2.7.1', count: MAX_ATTEMPTS })).toBeNull();
  });

  it('the latest deploy, not one kept from before (the running one included)', () => {
    const running = { version: '2.26.0', build: 200 };
    const kept = (id: string, version: string) => ({ id, version, status: 'success' });
    // '2.26.0': how the app before builds kept the one running now
    expect(pendingBundle([kept('a', '2.26.0'), kept('b', '2.26.0+200'), kept('c', '2.26.0+199')], running, null)).toBeNull();
    expect(pendingBundle([kept('d', '2.26.0+201'), kept('e', '2.26.0+203'), kept('f', '2.26.0+202')], running, null)?.id).toBe('e');
  });
});
