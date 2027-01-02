import { CATALOG_GAP_MS, dueNow, momentOf } from './freshness-rules';

describe('when the app looks for something new', () => {
  it('back on the menu, a game over and going to the online rooms; not between other screens', () => {
    expect(momentOf('/cards', '/home')).toBe('menu');
    expect(momentOf('/deck-builder', '/play?x=1')).toBe('menu');
    expect(momentOf('/simulator/local/board', '/play')).toBe('gameOver');
    expect(momentOf('/simulator/abc/board', '/simulator')).toBe('gameOver');
    expect(momentOf('/play', '/simulator')).toBe('online');
    expect(momentOf('/home', '/cards')).toBeNull();
    expect(momentOf('/play', '/simulator/local/board')).toBeNull();
  });

  it('never over a game, nor again so soon', () => {
    const state = { url: '/home', now: 1_000_000, last: null, gap: CATALOG_GAP_MS };
    expect(dueNow(state)).toBe(true);
    expect(dueNow({ ...state, url: '/simulator/abc/board' })).toBe(false);
    expect(dueNow({ ...state, last: state.now - CATALOG_GAP_MS + 1 })).toBe(false);
    expect(dueNow({ ...state, last: state.now - CATALOG_GAP_MS })).toBe(true);
  });
});
