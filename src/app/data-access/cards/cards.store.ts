import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { apiErrorMessage } from '@core/http/api-error';
import { AuthService } from '@core/auth/auth.service';
import { OnlineStatus, isUnreachable } from '@core/server/online-status';
import { ServerAccess } from '@core/server/server-access';
import { firstValueFrom } from 'rxjs';
import { CardMeta, CardRefData, CatalogCard, DriveCard } from './card.model';
import { cardImageUrl, cardShineUrl, filterOptions, mergeCards } from './card-rules';
import { CardsApi } from './cards.api';
import { SharedLoad } from '../shared/shared-load';

/**
 * Whole card catalog (images + metadata + reference data), loaded once and shared. The installed app before connecting
 * (ServerAccess), and any page without the connection, has the one kept on the device the last time
 * (offline-library.ts); connecting reads it again.
 */
@Injectable({ providedIn: 'root' })
export class CardsStore {
  private readonly api = inject(CardsApi);
  private readonly access = inject(ServerAccess);
  private readonly auth = inject(AuthService);
  private readonly network = inject(OnlineStatus);

  private readonly images = signal<DriveCard[]>([]);
  private readonly meta = signal<CardMeta[]>([]);
  private loaded = false;
  private readonly loader = new SharedLoad(() => this.fetch(), () => this.loaded);

  constructor() {
    // The catalog depends on who asks (cards in testing need a permission): another user reads it again
    let user: string | null | undefined;
    effect(() => {
      const now = this.auth.user()?.id ?? null;
      if (user !== undefined && now !== user && this.loaded) void this.load(true);
      user = now;
    });
  }

  /** The whole catalog was read from the server in this visit (not the device's copy). */
  complete(): boolean {
    return this.loaded;
  }

  readonly ref = signal<CardRefData | null>(null);
  /** What the simulator does not run yet, by metadata id (cards fully programmed are not here). */
  readonly unprogrammed = signal<Readonly<Record<string, string>>>({});
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly cards = computed(() => mergeCards(this.images(), this.meta()));
  /** Raw lists, for administration (metadata without image, same-name prefill). */
  readonly metaList = this.meta.asReadonly();
  readonly imageList = this.images.asReadonly();
  readonly options = computed(() => filterOptions(this.cards(), this.meta(), this.ref()));
  /** Each card picture (its address without version) and where that card shines, for the cards that have a shine. */
  readonly shineByImage = computed(() => {
    const out = new Map<string, string>();
    for (const card of this.cards()) {
      const shine = cardShineUrl(card.meta);
      const image = cardImageUrl(card);
      if (shine && image) out.set(image.split(/[?#]/)[0], shine);
    }
    return out;
  });

  /** What of this card the simulator does not run yet, or null (also null without metadata). */
  unprogrammedOf(card: CatalogCard): string | null {
    return (card.meta && this.unprogrammed()[card.meta.id]) || null;
  }

  /**
   * Asks again which cards the simulator does not run: published cards enter the server while the page is open. Without an
   * answer, the ones known stay.
   */
  async refreshUnprogrammed(): Promise<void> {
    if (!this.access.allowed()) return;
    await this.load();
    const now = await firstValueFrom(this.api.listUnprogrammed()).catch(() => null);
    if (now) this.unprogrammed.set(now);
  }

  /** One card's metadata as saved elsewhere (admin), without loading the whole catalog again. */
  replaceMeta(meta: CardMeta): void {
    this.meta.update((list) => list.map((m) => (m.id === meta.id ? meta : m)));
  }

  /** After reference data changes elsewhere (admin), so filters and keyword texts update. */
  setRef(ref: CardRefData): void {
    this.ref.set(ref);
  }

  /** Loads it unless already loaded; a load already on its way is shared (a page opened during the prefetch waits for it). */
  load(force = false): Promise<void> {
    if (!this.access.allowed() || !this.network.online()) return this.loadKept();
    return this.loader.run(force);
  }

  /** Without the server: the catalog kept on the device (not marked as loaded). */
  private async loadKept(): Promise<void> {
    const userId = this.auth.user()?.id;
    if (!userId || this.loaded) return;
    try {
      // Its own chunk: the first screen's code does not carry what reads the device's library
      const { offlineLibrary } = await import('../simulator/offline-library');
      const kept = await offlineLibrary.load(userId);
      if (kept && !this.loaded) {
        this.images.set(kept.images);
        this.meta.set(kept.meta);
        this.ref.set(kept.ref ?? null);
        this.unprogrammed.set(kept.unprogrammed ?? {});
        this.error.set(null);
      } else if (!kept && !this.network.online() && !this.images().length) {
        this.error.set('Sin internet: las cartas se guardan en este dispositivo la primera vez que te conectas.');
      }
    } catch {
      // Nothing kept (or no IndexedDB): no cards until connected
    }
  }

  private async fetch(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [images, meta, ref, unprogrammed] = await Promise.all([
        firstValueFrom(this.api.listImages()),
        firstValueFrom(this.api.listMeta()),
        // Reference data only adds filter options and keyword descriptions; the page works without it
        firstValueFrom(this.api.getRef()).catch(() => null),
        // Only a warning per card: without it the catalog still works
        firstValueFrom(this.api.listUnprogrammed()).catch(() => ({})),
      ]);
      this.images.set(images);
      this.meta.set(meta);
      this.ref.set(ref);
      this.unprogrammed.set(unprogrammed);
      this.loaded = true;
    } catch (e) {
      if (isUnreachable(e)) await this.loadKept();
      if (!this.images().length) this.error.set(apiErrorMessage(e, 'No se pudieron cargar las cartas'));
    } finally {
      this.loading.set(false);
    }
  }
}
