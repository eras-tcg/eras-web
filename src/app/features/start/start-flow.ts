import { Injectable, inject, signal } from '@angular/core';
import { AuthService } from '@core/auth/auth.service';
import { ConnectionService } from '@core/server/connection.service';
import { OnlineStatus } from '@core/server/online-status';
import { AppStart } from '@core/start/app-start';
import { VersionService } from '@core/version/version.service';
import { Freshness } from '@data/freshness/freshness';
import { SessionCheck } from '@core/auth/session-check';

/** What "Jugar" is doing, in order. */
export type StartStep = 'update' | 'server' | 'account' | 'cards';

export type StartState =
  | { kind: 'idle' }
  | { kind: 'working'; step: StartStep }
  /** It could not go on: try again, or play without the connection. */
  | { kind: 'failed'; message: string }
  /** This app is too old for the site: the new one has to be installed (its address). */
  | { kind: 'outdated'; apk: string }
  /** "Jugar sin conexión" without an account on this device. */
  | { kind: 'noAccount' };

/** The new version is waited for this long at most (the server is starting meanwhile, which takes longer). */
const UPDATE_WAIT_MS = 45_000;
/** The reload with the new version does not come: the app goes on as it is. */
const RELOAD_WAIT_MS = 10_000;
/** The cards are waited for this long at most; then they arrive with the game open. */
const CARDS_WAIT_MS = 15_000;

const NO_INTERNET = 'No hay internet en este dispositivo.';
const NO_ANSWER = 'El servidor no respondió.';

/**
 * The start screen's two ways in. "Jugar": takes the latest version, starts the server (both at once: the server takes
 * about a minute), checks the account and brings the cards up to date, then goes in (or to the login). "Jugar sin
 * conexión": goes in with what the device keeps and asks nothing to anybody.
 */
@Injectable({ providedIn: 'root' })
export class StartFlow {
  private readonly start = inject(AppStart);
  private readonly connection = inject(ConnectionService);
  private readonly version = inject(VersionService);
  private readonly auth = inject(AuthService);
  private readonly session = inject(SessionCheck);
  private readonly network = inject(OnlineStatus);
  private readonly freshness = inject(Freshness);

  private readonly stateSignal = signal<StartState>({ kind: 'idle' });
  readonly state = this.stateSignal.asReadonly();
  /** Changes when the player chooses again: what was under way does nothing more. */
  private run = 0;

  /** Somebody can play here: their session, unless it expired. */
  signedIn(): boolean {
    return this.auth.isAuthenticated() && !this.auth.sessionExpired();
  }

  async play(): Promise<void> {
    const run = ++this.run;
    const gone = () => run !== this.run;
    if (!this.network.online()) return this.fail(NO_INTERNET);
    this.step('update');
    // The server starts meanwhile
    const connecting = this.connection.connect();
    if (await this.version.updateNow(UPDATE_WAIT_MS, () => this.start.willResume())) {
      await wait(RELOAD_WAIT_MS);
    }
    if (gone()) return;
    const apk = this.version.appUpdate();
    if (apk) {
      this.connection.leave();
      this.stateSignal.set({ kind: 'outdated', apk });
      return;
    }
    this.step('server');
    const result = await connecting;
    if (gone()) return;
    if (result === 'offline') return this.fail(NO_INTERNET);
    if (result === 'failed' || result === 'cancelled') return this.fail(NO_ANSWER);
    if (this.auth.isAuthenticated()) {
      this.step('account');
      // No longer valid: signed out, on the way to the login
      await this.session.check();
      if (gone()) return;
    }
    if (this.auth.isAuthenticated()) {
      this.step('cards');
      await Promise.race([this.freshness.enter().catch(() => undefined), wait(CARDS_WAIT_MS)]);
      if (gone()) return;
    }
    this.go();
  }

  offline(): void {
    this.run++;
    this.connection.leave();
    if (!this.auth.isAuthenticated()) {
      this.stateSignal.set({ kind: 'noAccount' });
      return;
    }
    this.go();
  }

  private go(): void {
    this.start.enter();
    this.stateSignal.set({ kind: 'idle' });
  }

  private step(step: StartStep): void {
    this.stateSignal.set({ kind: 'working', step });
  }

  private fail(message: string): void {
    this.connection.leave();
    this.stateSignal.set({ kind: 'failed', message });
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
