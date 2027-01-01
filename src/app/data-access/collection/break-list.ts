import { FINISHES, FRAGMENTS_OF, extrasOf } from './collection-rules';
import { Collection, Finish, OwnedCopies } from './collection.model';

/** Copies chosen to be broken, by card id and finish (never more than the player owns of each). */
export type BreakList = Readonly<Record<string, OwnedCopies>>;

/** How many copies of a card in a finish the list holds. */
export function listed(list: BreakList, cardId: string, finish: Finish): number {
  return list[cardId]?.[finish] ?? 0;
}

/** The list with `count` copies of a card in a finish, between none and the ones owned. */
export function withCopies(list: BreakList, collection: Collection | null, cardId: string, finish: Finish, count: number): BreakList {
  const owned = collection?.cards[cardId]?.[finish] ?? 0;
  const copies: OwnedCopies = { ...list[cardId], [finish]: Math.max(0, Math.min(count, owned)) };
  if (!copies[finish]) delete copies[finish];
  const next: Record<string, OwnedCopies> = { ...list, [cardId]: copies };
  if (!Object.keys(copies).length) delete next[cardId];
  return next;
}

/**
 * The list with every extra copy of some cards too (beyond the ones a deck can use, the plainest first); what was
 * already chosen stays, without counting twice.
 */
export function withExtras(list: BreakList, collection: Collection | null, cardIds: readonly string[]): BreakList {
  let next = list;
  for (const id of cardIds) {
    const extra = extrasOf(collection?.cards[id]);
    for (const finish of FINISHES) {
      const n = extra[finish] ?? 0;
      if (n > listed(next, id, finish)) next = withCopies(next, collection, id, finish, n);
    }
  }
  return next;
}

/** Copies in the list, in all. */
export function listedCopies(list: BreakList): number {
  return Object.values(list).reduce((sum, copies) => sum + FINISHES.reduce((n, f) => n + (copies[f] ?? 0), 0), 0);
}

/** Fragments breaking the list gives, by rarity. */
export function listedFragments(list: BreakList, rarityOf: (cardId: string) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, copies] of Object.entries(list)) {
    const rarity = rarityOf(id);
    for (const finish of FINISHES) {
      const n = copies[finish] ?? 0;
      if (n) out[rarity] = (out[rarity] ?? 0) + n * FRAGMENTS_OF[finish];
    }
  }
  return out;
}
