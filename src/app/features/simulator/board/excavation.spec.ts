import { GameEvent } from '@data/simulator/simulator.model';
import { excavatedCards, excavationGrid, excavationStep } from './excavation';

const excavation = (data: GameEvent['data']): GameEvent => ({
  seq: 1, ts: 0, type: 'EXCAVATE', playerId: 'a', cardInstanceId: null, cardName: null, fromZone: 'deck', toZone: null, effectId: 'e1', resolutionId: 'r1', data,
});

describe('excavation', () => {
  it('reads the cards revealed in their order, with the one found', () => {
    const cards = excavatedCards(excavation({ count: 2, cards: [{ name: 'Roja', imageUrl: null, found: false }, { name: 'Esbirro Kuwal', imageUrl: 'x', found: true }] }));
    expect(cards.map((c) => c.name)).toEqual(['Roja', 'Esbirro Kuwal']);
    expect(cards.map((c) => c.found)).toEqual([false, true]);
  });

  it('shows nothing for a game kept before the event said its cards', () => {
    expect(excavatedCards(excavation({ count: 3 }))).toEqual([]);
    expect(excavatedCards(excavation(null))).toEqual([]);
  });

  it('has a place for every card', () => {
    for (let n = 1; n <= 20; n++) {
      const { rows, columns } = excavationGrid(n);
      expect(rows * columns).toBeGreaterThanOrEqual(n);
    }
    expect(excavationGrid(5)).toEqual({ rows: 1, columns: 5 });
    expect(excavationGrid(10)).toEqual({ rows: 2, columns: 5 });
  });

  it('takes the cards out closer together the more there are', () => {
    expect(excavationStep(1)).toBe(1);
    expect(excavationStep(10)).toBe(0.55);
    expect(excavationStep(5)).toBeGreaterThan(excavationStep(10));
  });
});
