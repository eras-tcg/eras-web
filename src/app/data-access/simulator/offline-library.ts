import { KeyValueStore, erasStore } from '@core/storage/kv-store';
import { CardMeta, CardRefData, DriveCard } from '../cards/card.model';
import { Collection } from '../collection/collection.model';
import { Deck } from '../decks/deck.model';
import { DeckBox } from '../decks/deckbox.model';

/**
 * What a player's device keeps the last time it was connected: their decks (as the server has them: changes made without
 * the connection are apart, pending-decks.ts), the whole card catalog, their collection and deckboxes. It is what "Modo
 * solo sin conexión", the cards, the decks and the deck builder use after a reload or an offline start.
 */
export interface StoredLibrary {
  userId: string;
  savedAt: number;
  decks: Deck[];
  images: DriveCard[];
  meta: CardMeta[];
  /** Missing: kept by an earlier version (then `images` and `meta` hold only the decks' cards). */
  ref?: CardRefData | null;
  unprogrammed?: Readonly<Record<string, string>>;
  collection?: Collection | null;
  boxes?: DeckBox[];
}

/** Every player's library lives under its own key; signing out deletes them all. */
const USER_PREFIX = 'offline-library:';
const keyOf = (userId: string) => USER_PREFIX + userId;

/** What is saved for a player. */
export function libraryRecord(userId: string, data: Readonly<Omit<StoredLibrary, 'userId' | 'savedAt'>>, now = Date.now()): StoredLibrary {
  return { ...data, userId, savedAt: now };
}

/** The decks and cards kept on this device (IndexedDB) for playing without the connection, one record per player. */
export class OfflineLibrary {
  constructor(private readonly store: KeyValueStore = erasStore) {}

  async load(userId: string): Promise<StoredLibrary | null> {
    const record = await this.store.get<StoredLibrary>(keyOf(userId));
    return record && record.userId === userId ? record : null;
  }

  save(record: StoredLibrary): Promise<void> {
    return this.store.set(keyOf(record.userId), record);
  }

  /** Signing out: no player's decks stay on the device. */
  clear(): Promise<void> {
    return this.store.deletePrefix(USER_PREFIX);
  }
}

export const offlineLibrary = new OfflineLibrary();
