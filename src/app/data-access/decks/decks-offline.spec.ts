import 'fake-indexeddb/auto';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { erasStore } from '@core/storage/kv-store';
import { offlineLibrary, libraryRecord } from '../simulator/offline-library';
import { DeckSaveRequest } from './deck.model';
import { DecksStore } from './decks.store';

const URL = '/api/drive/decklists';
const request = (deckName: string): DeckSaveRequest => ({ deckName, cards: ['f-a'], deckImage: null, userId: 'u1', username: 'ana', privateDeck: false });

function setOnline(online: boolean): void {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
  window.dispatchEvent(new Event(online ? 'online' : 'offline'));
}

describe('DecksStore without the connection (the browser)', () => {
  let store: DecksStore;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.setItem('auth_token', 'a.e30.x');
    localStorage.setItem('auth_user', JSON.stringify({ id: 'u1', username: 'ana', permissions: [] }));
    await offlineLibrary.save(libraryRecord('u1', { decks: [{ ...request('Guardado'), id: 'd1' }], images: [], meta: [] }));
    setOnline(false);
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    store = TestBed.inject(DecksStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(async () => {
    setOnline(true);
    localStorage.clear();
    await offlineLibrary.clear();
    await erasStore.deletePrefix('pending-decks:');
  });

  const names = () => store.myDecks().map((d) => d.deckName);

  it('shows the kept decks and opens them', async () => {
    await store.loadMine('u1');
    expect(names()).toEqual(['Guardado']);
    expect(store.error()).toBeNull();
    expect((await store.getDeck('d1')).deckName).toBe('Guardado');
    await expect(store.getDeck('other')).rejects.toThrow('no está guardado en este dispositivo');
    http.expectNone(() => true);
  });

  it('a deck made offline is there at once and goes to the account when the connection is back', async () => {
    await store.loadMine('u1');
    const made = await store.save(null, request('Nuevo'), 'b1');
    expect(names()).toEqual(['Guardado', 'Nuevo']);
    expect(store.waiting(made.id)).toBe(true);

    setOnline(true);
    const sent = store.sendPending('u1');
    const post = await vi.waitFor(() => http.expectOne({ url: URL, method: 'POST' }));
    expect(post.request.body).toMatchObject({ deckName: 'Nuevo', userId: 'u1' });
    const saved = { ...request('Nuevo'), id: 's1' };
    post.flush(saved);
    (await vi.waitFor(() => http.expectOne('/api/drive/deckboxes/deck/s1'))).flush([]);
    (await vi.waitFor(() => http.expectOne((r) => r.url === URL && r.method === 'GET'))).flush([{ ...request('Guardado'), id: 'd1' }, saved]);
    await sent;
    expect(store.myDecks().map((d) => d.id)).toEqual(['d1', 's1']);
    expect(store.waiting(made.id)).toBe(false);
    // A page still open with the device's id finds it
    const again = store.getDeck(made.id);
    (await vi.waitFor(() => http.expectOne(`${URL}/s1`))).flush(saved);
    expect((await again).id).toBe('s1');
  });

  it('the connection cut while saving: kept on the device too', async () => {
    setOnline(true);
    const load = store.loadMine('u1');
    http.expectOne((r) => r.url === URL).flush([{ ...request('Guardado'), id: 'd1' }]);
    await load;
    const saving = store.save('d1', request('Editado'));
    (await vi.waitFor(() => http.expectOne({ url: `${URL}/d1`, method: 'PUT' }))).error(new ProgressEvent('error'));
    await saving;
    expect(names()).toEqual(['Editado']);
    expect(store.waiting('d1')).toBe(true);
  });

  it('a deck deleted offline disappears', async () => {
    await store.loadMine('u1');
    await store.delete('d1');
    expect(names()).toEqual([]);
    await expect(store.getDeck('d1')).rejects.toThrow('ya no existe');
  });
});
