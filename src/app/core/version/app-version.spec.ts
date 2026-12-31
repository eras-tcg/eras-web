import { describe, expect, it } from 'vitest';
import pkg from '../../../../package.json';
import { APP_VERSION } from './app-version';

describe('APP_VERSION', () => {
  it('is MAIN.FEATURES.FIXES', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('matches package.json', () => {
    expect(APP_VERSION).toBe(pkg.version);
  });
});

/** The APK's versionCode gives FEATURES and FIXES two digits each (android/app/build.gradle). */
describe("the version as the APK's versionCode", () => {
  it('FEATURES and FIXES stay below 100, or it would overlap the next version', () => {
    const [, features, fixes] = APP_VERSION.split('.').map(Number);
    expect(features).toBeLessThan(100);
    expect(fixes).toBeLessThan(100);
  });
});
