import { DriveCard } from '../cards/card.model';
import { Collection } from '../collection/collection.model';
import { ownedCount } from '../collection/collection-rules';
import { isTestEdition } from '../editions/edition-rules';
import { Deck } from '../decks/deck.model';

/** A starter deck's id in the offline game ("deck-st1"…, vendor/eras-engine/starter-decks.json). */
const STARTER_ID = /^deck-st\d+$/i;

/**
 * Copies of the deck the player lacks in their collection: with any, a game played with it offline is refused by the
 * server when it is sent (DriveManager's OfflineDecks), so it counts for nothing. A starter deck's card counts whichever
 * printing of its name and edition the player owns; any other deck's, that very card. Null while it is not known.
 */
export function missingForRewards(deck: Pick<Deck, 'id' | 'cards'>, images: readonly DriveCard[], collection: Collection | null): number | null {
  if (!collection || !images.length) return null;
  const byId = new Map(images.map((d) => [d.id, d]));
  const printing = (d: DriveCard) => `${(d.name ?? '').toLowerCase()}:${d.edition}`;
  const starter = STARTER_ID.test(deck.id);
  const needed = new Map<string, { copies: number; ids: Set<string> }>();
  for (const id of deck.cards) {
    const card = byId.get(id);
    if (isTestEdition(card?.edition)) continue;
    const key = starter && card ? printing(card) : id;
    const entry = needed.get(key) ?? { copies: 0, ids: new Set<string>() };
    entry.copies++;
    entry.ids.add(id);
    needed.set(key, entry);
  }
  if (starter) for (const d of images) needed.get(printing(d))?.ids.add(d.id);
  let missing = 0;
  for (const { copies, ids } of needed.values()) {
    missing += Math.max(0, copies - [...ids].reduce((sum, id) => sum + ownedCount(collection, id), 0));
  }
  return missing;
}
