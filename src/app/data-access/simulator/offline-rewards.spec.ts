import { DriveCard } from '../cards/card.model';
import { Collection } from '../collection/collection.model';
import { missingForRewards } from './offline-rewards';

const card = (id: string, name: string, edition: string) => ({ id, name, edition }) as DriveCard;
const images = [card('a', 'Alfa', 'E1'), card('a2', 'alfa', 'E1'), card('b', 'Beta', 'E1')];
const owns = (cards: Record<string, number>) => ({ cards: Object.fromEntries(Object.entries(cards).map(([id, n]) => [id, { plain: n }])) }) as unknown as Collection;

describe('missingForRewards', () => {
  it('counts the copies the player lacks', () => {
    expect(missingForRewards({ id: 'd', cards: ['a', 'a', 'b'] }, images, owns({ a: 1, b: 1 }))).toBe(1);
    expect(missingForRewards({ id: 'd', cards: ['a', 'b'] }, images, owns({ a: 1, b: 1 }))).toBe(0);
  });

  it('a starter deck takes any printing of the card; another deck does not', () => {
    const cards = ['a', 'a', 'a'];
    expect(missingForRewards({ id: 'deck-st1', cards }, images, owns({ a: 1, a2: 2 }))).toBe(0);
    expect(missingForRewards({ id: 'd', cards }, images, owns({ a: 1, a2: 2 }))).toBe(2);
  });

  it('unknown without the collection', () => {
    expect(missingForRewards({ id: 'd', cards: ['a'] }, images, null)).toBeNull();
  });
});
