import { Injectable, Injector, effect, inject, untracked } from '@angular/core';
import { AuthService } from '@core/auth/auth.service';
import { OnlineStatus } from '@core/server/online-status';
import { ServerAccess } from '@core/server/server-access';
import { ServerWarmupService } from '@core/server/server-warmup.service';
import { CardsStore } from '../cards/cards.store';
import { CollectionStore } from '../collection/collection.store';
import { DeckBoxesStore } from '../decks/deckboxes.store';
import { DecksStore } from '../decks/decks.store';
import { libraryRecord, offlineLibrary } from './offline-library';
import { publishedCards } from './published-cards';

/** A burst of changes (a deck saved, the catalog and the decks arriving one after the other) is written once. */
const SAVE_AFTER_MS = 1500;

/**
 * Keeps the signed-in player's decks, collection and deckboxes, and the card catalog, on this device whenever they are
 * loaded with the connection (DataPrefetch loads both after signing in), so "Modo solo sin conexión" offers them after
 * a reload or an offline start. Made (lazily) by DataPrefetch once the player is connected. It also sends the games
 * played offline against the bot since, to be counted (OfflineGamesUpload, its own chunk), and the decks changed
 * meanwhile (DecksStore.sendPending): each time the server can be reached again, and the games after each sync too.
 */
@Injectable({ providedIn: 'root' })
export class OfflineLibrarySync {
  private readonly auth = inject(AuthService);
  private readonly decks = inject(DecksStore);
  private readonly cards = inject(CardsStore);
  private readonly collection = inject(CollectionStore);
  private readonly boxes = inject(DeckBoxesStore);
  private readonly access = inject(ServerAccess);
  private readonly network = inject(OnlineStatus);
  private readonly warmup = inject(ServerWarmupService);
  private readonly injector = inject(Injector);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const userId = this.auth.user()?.id ?? null;
      // Each time the server can be asked again: signing in, connecting, the internet back, the server awake
      const reachable = this.access.allowed() && this.network.online() && this.warmup.ready();
      if (userId && reachable) untracked(() => void this.send(userId));
    });
    effect(() => {
      const userId = this.auth.user()?.id ?? null;
      const owner = this.decks.myDecksOwner();
      // Read so a deck saved or deleted is kept again
      this.decks.serverDecks();
      this.collection.collection();
      this.boxes.boxes();
      const images = this.cards.imageList();
      const meta = this.cards.metaList();
      untracked(() => {
        clearTimeout(this.timer);
        if (!userId || owner !== userId || !images.length || !meta.length || !this.cards.complete()) return;
        this.timer = setTimeout(() => void this.save(userId), SAVE_AFTER_MS);
      });
    });
  }

  private async save(userId: string): Promise<void> {
    // Signed out (or another account) meanwhile: not these decks
    if (this.auth.user()?.id !== userId || this.decks.myDecksOwner() !== userId) return;
    await offlineLibrary.save(
      libraryRecord(userId, {
        decks: this.decks.serverDecks(),
        images: this.cards.imageList(),
        meta: this.cards.metaList(),
        ref: this.cards.ref(),
        unprogrammed: this.cards.unprogrammed(),
        collection: this.collection.collection(),
        boxes: this.boxes.ownerId() === userId ? this.boxes.boxes() : (await offlineLibrary.load(userId))?.boxes,
      }),
    );
    this.sendGames(userId);
    // The published cards too, so a later start without the connection plays with them
    void publishedCards.refresh();
    // The pictures for offline, kept by themselves in the installed app or when the player asked (its own chunk)
    import('./offline-pictures-auto')
      .then((m) => this.injector.get(m.OfflinePicturesAuto).run())
      .catch(() => undefined);
  }

  /** What was done without the connection: the decks first (a game may have been played with one), then the games. */
  private async send(userId: string): Promise<void> {
    await this.decks.sendPending(userId).catch((e: unknown) => console.warn('[mazos sin conexión]', e));
    // What the device's copy covered while the server could not be reached, for real
    void this.decks.loadMine(userId);
    void this.cards.load();
    void this.boxes.load(userId);
    this.sendGames(userId);
  }

  private sendGames(userId: string): void {
    // (The page may be gone meanwhile: then nothing is sent)
    import('./offline-games-upload')
      .then((m) => this.injector.get(m.OfflineGamesUpload).send(userId))
      .catch(() => undefined);
  }
}
