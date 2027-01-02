import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { environment } from '@env';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { BACKGROUND } from '../http/busy';
import { ServerAccess } from './server-access';

/** Whether the rooms are up; asked with the session while they are off, it also has them started (DriveManager's RoleFilter). */
const HEALTH = `${environment.apiBaseUrl}/api/simulator/health`;
const POLL_MS = 2000;
const GIVE_UP_MS = 3 * 60_000;

/** The rooms run apart from the rest of the server and are off while nobody plays: what the server says then. */
export function isGameOff(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 409 && (error.error as { code?: string } | null)?.code === 'GAME_OFF';
}

/**
 * The game's part of the server, which starts when someone needs it (about half a minute) while the rest of the site
 * goes on. One wait at a time, shared by every request that found it off (gameInterceptor); the player sees it
 * (GameStartingComponent) only when they asked for a room themselves. A server in one piece never says it is off, so
 * nothing of this shows.
 */
@Injectable({ providedIn: 'root' })
export class GameServerService {
  private readonly auth = inject(AuthService);
  private readonly access = inject(ServerAccess);

  /** It is being started. */
  readonly starting = signal(false);
  /** Seconds waited. */
  readonly waited = signal(0);
  /** Requests the player waits for. */
  private readonly watched = signal(0);
  readonly shown = computed(() => this.starting() && this.watched() > 0);
  private running: Promise<boolean> | null = null;
  private readonly cancels = new Set<() => void>();

  /** Resolves true once the rooms are up; false when they did not start, or (`watched`) the player cancelled. */
  whenReady(watched: boolean): Promise<boolean> {
    this.running ??= this.run().finally(() => (this.running = null));
    if (!watched) return this.running;
    this.watched.update((n) => n + 1);
    let cancel: () => void = () => undefined;
    const cancelled = new Promise<boolean>((resolve) => (cancel = () => resolve(false)));
    this.cancels.add(cancel);
    return Promise.race([this.running, cancelled]).finally(() => {
      this.cancels.delete(cancel);
      this.watched.update((n) => n - 1);
    });
  }

  /** The player does not wait any more (the game may go on starting; it goes off by itself). */
  cancel(): void {
    for (const cancel of [...this.cancels]) cancel();
  }

  private async run(): Promise<boolean> {
    const started = Date.now();
    this.waited.set(0);
    this.starting.set(true);
    try {
      // (Disconnected meanwhile, the installed app stops asking)
      while (Date.now() - started < GIVE_UP_MS && this.access.allowed()) {
        if (await this.up()) return true;
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        this.waited.set(Math.round((Date.now() - started) / 1000));
      }
      return false;
    } finally {
      this.starting.set(false);
    }
  }

  private async up(): Promise<boolean> {
    try {
      const headers = { Authorization: `Bearer ${this.auth.token() ?? ''}` };
      const response = await fetch(HEALTH, { headers, cache: 'no-store', signal: AbortSignal.timeout(5000) });
      return response.ok;
    } catch {
      return false;
    }
  }
}

/** Whether the player is waiting for this request (a room of theirs); lists, searches resumed and offline games wait unseen. */
export function playerWaits(method: string, url: string, background: boolean): boolean {
  if (background || url.includes('/offline-games')) return false;
  return method !== 'GET' || /\/rooms\/[^/?]+/.test(url);
}

/** A request for the rooms that finds them off waits for them to start and is sent again (leaving the queue is not: there is none). */
export const gameInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.includes('/api/simulator/')) return next(req);
  const game = inject(GameServerService);
  return next(req).pipe(
    catchError((error: unknown) => {
      if (!isGameOff(error) || req.method === 'DELETE') return throwError(() => error);
      return from(game.whenReady(playerWaits(req.method, req.url, req.context.get(BACKGROUND)))).pipe(
        switchMap((ready) => (ready ? next(req) : throwError(() => error))),
      );
    }),
  );
};
