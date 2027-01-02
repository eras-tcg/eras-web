import { Injectable, inject, signal } from '@angular/core';
import { CanActivateChildFn } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { ServerAccess, isServerlessPage } from '../server/server-access';

/** This visit already went through the start screen (a reload does not show it again; opening the app does). */
const ENTERED_KEY = 'eras-entered';
/** The app reloaded itself to take a new version in the middle of "Jugar": it goes on by itself. */
const RESUME_KEY = 'eras-start-resume';

/**
 * The installed app's start screen ("Jugar" / "Jugar sin conexión", features/start): it is what opens, over the site,
 * and nothing of the site shows nor asks anything until the player chooses. The router waits meanwhile (startGuard), so
 * what was being opened (a room's link) opens afterwards. The browser has no start screen.
 */
@Injectable({ providedIn: 'root' })
export class AppStart {
  private readonly installed = inject(ServerAccess).mode === 'app';
  private readonly shownState = signal(this.installed && read(ENTERED_KEY) !== '1');
  /** The start screen is up. */
  readonly shown = this.shownState.asReadonly();
  private waiting: (() => void)[] = [];

  /** Resolves once the player went past the start screen (at once when it is not up). */
  entered(): Promise<void> {
    return this.shown() ? new Promise((resolve) => this.waiting.push(resolve)) : Promise.resolve();
  }

  /** The player goes into the site. */
  enter(): void {
    write(ENTERED_KEY, '1');
    write(RESUME_KEY, null);
    this.shownState.set(false);
    const waiting = this.waiting;
    this.waiting = [];
    for (const go of waiting) go();
  }

  /** Back to the start screen. */
  open(): void {
    if (!this.installed) return;
    write(ENTERED_KEY, null);
    this.shownState.set(true);
  }

  /** The page is about to reload with a new version: "Jugar" goes on by itself afterwards. */
  willResume(): void {
    write(RESUME_KEY, '1');
  }

  /** Whether "Jugar" was interrupted by that reload (asked once). */
  takeResume(): boolean {
    const resume = read(RESUME_KEY) === '1';
    write(RESUME_KEY, null);
    return resume;
  }
}

/**
 * Before any screen: waits for the start screen (the installed app), but for a page that needs nothing (the download
 * page). Nobody signed in and no connection (signed out while playing without it): back to the start screen, where
 * signing in begins.
 */
export const startGuard: CanActivateChildFn = async (_route, state) => {
  const start = inject(AppStart);
  const stranded = !inject(ServerAccess).allowed() && !inject(AuthService).isAuthenticated();
  if (isServerlessPage(state.url)) {
    if (start.shown()) start.enter();
  } else if (stranded) start.open();
  await start.entered();
  return true;
};

function read(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // Unavailable: a reload shows the start screen again
  }
}
