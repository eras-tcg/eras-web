import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorMessage } from '@core/http/api-error';
import { isUnreachable } from '@core/server/online-status';
import { KeyValueStore, erasStore } from '@core/storage/kv-store';
import { copyDeckName } from './deck-rules';
import { Deck, DeckSaveRequest } from './deck.model';
import {
  NO_PENDING,
  PendingDeck,
  PendingDecks,
  asNewDeck,
  currentDeckId,
  deckFingerprint,
  isLocalDeckId,
  localDeckId,
  requestOf,
  withMark,
  withTaken,
} from './pending-decks-rules';

/** What sending needs of the server (DecksApi and DeckBoxesApi, as promises). */
export interface DeckServer {
  list(userId: string): Promise<Deck[]>;
  get(id: string): Promise<Deck>;
  create(request: DeckSaveRequest & { createdAt: string }): Promise<Deck>;
  update(id: string, request: DeckSaveRequest): Promise<Deck>;
  delete(id: string): Promise<unknown>;
  file(deckId: string, boxId: string): Promise<unknown>;
}

export interface SendResult {
  /** Changes the server took. */
  sent: number;
  /** Decks also changed elsewhere: the player's version was saved under this other name. */
  copies: { name: string; as: string }[];
  /** Decks to delete that changed elsewhere since: they stay. */
  keptDecks: string[];
  /** Refused now (not those refused before), and why. */
  refused: { name: string; why: string }[];
}

const USER_PREFIX = 'pending-decks:';
function newId(): string {
  const words = crypto.getRandomValues(new Uint32Array(4));
  return localDeckId([...words].map((w) => w.toString(16).padStart(8, '0')).join(''));
}

/** One at a time in this page and, where the browser can, among its tabs. */
function exclusive<T>(name: string, task: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  return locks ? (locks.request(name, task) as Promise<T>) : task();
}

/**
 * The decks each player created, changed or deleted without the server (IndexedDB, `pending-decks:<userId>`), until it
 * takes them. Signing out keeps them: they are the player's, and go when they sign in again. Nothing is overwritten: a
 * deck that also changed elsewhere keeps the server's version and the player's becomes another deck; a creation whose
 * answer was lost is looked up before sending it again.
 */
export class PendingDeckQueue {
  private chain: Promise<unknown> = Promise.resolve();
  private sending: Promise<unknown> = Promise.resolve();

  constructor(private readonly store: KeyValueStore = erasStore) {}

  async load(userId: string): Promise<PendingDecks> {
    await this.chain.catch(() => undefined);
    return (await this.store.get<PendingDecks>(USER_PREFIX + userId)) ?? NO_PENDING;
  }

  /** Changes what is kept; throws when the device keeps nothing (no IndexedDB, no room left). */
  change(userId: string, update: (state: PendingDecks) => PendingDecks): Promise<PendingDecks> {
    const key = USER_PREFIX + userId;
    const next = this.chain
      .catch(() => undefined)
      .then(() =>
        exclusive('eras-pending-decks', async () => {
          const state = update((await this.store.get<PendingDecks>(key)) ?? NO_PENDING);
          await this.store.set(key, state);
          const kept = await this.store.get<PendingDecks>(key);
          if (JSON.stringify(kept) !== JSON.stringify(state)) throw new Error('No se pudo guardar el mazo en este dispositivo');
          return state;
        }),
      );
    this.chain = next;
    return next;
  }

  /** Sends what waits (`only`: that deck's change). Stops without the server: the rest waits for the next time. */
  send(userId: string, server: DeckServer, only?: string): Promise<SendResult> {
    const next = this.sending.catch(() => undefined).then(() => exclusive('eras-pending-decks-send', () => this.sendAll(userId, server, only)));
    this.sending = next;
    return next;
  }

  private async sendAll(userId: string, server: DeckServer, only?: string): Promise<SendResult> {
    const result: SendResult = { sent: 0, copies: [], keptDecks: [], refused: [] };
    const first = await this.load(userId);
    const ids = only ? [currentDeckId(first, only)] : first.changes.map((c) => c.id);
    for (const id of ids) {
      const change = (await this.load(userId)).changes.find((c) => c.id === id);
      if (!change) continue;
      try {
        await this.sendOne(userId, server, change, result);
      } catch (e) {
        if (isUnreachable(e) || (e instanceof HttpErrorResponse && e.status === 401)) break;
        const why = apiErrorMessage(e, 'el servidor no lo aceptó');
        const at = currentDeckId(await this.load(userId), id);
        // Refused for good: nothing was created, so a later try starts again
        await this.change(userId, (s) => withMark(s, at, { error: why, attempted: false }));
        if (!change.error) result.refused.push({ name: change.deck.deckName, why });
      }
    }
    return result;
  }

  private async sendOne(userId: string, server: DeckServer, change: PendingDeck, result: SendResult): Promise<void> {
    if (change.kind === 'delete') return this.sendDelete(userId, server, change, result);
    if (change.kind === 'create') return this.sendCreate(userId, server, change, result);
    const current = await found(() => server.get(change.id));
    if (!current || (change.base !== null && deckFingerprint(current) !== change.base && deckFingerprint(current) !== deckFingerprint(change.deck))) {
      const as = current ? copyDeckName(change.deck.deckName) : change.deck.deckName;
      const id = newId();
      const state = await this.change(userId, (s) => asNewDeck(s, change, id, new Date().toISOString(), as));
      if (current) result.copies.push({ name: change.deck.deckName, as });
      const copy = state.changes.find((c) => c.id === id);
      return copy && copy.kind === 'create' ? this.sendCreate(userId, server, copy, result) : undefined;
    }
    const saved = await server.update(change.id, requestOf(change.deck));
    await this.taken(userId, change, { ...saved, id: saved.id ?? change.id }, result);
  }

  private async sendCreate(userId: string, server: DeckServer, change: PendingDeck, result: SendResult): Promise<void> {
    let saved = change.attempted ? await this.lookUp(userId, server, change) : null;
    if (saved && deckFingerprint(saved) !== deckFingerprint(change.deck)) saved = await server.update(saved.id, requestOf(change.deck));
    if (!saved) {
      await this.change(userId, (s) => withMark(s, change.id, { attempted: true }));
      saved = await server.create({ ...requestOf(change.deck), createdAt: change.createdAt });
    }
    await this.taken(userId, change, saved, result);
    // Loose if the deckbox is gone or does not answer: the deck itself is saved
    if (change.box) await server.file(saved.id, change.box).catch(() => undefined);
  }

  private async sendDelete(userId: string, server: DeckServer, change: PendingDeck, result: SendResult): Promise<void> {
    const local = isLocalDeckId(change.id);
    const current = local ? await this.lookUp(userId, server, change) : await found(() => server.get(change.id));
    if (current && !local && change.base !== null && deckFingerprint(current) !== change.base) result.keptDecks.push(current.deckName);
    else if (current) await found(() => server.delete(current.id));
    await this.taken(userId, change, null, result);
  }

  /** A deck whose creation was sent and never answered: the server's, if it was created (the same creation time). */
  private async lookUp(userId: string, server: DeckServer, change: PendingDeck): Promise<Deck | null> {
    const at = Date.parse(change.createdAt);
    return (await server.list(userId)).find((d) => !!d.createdAt && Date.parse(d.createdAt) === at) ?? null;
  }

  private async taken(userId: string, change: PendingDeck, saved: Deck | null, result: SendResult): Promise<void> {
    await this.change(userId, (s) => withTaken(s, change, saved));
    result.sent++;
  }
}

async function found<T>(ask: () => Promise<T>): Promise<T | null> {
  try {
    return await ask();
  } catch (e) {
    if (e instanceof HttpErrorResponse && e.status === 404) return null;
    throw e;
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What the player is told of it. */
export function sendText(r: SendResult): string | null {
  const parts: string[] = [];
  if (r.sent) parts.push(`${plural(r.sent, 'cambio', 'cambios')} de tus mazos sin conexión ${r.sent === 1 ? 'guardado' : 'guardados'} en tu cuenta`);
  for (const c of r.copies) parts.push(`«${c.name}» también cambió en otro dispositivo: tu versión quedó como «${c.as}»`);
  for (const name of r.keptDecks) parts.push(`«${name}» cambió en otro dispositivo y no se eliminó`);
  for (const f of r.refused) parts.push(`«${f.name}» sigue solo en este dispositivo: ${f.why}`);
  return parts.length ? parts.join(' · ') : null;
}

export const pendingDecks = new PendingDeckQueue();
