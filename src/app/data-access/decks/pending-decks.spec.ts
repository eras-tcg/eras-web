import 'fake-indexeddb/auto';
import { HttpErrorResponse } from '@angular/common/http';
import { KeyValueStore } from '@core/storage/kv-store';
import { Deck, DeckSaveRequest } from './deck.model';
import { DeckServer, PendingDeckQueue, sendText } from './pending-decks';
import { currentDeckId, withDeleted, withPending, withSaved } from './pending-decks-rules';

const deck = (id: string, deckName: string, cards = ['a']): Deck => ({ id, deckName, cards, userId: 'u1', username: 'ana', privateDeck: false, deckImage: null });
const request = (deckName: string, cards = ['a']): DeckSaveRequest => ({ deckName, cards, deckImage: null, userId: 'u1', username: 'ana', privateDeck: false });
const fail = (status: number, message?: string) => new HttpErrorResponse({ status, error: message ? { error: message } : null });

/** The server's decks, as its controller keeps them. */
class FakeServer implements DeckServer {
  decks: Deck[] = [];
  filed: string[][] = [];
  made = 0;
  /** The next creation is done but its answer is lost. */
  loseAnswer = false;
  down = false;
  refuse: string | null = null;
  onCreate: () => Promise<unknown> = async () => undefined;
  private up() {
    if (this.down) throw fail(0);
  }
  list = async () => (this.up(), [...this.decks]);
  get = async (id: string) => {
    this.up();
    const d = this.decks.find((x) => x.id === id);
    if (!d) throw fail(404);
    return d;
  };
  create = async (r: DeckSaveRequest & { createdAt: string }) => {
    this.up();
    if (this.refuse) throw fail(400, this.refuse);
    const made = { ...r, id: `s${++this.made}` };
    this.decks.push(made);
    await this.onCreate();
    if (this.loseAnswer) {
      this.loseAnswer = false;
      throw fail(0);
    }
    return made;
  };
  update = async (id: string, r: DeckSaveRequest) => {
    const d = { ...(await this.get(id)), ...r };
    this.decks = this.decks.map((x) => (x.id === id ? d : x));
    return d;
  };
  delete = async (id: string) => {
    await this.get(id);
    this.decks = this.decks.filter((x) => x.id !== id);
  };
  file = async (deckId: string, boxId: string) => this.filed.push([deckId, boxId]);
  names = () => this.decks.map((d) => d.deckName).sort();
}

describe('PendingDeckQueue', () => {
  let n = 0;
  let store: KeyValueStore;
  let queue: PendingDeckQueue;
  let server: FakeServer;

  beforeEach(() => {
    store = new KeyValueStore(`pending-decks-test-${++n}`);
    queue = new PendingDeckQueue(store);
    server = new FakeServer();
  });
  afterEach(() => store.close());

  const save = (id: string, name: string, cards?: string[], box?: string) =>
    queue.change('u1', (s) => withSaved(s, { id, request: request(name, cards), server: server.decks.find((d) => d.id === id) ?? null, createdAt: '2026-12-01T10:00:00.000Z', box }));
  const remove = (d: Deck) => queue.change('u1', (s) => withDeleted(s, d, server.decks.find((x) => x.id === d.id) ?? null));

  it('creates, updates and deletes what was done offline, after a reload too, and shows it meanwhile', async () => {
    server.decks = [deck('d1', 'Uno'), deck('d2', 'Dos')];
    await save('local-x', 'Nuevo', ['b'], 'box1');
    await save('d1', 'Uno bis');
    const state = await remove(server.decks[1]);
    expect(withPending(server.decks, state).map((d) => d.deckName)).toEqual(['Uno bis', 'Nuevo']);

    const again = new PendingDeckQueue(store);
    const result = await again.send('u1', server);
    expect(result).toMatchObject({ sent: 3, copies: [], refused: [] });
    expect(server.names()).toEqual(['Nuevo', 'Uno bis']);
    expect(server.filed).toEqual([['s1', 'box1']]);
    const after = await again.load('u1');
    expect(after.changes).toEqual([]);
    expect(currentDeckId(after, 'local-x')).toBe('s1');
  });

  it('a creation whose answer was lost is not made twice, and takes the last version', async () => {
    await save('local-x', 'Nuevo');
    server.loseAnswer = true;
    expect((await queue.send('u1', server)).sent).toBe(0);
    await save('local-x', 'Nuevo 2');
    await queue.send('u1', server);
    expect(server.names()).toEqual(['Nuevo 2']);
    expect(server.made).toBe(1);
  });

  it('deleted after a creation whose answer was lost: gone from the server too', async () => {
    const state = await save('local-x', 'Nuevo');
    server.loseAnswer = true;
    await queue.send('u1', server);
    await remove(state.changes[0].deck);
    await queue.send('u1', server);
    expect(server.decks).toEqual([]);
  });

  it('a change made while the creation is on its way is sent over the created deck', async () => {
    await save('local-x', 'Nuevo');
    server.onCreate = () => save('local-x', 'Cambiado');
    await queue.send('u1', server);
    const [left] = (await queue.load('u1')).changes;
    expect(left).toMatchObject({ id: 's1', kind: 'update' });
    await queue.send('u1', server);
    expect(server.names()).toEqual(['Cambiado']);
  });

  it('a deck that also changed elsewhere keeps both versions; one deleted there is made again', async () => {
    server.decks = [deck('d1', 'Uno'), deck('d2', 'Dos')];
    await save('d1', 'Uno', ['mine']);
    await save('d2', 'Dos', ['mine']);
    server.decks = [deck('d1', 'Uno', ['other'])];
    const result = await queue.send('u1', server);
    expect(result.copies).toEqual([{ name: 'Uno', as: 'Uno (copia)' }]);
    expect(server.decks.map((d) => [d.deckName, d.cards[0]])).toEqual([['Uno', 'other'], ['Uno (copia)', 'mine'], ['Dos', 'mine']]);
    expect(sendText(result)).toContain('tu versión quedó como «Uno (copia)»');
  });

  it('a deck to delete that changed elsewhere stays', async () => {
    server.decks = [deck('d1', 'Uno')];
    await remove(server.decks[0]);
    server.decks = [deck('d1', 'Uno', ['other'])];
    expect((await queue.send('u1', server)).keptDecks).toEqual(['Uno']);
    expect(server.names()).toEqual(['Uno']);
  });

  it('without the server everything waits; refused, it stays with the reason, told once', async () => {
    await save('local-x', 'Nuevo');
    server.down = true;
    expect((await queue.send('u1', server)).sent).toBe(0);
    server.down = false;
    server.refuse = 'El mazo tiene cartas en prueba que no puedes usar';
    expect((await queue.send('u1', server)).refused).toEqual([{ name: 'Nuevo', why: server.refuse }]);
    expect((await queue.send('u1', server)).refused).toEqual([]);
    expect((await queue.load('u1')).changes[0].error).toBe(server.refuse);
  });

  it('a deck made and deleted offline never reaches the server', async () => {
    const state = await save('local-x', 'Nuevo');
    expect((await remove(state.changes[0].deck)).changes).toEqual([]);
  });
});
