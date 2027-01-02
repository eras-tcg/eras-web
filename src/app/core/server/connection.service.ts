import { Location } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { CanActivateChildFn, NavigationStart, Router } from '@angular/router';
import { filter, take } from 'rxjs';
import { ModalService } from '@ui/surfaces/modal/modal.service';
import { AuthService } from '../auth/auth.service';
import { ConnectionEvent, ConnectionState, connectionView, nextConnectionState } from './connection';
import { OnlineStatus } from './online-status';
import { ServerAccess, isServerlessPage, routeNeedsServer, shouldWakeServerOnStart, worksFromDevice } from './server-access';
import { ServerWarmupService, WAKE_URL } from './server-warmup.service';

/** How connecting ended: connected, no internet, the server did not wake up, the player went on without it, or the session had expired (to the login). */
export type ConnectResult = 'connected' | 'offline' | 'failed' | 'cancelled' | 'login';

/** How long a notice ("Sin internet…") stays. */
const NOTICE_MS = 5000;
const NO_INTERNET = 'Sin internet: conéctate a una red para usar lo que necesita el servidor. Puedes seguir jugando sin conexión.';

/**
 * Connecting the installed app to the server (local-first, ServerAccess), only when the player says so: "Jugar" on the
 * start screen, "Conectar", or accepting it when something needs the server (ask()). It wakes the server up (the warm-up screen shows only then), lets the site talk to
 * it (the stores load, the decks kept for offline are synced: DataPrefetch) and checks the session (expired: the
 * login, as usual). Once connected it stays connected for the visit. In the browser everything is as it always was:
 * the server is checked (and woken up) on opening the site, and connect() resolves at once.
 */
@Injectable({ providedIn: 'root' })
export class ConnectionService {
  private readonly access = inject(ServerAccess);
  private readonly warmup = inject(ServerWarmupService);
  private readonly auth = inject(AuthService);
  private readonly network = inject(OnlineStatus);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly modal = inject(ModalService);
  /** The backend sleeps (AWS): connecting shows the warm-up while it wakes up. */
  private readonly sleeps = !!inject(WAKE_URL);

  /** The installed app (local-first, landscape, full screen). */
  readonly installed = this.access.mode === 'app';
  private readonly stateSignal = signal<ConnectionState>(this.access.connected() ? 'connected' : 'idle');
  readonly state = this.stateSignal.asReadonly();
  /** What "Conectar" shows (Sin conectar / Conectando… / Conectado / Sin internet). */
  readonly view = computed(() => connectionView(this.stateSignal(), this.network.online()));
  /** Not connected yet (the installed app only): what needs the server shows it, and opening it offers to connect. */
  readonly needsConnect = this.access.needsConnect;
  /** The visit opened on a page that needs nothing from the server (isServerlessPage): it has not been asked yet. */
  private readonly serverNotNeeded = signal(false);
  /** The browser hides the site until the server is up (as always); the installed app always shows it. */
  readonly siteShown = computed(() => this.installed || this.serverNotNeeded() || this.warmup.usable());
  /**
   * The warm-up screen over the installed app: while the server wakes up (or fell asleep again), or when it did not
   * wake up. While it is only being checked (an awake server answers at once) the app stays as it is and "Conectar"
   * says "Conectando…".
   */
  readonly warmupShown = computed(() => {
    if (!this.installed || !this.sleeps || this.stateSignal() === 'idle') return false;
    const warmup = this.warmup.state();
    return warmup === 'waking' || warmup === 'failed';
  });
  /** A short message about connecting (no internet, the server did not answer). */
  readonly notice = signal<string | null>(null);

  private running: Promise<ConnectResult> | null = null;
  private generation = 0;
  /** Ends the wait of the connection under way ("Seguir sin conexión", disconnecting): whoever waits for it goes on at once. */
  private stopWaiting: (() => void) | null = null;
  /** Where the player was going when connecting failed: "Reintentar" goes on there. */
  private target: string | null = null;
  private noticeTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * As the site starts (App): the browser wakes the server; the installed app only if shouldWakeServerOnStart. Opened on
   * a page that needs nothing from it, that waits until the player leaves the page.
   */
  start(): void {
    if (!isServerlessPage(this.location.path())) return this.wakeOnStart();
    this.serverNotNeeded.set(true);
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationStart && !isServerlessPage(e.url)),
        take(1),
      )
      .subscribe(() => {
        this.serverNotNeeded.set(false);
        this.wakeOnStart();
      });
  }

  private wakeOnStart(): void {
    const connectedThisSession = this.access.connected() && this.installed;
    if (shouldWakeServerOnStart({ mode: this.access.mode, connectedThisSession })) void this.warmup.start();
  }

  /**
   * Something the player opened needs the server: says so and offers to connect, which is theirs to decide. Resolves at
   * once when already connected (always in the browser). `target`: where they were going.
   */
  async ask(target?: string): Promise<ConnectResult> {
    if (this.access.allowed()) return 'connected';
    if (!this.network.online()) return this.connect(target);
    const yes = await this.modal.confirm({
      title: 'Necesita conexión',
      message: 'Estás jugando sin conexión y esto necesita el servidor. Encenderlo puede tardar alrededor de un minuto.',
      confirmLabel: 'Conectar',
    });
    return yes ? this.connect(target) : 'cancelled';
  }

  /**
   * Connects (once; later calls share it). `target`: where the player is going (kept if it fails, for "Reintentar").
   * Resolves at once when already connected (always in the browser).
   */
  connect(target?: string): Promise<ConnectResult> {
    if (this.access.allowed()) return Promise.resolve('connected');
    if (target) this.target = target;
    if (!this.network.online()) {
      this.say(NO_INTERNET);
      return Promise.resolve('offline');
    }
    if (this.running) return this.running;
    const running = this.run().finally(() => {
      if (this.running === running) this.running = null;
    });
    this.running = running;
    return running;
  }

  /** "Reintentar" on the warm-up screen: connects again and goes on where the player was going. */
  async retry(): Promise<void> {
    const target = this.target;
    if ((await this.connect()) === 'connected' && target) void this.router.navigateByUrl(target);
  }

  /**
   * Tapping "Conectado" (the installed app): back to playing without the server. What needs it asks to connect again,
   * and the Jugar menu offers Modo solo sin conexión in place of Modo solo.
   */
  disconnect(): void {
    if (!this.installed || this.stateSignal() !== 'connected') return;
    this.generation++;
    this.warmup.stop();
    this.running = null;
    this.target = null;
    this.access.markDisconnected();
    this.dispatch('disconnect');
  }

  /** Without the server, whatever was going on: connecting or connected ("Jugar sin conexión" on the start screen). */
  leave(): void {
    this.disconnect();
    this.cancel();
  }

  /** "Seguir sin conexión": back to the app without the server, which is not asked any more. */
  cancel(): void {
    this.generation++;
    this.stopWaiting?.();
    this.warmup.stop();
    this.running = null;
    this.target = null;
    this.dispatch('cancel');
  }

  private async run(): Promise<ConnectResult> {
    const generation = ++this.generation;
    this.dispatch('connect');
    await Promise.race([this.warmup.start(), new Promise<void>((resolve) => (this.stopWaiting = resolve))]);
    if (generation !== this.generation) return 'cancelled';
    if (!this.warmup.ready()) {
      if (this.warmup.state() === 'offline') {
        this.dispatch('cancel');
        this.say(NO_INTERNET);
        return 'offline';
      }
      this.dispatch('failed');
      return 'failed';
    }
    this.access.markConnected();
    this.dispatch('ready');
    this.target = null;
    // An expired session waited (it is not ended while not connected): now it goes to the login, as usual
    if (this.auth.sessionExpired()) {
      this.auth.expire();
      return 'login';
    }
    return 'connected';
  }

  private dispatch(event: ConnectionEvent): void {
    this.stateSignal.update((state) => nextConnectionState(state, event));
  }

  private say(message: string): void {
    clearTimeout(this.noticeTimer);
    this.notice.set(message);
    this.noticeTimer = setTimeout(() => this.notice.set(null), NOTICE_MS);
  }
}

/**
 * On the shell's screens: in the installed app without the server, the screens with a copy on the device
 * (worksFromDevice: the cards, the player's decks and the deck builder) open with it, internet or not, and one that
 * needs the server (routeNeedsServer) says so and offers to connect: nothing connects by itself. Not connected, it does
 * not open (the first screen of a visit falls back to the home). The browser, and the app once connected, go straight through.
 */
export const connectionGuard: CanActivateChildFn = async (_route, state) => {
  const connection = inject(ConnectionService);
  if (!connection.needsConnect() || !routeNeedsServer(state.url) || worksFromDevice(state.url)) return true;
  const router = inject(Router);
  const result = await connection.ask(state.url);
  if (result === 'connected') return true;
  if (result === 'login') return false;
  return router.navigated ? false : router.createUrlTree(['/home']);
};
