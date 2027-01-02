import { PreferenceSync } from '@core/preferences/preference-sync';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { RotateOverlayComponent } from '@core/layout/rotate-overlay.component';
import { NativeApp } from '@core/native/native-app';
import { AppFullscreen } from '@core/pwa/app-fullscreen';
import { AppScreen } from '@core/pwa/app-screen';
import { ConnectionService } from '@core/server/connection.service';
import { GameServerService } from '@core/server/game-server.service';
import { GameStartingComponent } from '@core/server/game-starting.component';
import { ServerWarmupService } from '@core/server/server-warmup.service';
import { WarmupScreenComponent } from '@core/server/warmup-screen.component';
import { CardBackService } from '@core/theme/card-back.service';
import { ThemeService } from '@core/theme/theme.service';
import { AppStart } from '@core/start/app-start';
import { StartPage } from '@features/start/start.page';

@Component({
  selector: 'eras-root',
  imports: [RouterOutlet, StartPage, WarmupScreenComponent, GameStartingComponent, RotateOverlayComponent],
  // The browser with a backend that sleeps (AWS): nothing loads until it is up (unless there is no connection: then
  // what works offline). The installed app is local-first: it opens on its start screen, which tells how connecting goes;
  // then it always shows the site, and the warm-up only while it connects (over the site, which stays as it was)
  template: `@if (connection.siteShown()) {
      <router-outlet />
    } @else {
      <eras-warmup-screen />
    }
    @if (start.shown()) {
      @defer (on immediate) {
        <eras-start-page />
      } @placeholder {
        <div class="start"></div>
      }
    } @else if (connection.warmupShown()) {
      <eras-warmup-screen class="over" />
    }
    @if (gameServer.shown()) {
      <eras-game-starting />
    }
    @if (connection.notice(); as notice) {
      <p class="notice" role="status">{{ notice }}</p>
    }
    <!-- (The start screen is fine held either way) -->
    @if (screen.installed && !start.shown()) {
      <eras-rotate-overlay />
    }`,
  styles: `
    .over {
      position: fixed;
      inset: 0;
      z-index: 1110;
    }
    .start {
      position: fixed;
      inset: 0;
      z-index: 1110;
      background: var(--color-hub-scrim);
    }
    .notice {
      position: fixed;
      inset: auto var(--space-4) max(var(--space-4), env(safe-area-inset-bottom));
      z-index: 1105;
      margin: 0 auto;
      max-inline-size: 36rem;
      padding: var(--space-2) var(--space-4);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      box-shadow: 0 4px 16px rgb(0 0 0 / 30%);
      color: var(--color-text);
      font-size: var(--font-size-sm);
      text-align: center;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  // Created at startup so the saved theme is applied before the first page renders
  protected readonly theme = inject(ThemeService);
  // Likewise the card back the player chose
  protected readonly cardBack = inject(CardBackService);
  protected readonly warmup = inject(ServerWarmupService);
  protected readonly connection = inject(ConnectionService);
  /** The installed app's start screen ("Jugar"). */
  protected readonly start = inject(AppStart);
  protected readonly gameServer = inject(GameServerService);
  protected readonly screen = inject(AppScreen);
  /** The player's preferences kept with their account (read on signing in, saved as they change). */
  private readonly preferences = inject(PreferenceSync);

  constructor() {
    // The browser checks (and wakes) the server now; the installed app only once the player connects
    this.connection.start();
    // The installed app: landscape, full screen, a layout that does not jump with the system bars
    this.screen.start();
    // A computer's installed app (the Windows one too): in full screen if the player chose it in Preferencias
    inject(AppFullscreen).start();
    // The Android app (only there): back button, updates, the card pictures' worker
    inject(NativeApp).start();
  }
}
