import { DestroyRef, Injectable, Injector, effect, inject, untracked } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { OnlineStatus } from '@core/server/online-status';
import { ServerAccess } from '@core/server/server-access';
import { ServerWarmupService } from '@core/server/server-warmup.service';
import { VersionService } from '@core/version/version.service';
import { CardsStore } from '../cards/cards.store';
import { EditionsStore } from '../editions/editions.store';
import { publishedCards } from '../simulator/published-cards';
import { CATALOG_GAP_MS, Moment, QUIET_AFTER_MS, SITE_GAP_MS, TIMER_MS, dueNow, momentOf } from './freshness-rules';

/**
 * Keeps what the player has up to date while they are connected, at the moments that matter (freshness-rules): back on
 * the app, back on the menu, a game over, going to the online rooms and every few minutes. What is asked:
 * - the site (static files on the CDN, a few bytes): the app's version and the published cards' number, whose file comes
 *   only when it changed;
 * - the server: the card catalog and the editions (about 165 KB compressed), taken only if something changed. New
 *   pictures have a new address, so they come with it (and OfflineLibrarySync keeps both on the device).
 * Never over a game, and never waking up a server that went to sleep, nor keeping it awake when nobody is touching the app
 * (any request of a signed-in player counts as somebody using it).
 */
@Injectable({ providedIn: 'root' })
export class Freshness {
  private readonly auth = inject(AuthService);
  private readonly access = inject(ServerAccess);
  private readonly network = inject(OnlineStatus);
  private readonly warmup = inject(ServerWarmupService);
  private readonly version = inject(VersionService);
  private readonly cards = inject(CardsStore);
  private readonly editions = inject(EditionsStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private watching = false;
  private lastSite: number | null = null;
  private lastCatalog: number | null = null;
  private lastTouch = Date.now();

  watch(): void {
    if (this.watching) return;
    this.watching = true;
    // Everything was read when the visit began (or just now, connecting)
    if (this.access.allowed()) {
      this.lastSite ??= Date.now();
      this.lastCatalog ??= Date.now();
    }
    let url = this.router.url;
    const sub = this.router.events.subscribe((e) => {
      if (!(e instanceof NavigationEnd)) return;
      const moment = momentOf(url, e.urlAfterRedirects);
      url = e.urlAfterRedirects;
      if (moment) void this.check(moment);
    });
    const onVisible = () => document.visibilityState === 'visible' && void this.check('resume');
    const onTouch = () => (this.lastTouch = Date.now());
    document.addEventListener('visibilitychange', onVisible);
    for (const event of ['pointerdown', 'keydown'] as const) document.addEventListener(event, onTouch, { capture: true, passive: true });
    const timer = setInterval(() => document.visibilityState === 'visible' && void this.check('timer'), TIMER_MS);
    // Connected again from inside ("Conectar"): what was read before may be old
    effect(
      () => {
        if (this.access.allowed() && this.network.online() && this.warmup.ready()) untracked(() => void this.check('connected'));
      },
      { injector: this.injector },
    );
    this.destroyRef.onDestroy(() => {
      sub.unsubscribe();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      for (const event of ['pointerdown', 'keydown'] as const) document.removeEventListener(event, onTouch, { capture: true });
    });
  }

  /** "Jugar": everything now, before going in (the version was looked at just before). */
  async enter(): Promise<void> {
    const now = Date.now();
    this.lastSite = now;
    this.lastCatalog = now;
    await Promise.all([publishedCards.refresh(), this.cards.refresh(), this.editions.refresh()]);
  }

  async check(moment: Moment): Promise<void> {
    if (!this.auth.user() || !this.access.allowed() || !this.network.online()) return;
    const now = Date.now();
    const state = { moment, now, url: this.router.url, idleFor: now - this.lastTouch };
    if (dueNow({ ...state, last: this.lastSite, gap: SITE_GAP_MS })) {
      this.lastSite = now;
      void this.version.check();
      void publishedCards.refresh();
    }
    if (state.idleFor > QUIET_AFTER_MS && moment === 'timer') return;
    if (!dueNow({ ...state, last: this.lastCatalog, gap: CATALOG_GAP_MS })) return;
    const previous = this.lastCatalog;
    this.lastCatalog = now;
    // Asleep: it is not woken up for this; asked again at the next moment
    if (!(await this.warmup.answers())) {
      this.lastCatalog = previous;
      return;
    }
    await Promise.all([this.cards.refresh(), this.editions.refresh()]);
  }
}
