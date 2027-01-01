import { Injectable, computed, inject, signal } from '@angular/core';
import { apiErrorMessage } from '@core/http/api-error';
import { AuthService } from '@core/auth/auth.service';
import { OnlineStatus, isUnreachable } from '@core/server/online-status';
import { ServerAccess } from '@core/server/server-access';
import { firstValueFrom } from 'rxjs';
import { Deck, DeckSaveRequest } from './deck.model';
import { DeckBoxesApi } from './deckboxes.api';
import { DecksApi } from './decks.api';
import { NO_PENDING, PendingDecks, currentDeckId, isLocalDeckId, localDeckId, withDeleted, withPending, withSaved } from './pending-decks-rules';

/**
 * Public decks and the signed-in user's decks, cached until a save or delete invalidates them. The installed app before
 * connecting (ServerAccess), and any page without the connection, shows the player's decks kept on the device
 * (offline-library.ts) and reads them for real once connected. Saving or deleting then is kept on the device too
 * (pending-decks.ts) and sent when the server can be reached (sendPending).
 */
@Injectable({ providedIn: 'root' })
export class DecksStore {
  private readonly api = inject(DecksApi);
  private readonly boxesApi = inject(DeckBoxesApi);
  private readonly auth = inject(AuthService);
  private readonly access = inject(ServerAccess);
  private readonly network = inject(OnlineStatus);
  private publicLoaded = false;
  private mineOwner: string | null = null;

  readonly publicDecks = signal<Deck[]>([]);
  /** The player's decks as the server had them. */
  readonly serverDecks = signal<Deck[]>([]);
  /** The player's changes the server has not taken yet, and whose they are. */
  private readonly pending = signal<{ userId: string | null; state: PendingDecks }>({ userId: null, state: NO_PENDING });
  /** The player's decks with those changes. */
  readonly myDecks = computed(() => withPending(this.serverDecks(), this.pending().state));
  /** Whose decks `myDecks` holds (null until they are loaded): kept for playing offline (OfflineLibrarySync). */
  readonly myDecksOwner = signal<string | null>(null);
  /** Loads on their way (public and own decks load apart: one ending does not end the other's). */
  private readonly running = signal(0);
  readonly loading = computed(() => this.running() > 0);
  readonly error = signal<string | null>(null);
  /** A load on its way, shared by whoever asks for the same meanwhile (a page opened during the prefetch). */
  private publicPending: Promise<void> | null = null;
  private minePending: { userId: string; promise: Promise<void> } | null = null;

  loadPublic(force = false): Promise<void> {
    if (this.publicLoaded && !force) return Promise.resolve();
    if (!force && this.publicPending) return this.publicPending;
    const pending = this.run(async () => {
      this.publicDecks.set(await firstValueFrom(this.api.listPublic()));
      this.publicLoaded = true;
    }, 'No se pudieron cargar los mazos públicos').finally(() => {
      if (this.publicPending === pending) this.publicPending = null;
    });
    this.publicPending = pending;
    return pending;
  }

  loadMine(userId: string, force = false): Promise<void> {
    const pending = this.loadPending(userId);
    if (!this.reachable()) return Promise.all([pending, this.loadKept(userId)]).then(() => undefined);
    if (this.mineOwner === userId && !force) return pending;
    if (!force && this.minePending?.userId === userId) return this.minePending.promise;
    const promise = this.run(async () => {
      let decks: Deck[];
      try {
        decks = await firstValueFrom(this.api.listByUser(userId));
      } catch (e) {
        if (isUnreachable(e)) await this.loadKept(userId);
        if (this.keptFor === userId) return;
        throw e;
      }
      await pending;
      // Another account signed in meanwhile: its decks are not these
      if (this.minePending && this.minePending.userId !== userId) return;
      this.serverDecks.set(decks);
      this.myDecksOwner.set(userId);
      this.mineOwner = userId;
    }, 'No se pudieron cargar tus mazos').finally(() => {
      if (this.minePending?.promise === promise) this.minePending = null;
    });
    this.minePending = { userId, promise };
    return promise;
  }

  /** The server can be asked now (the installed app connected, and the network there). */
  private reachable(): boolean {
    return this.access.allowed() && this.network.online();
  }

  /** Whose decks kept on the device are shown (null: none). */
  private keptFor: string | null = null;

  /**
   * Without the server: the decks kept on the device for this player (not marked as loaded nor as theirs, so connecting
   * reads them and nothing is kept again from these).
   */
  private async loadKept(userId: string): Promise<void> {
    if (this.myDecksOwner() === userId) return;
    try {
      // Its own chunk: the first screen's code does not carry what reads the device's library
      const { offlineLibrary } = await import('../simulator/offline-library');
      const kept = await offlineLibrary.load(userId);
      if (this.myDecksOwner() === userId) return;
      if (kept || this.keptFor !== userId) this.serverDecks.set(kept?.decks ?? []);
      this.keptFor = kept ? userId : null;
    } catch {
      // Nothing kept (or no IndexedDB): no decks until connected
    }
  }

  private async loadPending(userId: string): Promise<void> {
    if (this.pending().userId === userId) return;
    try {
      const { pendingDecks } = await import('./pending-decks');
      const state = await pendingDecks.load(userId);
      if (this.pending().userId !== userId) this.pending.set({ userId, state });
    } catch {
      // Nothing kept
    }
  }

  /** A player's decks with their changes the server has not taken yet (also when this visit has not loaded them). */
  async withChanges(userId: string, decks: readonly Deck[]): Promise<Deck[]> {
    await this.loadPending(userId);
    return this.pending().userId === userId ? withPending(decks, this.pending().state) : [...decks];
  }

  /** The deck's id now (a deck made on the device gets the server's once it is sent). */
  currentId(id: string): string {
    return currentDeckId(this.pending().state, id);
  }

  /** How many decks have changes only on this device, and why the server refused them (those it did). */
  readonly unsent = computed(() => {
    const changes = this.pending().state.changes;
    return { count: changes.length, refused: changes.filter((c) => c.error).map((c) => ({ name: c.deck.deckName, why: c.error ?? '' })) };
  });

  /** The deck has changes that are only on this device. */
  waiting(id: string | null): boolean {
    if (!id) return false;
    const now = this.currentId(id);
    return this.pending().state.changes.some((c) => c.id === now);
  }

  async getDeck(id: string): Promise<Deck> {
    const userId = this.auth.user()?.id;
    if (userId) await this.loadPending(userId);
    const target = this.currentId(id);
    const change = this.pending().state.changes.find((c) => c.id === target);
    if (change?.kind === 'delete' || (!change && isLocalDeckId(target))) throw new Error('Ese mazo ya no existe');
    if (change) return change.deck;
    let error: unknown = null;
    if (this.reachable()) {
      try {
        return await firstValueFrom(this.api.get(target));
      } catch (e) {
        if (!isUnreachable(e)) throw e;
        error = e;
      }
    }
    if (userId) await this.loadKept(userId);
    const kept = this.serverDecks().find((d) => d.id === target);
    if (kept) return kept;
    throw error ?? new Error('Ese mazo no está guardado en este dispositivo: conéctate para verlo.');
  }

  /**
   * Creates or updates; returns the saved deck. Without the server it is kept on the device and sent later (`waiting`).
   * `box`: the deckbox a new deck goes into. Throws a readable message on failure.
   */
  async save(id: string | null, request: DeckSaveRequest, box: string | null = null): Promise<Deck> {
    const userId = request.userId;
    await this.loadPending(userId);
    const target = id && this.currentId(id);
    const createdAt = new Date().toISOString();
    const queued = target !== null && (isLocalDeckId(target) || this.waiting(target));
    let attempted = false;
    if (!queued && this.reachable()) {
      try {
        const saved = await firstValueFrom(target ? this.api.update(target, request) : this.api.create({ ...request, createdAt }));
        this.keepServerDeck({ ...request, ...saved, id: saved.id ?? target });
        this.invalidate();
        if (!target && box) await this.fileIn(saved.id, box);
        return saved;
      } catch (e) {
        // (Only the player's own decks wait on the device: not the system's, edited by an administrator)
        const mine = !target || this.serverDecks().some((d) => d.id === target);
        if (!isUnreachable(e) || !mine) throw new Error(apiErrorMessage(e, 'No se pudo guardar el mazo'), { cause: e });
        attempted = true;
      }
    }
    if (target && !queued) {
      await this.loadKept(userId);
      if (!this.serverDecks().some((d) => d.id === target)) throw new Error('Sin internet: ese mazo no se puede guardar en este dispositivo.');
    }
    const key = target ?? localDeckId(crypto.getRandomValues(new Uint32Array(4)).join(''));
    const server = this.serverDecks().find((d) => d.id === key) ?? null;
    await this.change(userId, (s) => withSaved(s, { id: key, request, server, createdAt, attempted, box }));
    if (queued && this.reachable()) await this.sendNow(userId, key);
    return this.deckNow(key) ?? { ...request, id: key };
  }

  /** The deck as the player has it now, under the id it has now. */
  private deckNow(id: string): Deck | null {
    const now = this.currentId(id);
    return this.myDecks().find((d) => d.id === now) ?? null;
  }

  private keepServerDeck(deck: Deck): void {
    if (deck.systemDeck) return;
    this.serverDecks.update((list) => (list.some((d) => d.id === deck.id) ? list.map((d) => (d.id === deck.id ? { ...d, ...deck } : d)) : [...list, deck]));
  }

  private async fileIn(deckId: string, box: string): Promise<void> {
    await firstValueFrom(this.boxesApi.moveDeck(deckId, box)).catch(() => undefined);
  }

  private async change(userId: string, update: (state: PendingDecks) => PendingDecks): Promise<void> {
    const { pendingDecks } = await import('./pending-decks');
    this.pending.set({ userId, state: await pendingDecks.change(userId, update) });
  }

  /** Sends one deck's change now; throws what the server said if it refused it. */
  private async sendNow(userId: string, id: string): Promise<void> {
    await this.send(userId, id);
    const now = this.currentId(id);
    const error = this.pending().state.changes.find((c) => c.id === now)?.error;
    if (error) throw new Error(error);
  }

  /** Sends the changes made without the server (OfflineLibrarySync, each time it can be reached), and says so. */
  async sendPending(userId: string): Promise<void> {
    await this.loadPending(userId);
    if (!this.pending().state.changes.length) return;
    const { sendText } = await import('./pending-decks');
    const text = sendText(await this.send(userId));
    if (text) void import('../simulator/offline-games-upload').then((m) => m.showNotice(text));
  }

  private async send(userId: string, only?: string) {
    const { pendingDecks } = await import('./pending-decks');
    const result = await pendingDecks.send(
      userId,
      {
        list: (user) => firstValueFrom(this.api.listByUser(user)),
        get: (id) => firstValueFrom(this.api.get(id)),
        create: (request) => firstValueFrom(this.api.create(request)),
        update: (id, request) => firstValueFrom(this.api.update(id, request)),
        delete: (id) => firstValueFrom(this.api.delete(id)),
        file: (deckId, boxId) => firstValueFrom(this.boxesApi.moveDeck(deckId, boxId)),
      },
      only,
    );
    const state = await pendingDecks.load(userId);
    if (result.sent) {
      // The decks as the server has them now, before the changes stop covering the old ones
      this.publicLoaded = false;
      const decks = await firstValueFrom(this.api.listByUser(userId)).catch(() => null);
      if (decks) {
        this.serverDecks.set(decks);
        this.myDecksOwner.set(userId);
        this.mineOwner = userId;
      } else this.mineOwner = null;
    }
    this.pending.set({ userId, state });
    return result;
  }

  /** simulator_admin: the deck goes into (or out of) the bot's pool for ranked Modo solo; returns it saved. */
  async setBotDeck(id: string, botDeck: boolean): Promise<Deck> {
    try {
      return await firstValueFrom(this.api.setBotDeck(id, botDeck));
    } catch (e) {
      throw new Error(apiErrorMessage(e, 'No se pudo cambiar el mazo del bot'), { cause: e });
    }
  }

  async delete(id: string): Promise<void> {
    const userId = this.auth.user()?.id;
    if (userId) await this.loadPending(userId);
    const target = this.currentId(id);
    const deck = this.myDecks().find((d) => d.id === target);
    const queued = isLocalDeckId(target) || this.waiting(target);
    if (!queued && this.reachable()) {
      try {
        await firstValueFrom(this.api.delete(target));
        this.serverDecks.update((list) => list.filter((d) => d.id !== target));
        this.publicDecks.update((list) => list.filter((d) => d.id !== target));
        return;
      } catch (e) {
        if (!isUnreachable(e) || !deck) throw new Error(apiErrorMessage(e, 'No se pudo eliminar el mazo'), { cause: e });
      }
    }
    if (!userId || !deck) throw new Error('Sin internet: conéctate para eliminar ese mazo.');
    const server = this.serverDecks().find((d) => d.id === target) ?? null;
    await this.change(userId, (s) => withDeleted(s, deck, server));
    if (queued && this.reachable()) await this.sendNow(userId, target);
    this.publicDecks.update((list) => list.filter((d) => d.id !== target));
  }

  /**
   * The player's decks changed on the server without this store (a structure deck bought becomes one of theirs): read
   * again the next time they are asked for.
   */
  forgetMine(): void {
    this.mineOwner = null;
  }

  private invalidate(): void {
    this.publicLoaded = false;
    this.mineOwner = null;
  }

  private async run(task: () => Promise<void>, fallback: string): Promise<void> {
    this.running.update((n) => n + 1);
    this.error.set(null);
    try {
      await task();
    } catch (e) {
      this.error.set(apiErrorMessage(e, fallback));
    } finally {
      this.running.update((n) => Math.max(0, n - 1));
    }
  }
}
