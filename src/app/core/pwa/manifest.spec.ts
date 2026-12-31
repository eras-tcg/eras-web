import { describe, expect, it } from 'vitest';
import manifest from '../../../../public/manifest.json';

describe('public/manifest.json', () => {
  it('asks the phone for a plain window: no full screen and no fixed orientation', () => {
    // On some Android phones (Xiaomi's HyperOS/MIUI, as reported) an installed app that asks for either never opens
    // from its icon. The page asks for both itself, on the first tap (app-screen.ts)
    expect(manifest.display).toBe('standalone');
    expect(manifest).not.toHaveProperty('display_override');
    expect(manifest).not.toHaveProperty('orientation');
  });

  it('stays the same app: its id, its start and its scope do not change', () => {
    // Another id is another app for the browser: the ones already installed would never take the new manifest
    expect(manifest).toMatchObject({ id: '/', start_url: '/', scope: '/' });
  });
});
