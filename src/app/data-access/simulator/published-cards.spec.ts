import 'fake-indexeddb/auto';
import { KeyValueStore } from '@core/storage/kv-store';
import { OwnCards, PublishedCards, bundleSum, parseVersion } from './published-cards';

let n = 0;
const OWN: OwnCards = { number: 100, id: 'aaaaaaaaaaaaaaaa', engine: '0123456789abcdef' };
const BUNDLE = '{"format":"eras-card-bundle/1","files":[]}';

describe('PublishedCards', () => {
  let store: KeyValueStore;
  let site: Record<string, string>;
  let asked: string[];
  const read = (url: string) => {
    asked.push(url);
    return url in site ? Promise.resolve(site[url]) : Promise.reject(new Error(`${url}: 404`));
  };
  const cards = (own = OWN) => new PublishedCards(store, own, read, () => 'https://site/card-data');
  const publish = async (number: number, bundle = BUNDLE, over: object = {}) => {
    const sha256 = await bundleSum(bundle);
    const file = `${number}-${sha256.slice(0, 16)}.json`;
    site['https://site/card-data/current.json'] = JSON.stringify({
      format: 'eras-card-data/1',
      number,
      engine: OWN.engine,
      file,
      sha256,
      ...over,
    });
    site[`https://site/card-data/${file}`] = bundle;
  };

  beforeEach(() => {
    store = new KeyValueStore(`test-published-cards-${++n}`);
    site = {};
    asked = [];
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await store.close();
  });

  it('takes the newer ones and keeps them for a start without the connection', async () => {
    await publish(200);
    await cards().refresh();
    site = {};
    const later = cards();
    await later.refresh();
    expect(await later.kept()).toMatchObject({ number: 200, bundle: BUNDLE });
  });

  it('does not download again what it has, nor go back to older ones', async () => {
    await publish(200);
    const own = cards();
    await own.refresh();
    asked = [];
    await own.refresh();
    expect(asked).toEqual(['https://site/card-data/current.json']);
    // The same cards published again (a way back): only the number changes
    await publish(300);
    asked = [];
    await own.refresh();
    expect(asked).toHaveLength(1);
    expect((await own.kept())?.number).toBe(300);
    await publish(250, BUNDLE + ' ');
    await own.refresh();
    expect((await own.kept())?.number).toBe(300);
  });

  it('stays with the site’s own when older, for another engine, damaged, or none', async () => {
    const own = cards();
    await publish(100);
    await own.refresh();
    expect(await own.kept()).toBeNull();
    await publish(200, BUNDLE, { engine: 'ffffffffffffffff' });
    await own.refresh();
    expect(await own.kept()).toBeNull();
    await publish(200, BUNDLE, { sha256: '0'.repeat(64) });
    await own.refresh();
    expect(await own.kept()).toBeNull();
    site['https://site/card-data/current.json'] = '<!doctype html><html></html>';
    await own.refresh();
    expect(await own.kept()).toBeNull();
    site = {};
    await expect(own.refresh()).resolves.toBeUndefined();
  });

  it('a new version of the site drops those kept when its own are newer or its engine is another', async () => {
    await publish(200);
    await cards().refresh();
    expect(await cards({ ...OWN, number: 300 }).kept()).toBeNull();
    expect(await cards({ ...OWN, engine: 'ffffffffffffffff' }).kept()).toBeNull();
  });

  it('a local build of the engine never looks', async () => {
    await publish(200);
    const local = cards({ ...OWN, number: 0 });
    await local.refresh();
    expect(asked).toEqual([]);
    expect(await local.kept()).toBeNull();
  });

  it('reads only a well-formed version; the last line break does not change the sum', async () => {
    expect(parseVersion(null)).toBeNull();
    expect(
      parseVersion({
        format: 'eras-card-data/1',
        number: 1,
        engine: 'x',
        file: '../a.json',
        sha256: '0'.repeat(64),
      }),
    ).toBeNull();
    expect(await bundleSum(BUNDLE + '\n')).toBe(await bundleSum(BUNDLE));
  });
});
