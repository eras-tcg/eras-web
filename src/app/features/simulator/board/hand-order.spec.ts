import { CardSlot } from '@data/simulator/simulator.model';
import { sortedCards } from './hand-order';

const card = (instanceId: string, cardType: string | null, level: number | null = null, cardName: string | null = null) =>
  ({ instanceId, cardType, level, cardName }) as CardSlot;
const ids = (cards: CardSlot[]) => sortedCards(cards).map((c) => c.instanceId);

describe('sortedCards', () => {
  it('puts creatures first, then structures, then utilities', () => {
    expect(ids([card('u1', 'utility'), card('c1', 'creature'), card('s1', 'structure'), card('c2', 'creature')])).toEqual(['c1', 'c2', 's1', 'u1']);
  });

  it('within a kind, orders by level and then by name', () => {
    expect(
      ids([
        card('c3', 'creature', 3, 'Alba'),
        card('zorro', 'creature', 1, 'Zorro'),
        card('none', 'creature', null, 'Aaa'),
        card('aguila', 'creature', 1, 'Águila'),
        card('u1', 'utility', 1, 'Aaa'),
        card('buho', 'creature', 1, 'Búho'),
      ]),
    ).toEqual(['aguila', 'buho', 'zorro', 'c3', 'none', 'u1']);
  });

  it('leaves cards of an unknown kind (or face down, without one) at the end, in their order', () => {
    expect(ids([card('x1', null), card('u1', 'utility'), card('x2', 'other'), card('c1', 'creature')])).toEqual(['c1', 'u1', 'x1', 'x2']);
  });

  it('does not change the cards it is given', () => {
    const hand = [card('u1', 'utility'), card('c1', 'creature')];
    sortedCards(hand);
    expect(hand.map((c) => c.instanceId)).toEqual(['u1', 'c1']);
  });
});
