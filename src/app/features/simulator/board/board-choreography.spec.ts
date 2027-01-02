import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GameEvent, GameState } from '@data/simulator/simulator.model';
import { BoardAnimations } from './board-animations';
import { BoardChoreography } from './board-choreography';

const event = (seq: number, type: string, cardInstanceId: string | null = null): GameEvent => ({
  seq, ts: 0, type, playerId: 'a', cardInstanceId, cardName: null, fromZone: null, toZone: null, effectId: 'e1', resolutionId: 'r1', data: null,
});
const state = (timeline: GameEvent[], extra: Partial<GameState> = {}): GameState => ({ roomId: 'r', status: 'IN_PROGRESS', players: {}, timeline, chain: [], ...extra }) as unknown as GameState;

describe('BoardChoreography: an excavation', () => {
  let still = false;
  const running = signal(0);

  beforeEach(() => {
    still = false;
    running.set(0);
    TestBed.configureTestingModule({
      providers: [
        BoardChoreography,
        { provide: BoardAnimations, useValue: { still: () => still, begin: () => (running.update((n) => n + 1), () => running.update((n) => n - 1)) } },
      ],
    });
  });

  it('plays before its update is shown, and the update waits until it ends', async () => {
    const choreography = TestBed.inject(BoardChoreography);
    let end = () => undefined as void;
    const played: number[] = [];
    choreography.register({ excavate: (_, e) => (played.push(e.seq), new Promise<void>((done) => (end = done))) });
    let shown = false;
    const first = choreography.prelude(state([event(1, 'PLAY')]), state([event(1, 'PLAY'), event(2, 'EXCAVATE')]));
    const after = first!.then(() => (shown = true));
    await vi.waitFor(() => expect(played).toEqual([2]));
    expect(shown).toBe(false);
    expect(running()).toBe(1);
    end();
    await after;
    expect(shown).toBe(true);
    expect(running()).toBe(0);
  });

  it('breaks what was sacrificed before excavating, and only then excavates (a replay: both in one update)', async () => {
    vi.useFakeTimers();
    try {
      const choreography = TestBed.inject(BoardChoreography);
      const order: string[] = [];
      choreography.register({
        shatter: async (id) => void order.push(`break ${id}`),
        excavate: async () => void order.push('excavate'),
      });
      const playing = choreography.prelude(state([]), state([event(1, 'SACRIFICE', 'de'), event(2, 'EXCAVATE'), event(3, 'SACRIFICE', 'es')]));
      await vi.runAllTimersAsync();
      await playing;
      expect(order).toEqual(['break de', 'excavate', 'break es']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not play with the animations off, nor when the table jumps through time', () => {
    const choreography = TestBed.inject(BoardChoreography);
    const next = [event(1, 'EXCAVATE')];
    still = true;
    expect(choreography.prelude(state([]), state(next))).toBeNull();
    still = false;
    expect(choreography.prelude(state([], { timelineAt: 1 }), state(next, { timelineAt: 9, event: 'TIME_STEP' }))).toBeNull();
  });
});
