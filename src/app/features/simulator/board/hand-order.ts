import { CardSlot } from '@data/simulator/simulator.model';

/** The order of the kinds: creatures, then structures, then utilities (anything else last). */
const KINDS = ['creature', 'structure', 'utility'];

/**
 * The order the hand, the Tributos and the Descarte are listed in: by kind, then by level (the lowest first, a card
 * without one last), then by name. Equal cards keep the order they came in. A new array; the zone itself is untouched.
 */
export function sortedCards(cards: readonly CardSlot[]): CardSlot[] {
  const kind = (c: CardSlot) => {
    const i = KINDS.indexOf(c.cardType ?? '');
    return i < 0 ? KINDS.length : i;
  };
  const level = (c: CardSlot) => c.level ?? Number.MAX_SAFE_INTEGER;
  return [...cards].sort((a, b) => kind(a) - kind(b) || level(a) - level(b) || (a.cardName ?? '').localeCompare(b.cardName ?? '', 'es'));
}
