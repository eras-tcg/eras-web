import 'fake-indexeddb/auto';
import { KeyValueStore } from '@core/storage/kv-store';
import { OpenMatchStore, canResume } from './offline-match';
import { GameRecorder, replaySteps } from './offline-record';

const step = (body: string, botMoves = 0) => ({ body, botMoves });
const match = { config: { seed: '1', decks: {} }, decks: [], engineBuild: 'e1', cards: { number: 1, id: 'c1' } };

describe('OpenMatchStore', () => {
  let n = 0;
  let store: KeyValueStore;
  beforeEach(() => (store = new KeyValueStore(`offline-match-test-${++n}`)));
  afterEach(() => store.close());

  it('keeps the game in course across a reload, with its last steps', async () => {
    const open = new OpenMatchStore(store);
    await open.begin('u1', match);
    expect(await open.has('u1')).toBe(false);
    open.progress('u1', { startedAt: 5, steps: [step('a')] });
    open.progress('u1', { startedAt: 5, steps: [step('a', 2)] });
    await open.has('u1');
    const again = new OpenMatchStore(store);
    expect(await again.load('u1')).toEqual({ ...match, startedAt: 5, steps: [step('a', 2)] });
    expect(await again.load('u2')).toBeNull();
  });

  it('nothing to go on with once it ends or is left', async () => {
    const open = new OpenMatchStore(store);
    await open.begin('u1', match);
    open.progress('u1', { startedAt: 5, steps: [step('a')] });
    open.forgetSteps('u1');
    expect(await open.load('u1')).toBeNull();
    open.progress('u1', { startedAt: 5, steps: [step('a'), step('rematch')] });
    expect(await open.has('u1')).toBe(true);
    await open.clear('u1');
    expect(await open.load('u1')).toBeNull();
  });

  it('only with the same engine and cards', () => {
    expect(canResume(match, 'e1', { number: 2, id: 'c1' })).toBe(true);
    expect(canResume(match, 'e2', { number: 1, id: 'c1' })).toBe(false);
    expect(canResume(match, 'e1', { number: 2, id: 'c2' })).toBe(false);
  });
});

describe('replaySteps', () => {
  const game = (moves: number) => {
    const done: string[] = [];
    return { done, send: (b: string) => void done.push(b), step: () => (moves-- > 0 ? (done.push('bot'), []) : null), status: () => 'IN_PROGRESS', result: () => '{}' };
  };

  it('plays the same order and leaves the record as it was', () => {
    const steps = [step('a', 2), step('b', 1), step('c')];
    const m = game(3);
    const recorder = new GameRecorder({ decks: {} }, 7);
    replaySteps(m, recorder, steps, 9);
    expect(m.done).toEqual(['a', 'bot', 'bot', 'b', 'bot', 'c']);
    expect(recorder.soFar()).toEqual({ startedAt: 7, steps });
  });

  it('a bot that does not move as it did: not the same game', () => {
    expect(() => replaySteps(game(1), new GameRecorder({ decks: {} }, 7), [step('a', 2)], 9)).toThrow('no se pudo retomar');
  });
});
