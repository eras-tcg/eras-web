import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { loginRequiredGuard } from '../auth/auth.guards';
import type { AppMode } from '../pwa/app-mode';
import { ConnectionService } from './connection.service';
import { APP_MODE, isServerlessPage, routeNeedsServer } from './server-access';
import { WAKE_URL } from './server-warmup.service';

function openOn(path: string, mode: AppMode = 'browser') {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      calls.push(String(url));
      // Asleep: the health check never answers
      return new Promise(() => undefined);
    }),
  );
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([{ path: '**', children: [] }]),
      { provide: APP_MODE, useValue: mode },
      { provide: WAKE_URL, useValue: '/wake' },
    ],
  });
  vi.spyOn(TestBed.inject(Location), 'path').mockReturnValue(path);
  const connection = TestBed.inject(ConnectionService);
  connection.start();
  return { connection, calls, router: TestBed.inject(Router) };
}

describe('the download page without the server', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('only /descargar is one', () => {
    for (const url of ['/descargar', '/descargar/', '/descargar?x=1', 'descargar']) expect(isServerlessPage(url), url).toBe(true);
    for (const url of ['/', '/login', '/home', '/descargar/x', '/login?returnUrl=%2Fdescargar']) expect(isServerlessPage(url), url).toBe(false);
    expect(routeNeedsServer('/descargar')).toBe(false);
  });

  it('shows at once and does not wake the server; going on to the login does, as always', async () => {
    const { connection, calls, router } = openOn('/descargar');
    expect(connection.siteShown()).toBe(true);
    await router.navigateByUrl('/descargar');
    expect(calls).toEqual([]);

    await router.navigateByUrl('/login');
    expect(calls).toEqual(['/api/drive/health']);
    expect(connection.siteShown()).toBe(false);
  });

  it('any other page waits for the server from the start', () => {
    const { connection, calls } = openOn('/login');
    expect(connection.siteShown()).toBe(false);
    expect(calls).toEqual(['/api/drive/health']);
  });

  it('in the installed app nothing covers it while nobody is signed in', async () => {
    const { connection, calls, router } = openOn('/descargar', 'app');
    expect(calls).toEqual([]);
    expect(connection.warmupShown()).toBe(false);
    // Nor does going on: the start screen is where it connects
    await router.navigateByUrl('/login');
    expect(calls).toEqual([]);
  });

  it('opens without a session; the rest of the site still asks for one', () => {
    openOn('/descargar');
    const guard = (url: string) =>
      TestBed.runInInjectionContext(() => loginRequiredGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot));
    expect(guard('/descargar')).toBe(true);
    expect(guard('/descargar?x=1')).toBe(true);
    expect(guard('/home')).toBeInstanceOf(UrlTree);
  });
});
