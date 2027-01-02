import { DestroyRef, Injectable, Injector, effect, inject, untracked } from '@angular/core';
import { AuthService } from '@core/auth/auth.service';
import { PREFETCH_AFTER_MS } from '@core/navigation/preloading';
import { OnlineStatus } from '@core/server/online-status';
import { ServerAccess } from '@core/server/server-access';
import { CardsStore } from '../cards/cards.store';
import { DecksStore } from '../decks/decks.store';
import { EditionsStore } from '../editions/editions.store';
import { HomeStore } from '../home/home.store';

/**
 * The data most screens use, read in the background a moment after someone signs in (the card catalog, the
 * editions, the home's news, their decks): the screens then open with it. Each store shares a read already on its way,
 * so a screen opened meanwhile does not ask again. Without the connection nothing is asked (it would only fail): it is
 * read once the connection is back. The installed app reads it once the player connects (ServerAccess). Their decks and the cards those need are also kept on the device for playing
 * offline (OfflineLibrarySync); signing out deletes them.
 */
@Injectable({ providedIn: 'root' })
export class DataPrefetch {
  private readonly auth = inject(AuthService);
  private readonly network = inject(OnlineStatus);
  private readonly access = inject(ServerAccess);
  private readonly cards = inject(CardsStore);
  private readonly editions = inject(EditionsStore);
  private readonly home = inject(HomeStore);
  private readonly decks = inject(DecksStore);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const id = this.auth.user()?.id ?? null;
      const online = this.network.online();
      // The installed app before connecting asks nothing (local-first); connecting reads it all and syncs the decks
      const allowed = this.access.allowed();
      untracked(() => {
        clearTimeout(this.timer);
        if (id && online && allowed) this.timer = setTimeout(() => this.fetch(id), PREFETCH_AFTER_MS);
      });
    });
    this.auth.onSignOut(() => void import('../simulator/offline-library').then((m) => m.offlineLibrary.clear()));
  }

  /** Runs what a chunk brings, unless the app was closed while it loaded (its injector answers nothing by then). */
  private whenLoaded<T>(chunk: Promise<T>, run: (module: T) => void): void {
    void chunk.then((module) => {
      if (!this.destroyRef.destroyed) run(module);
    });
  }

  private fetch(userId: string): void {
    void this.editions.load();
    void this.home.load();
    void this.decks.loadMine(userId);
    void this.cards.load();
    // Its own chunk: what keeps the decks for offline is not part of the first screen's code
    this.whenLoaded(import('../simulator/offline-library-sync'), (m) => this.injector.get(m.OfflineLibrarySync));
    // Likewise what keeps the cards and the app up to date while it is open
    this.whenLoaded(import('../freshness/freshness'), (m) => this.injector.get(m.Freshness).watch());
  }
}
