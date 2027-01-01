import { Deck, DeckSaveRequest } from './deck.model';

/**
 * A change to one of the player's decks made without the server, kept on the device until it takes it (pending-decks.ts).
 * At most one per deck: what the player left last.
 */
export interface PendingDeck {
  /** The deck's id: the server's, or a local one (LOCAL_PREFIX) while the server has not created it. */
  id: string;
  kind: 'create' | 'update' | 'delete';
  /** The deck as the player left it (deleted: as it was). */
  deck: Deck;
  /** What the server had when the change began (deckFingerprint); null for a deck it never had, or unknown. */
  base: string | null;
  /** The new deck's creation time, sent with it: it tells whether a try without an answer did create it. */
  createdAt: string;
  /** The deckbox a new deck goes into. */
  box?: string | null;
  /** Its creation was sent at least once (the answer may have been lost). */
  attempted?: boolean;
  /** Why the server refused it: it stays on the device. */
  error?: string;
  /** Changes each time the player changes it again. */
  rev: number;
}

export interface PendingDecks {
  changes: PendingDeck[];
  /** Ids replaced since (a local id by the server's): a page still open with the old one finds the deck. */
  renamed: Record<string, string>;
}

export const NO_PENDING: PendingDecks = { changes: [], renamed: {} };
const LOCAL_PREFIX = 'local-';
const MAX_RENAMED = 50;

export function isLocalDeckId(id: string): boolean {
  return id.startsWith(LOCAL_PREFIX);
}

export function localDeckId(uuid: string): string {
  return LOCAL_PREFIX + uuid;
}

/** What makes two versions of a deck different for the player (not the cover: the server refreshes its image). */
export function deckFingerprint(deck: Pick<Deck, 'deckName' | 'cards' | 'privateDeck'>): string {
  return JSON.stringify([deck.deckName, [...deck.cards].sort(), !!deck.privateDeck]);
}

export function requestOf(deck: Deck): DeckSaveRequest {
  return {
    deckName: deck.deckName,
    cards: deck.cards,
    deckImage: deck.deckImage ?? null,
    userId: deck.userId ?? '',
    username: deck.username ?? '',
    privateDeck: !!deck.privateDeck,
  };
}

/** The id a deck has now. */
export function currentDeckId(state: PendingDecks, id: string): string {
  let now = id;
  for (let i = 0; i < MAX_RENAMED && state.renamed[now]; i++) now = state.renamed[now];
  return now;
}

/** The server's decks with the player's changes over them. */
export function withPending(decks: readonly Deck[], state: PendingDecks): Deck[] {
  if (!state.changes.length) return [...decks];
  const byId = new Map(state.changes.map((c) => [c.id, c]));
  const known = new Set(decks.map((d) => d.id));
  return [
    ...decks.flatMap((d) => {
      const change = byId.get(d.id);
      if (!change) return [d];
      return change.kind === 'delete' ? [] : [change.deck];
    }),
    ...state.changes.filter((c) => c.kind !== 'delete' && !known.has(c.id)).map((c) => c.deck),
  ];
}

function put(state: PendingDecks, change: PendingDeck): PendingDecks {
  const others = state.changes.filter((c) => c.id !== change.id);
  return { ...state, changes: [...others, change] };
}

function drop(state: PendingDecks, id: string): PendingDecks {
  return { ...state, changes: state.changes.filter((c) => c.id !== id) };
}

function rename(state: PendingDecks, from: string, to: string): PendingDecks {
  const entries = [...Object.entries(state.renamed).filter(([k]) => k !== from), [from, to] as [string, string]];
  return { ...state, renamed: Object.fromEntries(entries.slice(-MAX_RENAMED)) };
}

/** The player saves a deck: `id` null (or one the device made) for a new one; `server`, the deck as the server has it. */
export function withSaved(
  state: PendingDecks,
  input: { id: string; request: DeckSaveRequest; server: Deck | null; createdAt: string; attempted?: boolean; box?: string | null },
): PendingDecks {
  const { id, request, server } = input;
  const before = state.changes.find((c) => c.id === id);
  const create = isLocalDeckId(id);
  const createdAt = before?.createdAt ?? input.createdAt;
  return put(state, {
    id,
    kind: create ? 'create' : 'update',
    deck: { ...(before?.deck ?? server ?? { createdAt }), ...request, id },
    base: before?.base ?? (server ? deckFingerprint(server) : null),
    createdAt,
    box: input.box ?? before?.box ?? null,
    attempted: before?.attempted || input.attempted,
    rev: (before?.rev ?? 0) + 1,
  });
}

/** The player deletes a deck. One the server never heard of is simply gone. */
export function withDeleted(state: PendingDecks, deck: Deck, server: Deck | null): PendingDecks {
  const before = state.changes.find((c) => c.id === deck.id);
  if (isLocalDeckId(deck.id) && !before?.attempted) return drop(state, deck.id);
  return put(state, {
    id: deck.id,
    kind: 'delete',
    deck,
    base: before?.base ?? (server ? deckFingerprint(server) : null),
    createdAt: before?.createdAt ?? '',
    attempted: before?.attempted,
    rev: (before?.rev ?? 0) + 1,
  });
}

/** The server took a change (`saved`, the deck it has now): done, unless the player changed the deck again meanwhile. */
export function withTaken(state: PendingDecks, sent: PendingDeck, saved: Deck | null): PendingDecks {
  const now = state.changes.find((c) => c.id === sent.id);
  let next = drop(state, sent.id);
  if (!saved) return next;
  if (saved.id !== sent.id) next = rename(next, sent.id, saved.id);
  if (!now || now.rev === sent.rev) return next;
  return put(next, {
    ...now,
    id: saved.id,
    kind: now.kind === 'delete' ? 'delete' : 'update',
    deck: { ...now.deck, id: saved.id },
    base: deckFingerprint(saved),
    attempted: false,
    error: undefined,
  });
}

/**
 * The server's deck is not the one the change began from: changed elsewhere (`name`: the player's version is kept apart
 * under it) or deleted there. The player's version becomes a new deck.
 */
export function asNewDeck(state: PendingDecks, change: PendingDeck, newId: string, createdAt: string, name = change.deck.deckName): PendingDecks {
  const now = state.changes.find((c) => c.id === change.id) ?? change;
  // Deleted meanwhile: that is what is sent next
  if (now.kind === 'delete') return state;
  const next = put(drop(state, change.id), {
    ...now,
    id: newId,
    kind: 'create',
    deck: { ...now.deck, id: newId, deckName: name, createdAt },
    base: null,
    createdAt,
    attempted: false,
    error: undefined,
  });
  return rename(next, change.id, newId);
}

/** Marks a change (its creation is about to be sent, or the server refused it). */
export function withMark(state: PendingDecks, id: string, mark: Partial<Pick<PendingDeck, 'attempted' | 'error'>>): PendingDecks {
  return { ...state, changes: state.changes.map((c) => (c.id === id ? { ...c, ...mark } : c)) };
}
