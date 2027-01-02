import { startNativeBridge } from './native-bridge';

/** The phone: what the updater keeps, its APK, and what the site publishes. */
const phone = vi.hoisted(() => ({
  bundles: [] as { id: string; version: string; status: string }[],
  manifest: {} as Record<string, unknown>,
  apk: '22600',
  downloads: [] as { url: string; version: string; checksum: string }[],
  set: [] as string[],
  resume: () => undefined as void,
}));

vi.mock('@capacitor/core', () => ({ CapacitorHttp: { get: () => Promise.resolve({ status: 200, data: phone.manifest }) } }));
vi.mock('@capacitor/app', () => ({
  App: {
    getInfo: () => Promise.resolve({ build: phone.apk }),
    addListener: (name: string, listener: () => void) => {
      if (name === 'resume') phone.resume = listener;
      return Promise.resolve();
    },
  },
}));
vi.mock('@capgo/capacitor-updater', () => ({
  CapacitorUpdater: {
    notifyAppReady: () => Promise.resolve(),
    list: () => Promise.resolve({ bundles: phone.bundles }),
    download: (options: { url: string; version: string; checksum: string }) => {
      phone.downloads.push(options);
      phone.bundles.push({ id: `id-${options.version}`, version: options.version, status: 'pending' });
      return Promise.resolve();
    },
    set: ({ id }: { id: string }) => {
      phone.set.push(id);
      return Promise.resolve();
    },
  },
}));

const published = (over: Record<string, unknown> = {}) => ({
  version: '2.26.0',
  build: 201,
  url: 'https://www.erastcg.com/app/web-2.26.0-201.zip',
  sha256: 'a'.repeat(64),
  minNativeVersion: 20700,
  apk: 'https://www.erastcg.com/app/ERAS.apk',
  apkVersionCode: 22600,
  ...over,
});

/** Opens the app, running 2.26.0 (deploy 200), and lets it look for updates. */
async function open() {
  const hooks = {
    siteUrl: 'https://www.erastcg.com',
    running: { version: '2.26.0', build: 200 },
    liveUpdates: true,
    webUpdateReady: vi.fn<(name: string, apply: () => Promise<void>) => void>(),
    nativeUpdateNeeded: vi.fn(),
    url: () => '/home',
    mayCheck: () => true,
  };
  // It looks for updates only when the app asks
  const before = phone.downloads.length;
  const bridge = await startNativeBridge(hooks);
  expect(phone.downloads.length).toBe(before);
  // Asked twice at once: both wait for the same look
  await Promise.all([bridge.check(), bridge.check()]);
  await new Promise((resolve) => setTimeout(resolve, 20));
  return hooks;
}

describe('the Android app looking for updates', () => {
  beforeEach(() => {
    localStorage.clear();
    Object.assign(phone, { bundles: [], manifest: published(), apk: '22600', downloads: [], set: [] });
  });

  it('takes a new deploy of the same version: downloaded once with its checksum, then offered', async () => {
    const hooks = await open();
    expect(phone.downloads).toEqual([{ url: published().url, version: '2.26.0+201', checksum: 'a'.repeat(64) }]);
    expect(hooks.webUpdateReady).toHaveBeenCalledTimes(1);
    // Only downloaded: VersionService decides when to switch (never over a game)
    expect(phone.set).toEqual([]);
    await hooks.webUpdateReady.mock.calls[0][1]();
    expect(phone.set).toEqual(['id-2.26.0+201']);
  });

  it('opened again before switching to it: offered from the device, not downloaded again', async () => {
    await open();
    const hooks = await open();
    expect(hooks.webUpdateReady).toHaveBeenCalled();
    expect(phone.downloads).toHaveLength(1);
  });

  it('the deploy it runs, or an earlier one put back on the site: nothing to do', async () => {
    for (const manifest of [published({ build: 200 }), published({ build: 150 }), published({ version: '2.25.0', build: undefined })]) {
      phone.manifest = manifest;
      const hooks = await open();
      expect(hooks.webUpdateReady).not.toHaveBeenCalled();
    }
    expect(phone.downloads).toEqual([]);
  });

  it('a deploy that does not start is tried twice at most; the next one is taken', async () => {
    for (let i = 0; i < 4; i++) {
      const hooks = await open();
      for (const [, apply] of hooks.webUpdateReady.mock.calls.slice(0, 1)) await apply();
      // It did not start: the updater deletes it and goes back to this one
      phone.bundles = [];
    }
    expect(phone.set).toHaveLength(2);
    expect(phone.downloads).toHaveLength(2);
    phone.manifest = published({ build: 202 });
    const hooks = await open();
    expect(hooks.webUpdateReady).toHaveBeenCalledWith('2.26.0+202', expect.any(Function));
  });

  it('a web part this APK cannot run: the new APK is offered on every start, and nothing is downloaded', async () => {
    phone.manifest = published({ version: '2.27.0', minNativeVersion: 22700, apkVersionCode: 22700 });
    for (let i = 0; i < 2; i++) expect((await open()).nativeUpdateNeeded).toHaveBeenCalledWith(published().apk);
    expect(phone.downloads).toEqual([]);
  });

  it('coming back to the app looks again at most once an hour', async () => {
    phone.manifest = published({ build: 200 });
    await open();
    phone.manifest = published();
    phone.resume();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(phone.downloads).toEqual([]);
  });
});
