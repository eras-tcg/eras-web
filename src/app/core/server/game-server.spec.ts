import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../auth/auth.service';
import { GameServerService, gameInterceptor, playerWaits } from './game-server.service';

const OFF = { code: 'GAME_OFF', message: 'La sala de juego se está encendiendo. Prueba de nuevo en un minuto.' };

describe('the rooms, off while nobody plays', () => {
  let http: HttpClient;
  let server: HttpTestingController;
  let game: GameServerService;
  let up: boolean;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    up = false;
    fetchMock = vi.fn(async () => ({ ok: up }));
    vi.stubGlobal('fetch', fetchMock);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([gameInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { token: () => 'a-token' } },
      ],
    });
    http = TestBed.inject(HttpClient);
    server = TestBed.inject(HttpTestingController);
    game = TestBed.inject(GameServerService);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const off = (url: string) => server.expectOne(url).flush(OFF, { status: 409, statusText: 'Conflict' });

  it('a room asked for waits for them to start, shown to the player, and is made then', async () => {
    let room: unknown;
    http.post('/api/simulator/rooms', null).subscribe((r) => (room = r));
    off('/api/simulator/rooms');
    await vi.advanceTimersByTimeAsync(4000);
    expect(game.shown()).toBe(true);
    expect(game.waited()).toBe(4);
    // Asked with the session: that is what has them started
    expect(fetchMock.mock.calls[0]).toEqual(['/api/simulator/health', expect.objectContaining({ headers: { Authorization: 'Bearer a-token' } })]);
    server.expectNone('/api/simulator/rooms');

    up = true;
    await vi.advanceTimersByTimeAsync(2000);
    server.expectOne('/api/simulator/rooms').flush({ roomId: 'r1' });
    expect(room).toEqual({ roomId: 'r1' });
    expect(game.shown()).toBe(false);
  });

  it('the list of rooms and the offline games wait unseen, all in one wait', async () => {
    http.get('/api/simulator/rooms').subscribe();
    http.post('/api/simulator/offline-games', {}).subscribe();
    off('/api/simulator/rooms');
    off('/api/simulator/offline-games');
    await vi.advanceTimersByTimeAsync(1000);
    expect(game.starting()).toBe(true);
    expect(game.shown()).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    up = true;
    await vi.advanceTimersByTimeAsync(2000);
    server.expectOne('/api/simulator/rooms').flush([]);
    server.expectOne('/api/simulator/offline-games').flush({ results: [] });
  });

  it('cancelled, the request fails with what the server said; what waits unseen goes on', async () => {
    let error: HttpErrorResponse | undefined;
    http.get('/api/simulator/rooms').subscribe();
    http.post('/api/simulator/rooms', null).subscribe({ error: (e) => (error = e) });
    for (const r of server.match('/api/simulator/rooms')) r.flush(OFF, { status: 409, statusText: 'Conflict' });
    await vi.advanceTimersByTimeAsync(2000);
    game.cancel();
    await vi.advanceTimersByTimeAsync(0);
    expect(error?.error).toEqual(OFF);
    expect(game.shown()).toBe(false);
    expect(game.starting()).toBe(true);
  });

  it('gives up after three minutes', async () => {
    let error: HttpErrorResponse | undefined;
    http.post('/api/simulator/queue', {}).subscribe({ error: (e) => (error = e) });
    off('/api/simulator/queue');
    await vi.advanceTimersByTimeAsync(3 * 60_000 + 2000);
    expect(error?.status).toBe(409);
    expect(game.starting()).toBe(false);
  });

  it('any other answer passes, as does leaving the queue of rooms that are off', () => {
    const errors: number[] = [];
    http.post('/api/simulator/rooms', null).subscribe({ error: (e) => errors.push(e.status) });
    http.delete('/api/simulator/queue').subscribe({ error: (e) => errors.push(e.status) });
    http.get('/api/drive/decklists').subscribe({ error: (e) => errors.push(e.status) });
    server.expectOne('/api/simulator/rooms').flush({ message: 'otra cosa' }, { status: 409, statusText: 'Conflict' });
    off('/api/simulator/queue');
    server.expectOne('/api/drive/decklists').flush(null, { status: 503, statusText: 'Unavailable' });
    expect(errors).toEqual([409, 409, 503]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('the player waits for a room of theirs, not for a list', () => {
    expect(playerWaits('POST', '/api/simulator/rooms', false)).toBe(true);
    expect(playerWaits('GET', '/api/simulator/rooms/ab12', false)).toBe(true);
    expect(playerWaits('POST', '/api/simulator/matches/1/replay', false)).toBe(true);
    expect(playerWaits('GET', '/api/simulator/rooms', false)).toBe(false);
    expect(playerWaits('GET', '/api/simulator/queue', false)).toBe(false);
    expect(playerWaits('POST', '/api/simulator/offline-games', false)).toBe(false);
  });
});
