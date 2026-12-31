import { TestBed } from '@angular/core/testing';
import { AuthService } from '@core/auth/auth.service';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TransportEvents } from './game-transport';
import { GameTransports } from './game-transports';
import { GameStore } from './game.store';

/** The server closes the rooms for a deploy: said as what it is, with nothing left trying to come back. */
describe('a room closed for maintenance', () => {
  let game: GameStore;
  let events: TransportEvents;
  const close = vi.fn();
  const message = (update: object) => events.message(JSON.stringify(update));
  const players = { me: { userId: 'me' }, rival: { userId: 'rival' } };

  beforeEach(async () => {
    close.mockClear();
    const transport = {
      local: false,
      isOpen: true,
      publish: () => true,
      close,
      open: (_: string, e: TransportEvents) => {
        events = e;
        e.connected(false);
        return Promise.resolve();
      },
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { token: () => 't', user: () => ({ id: 'me', username: 'Ana' }), hasPermission: () => false } },
        { provide: GameTransports, useValue: { stomp: () => transport } },
      ],
    });
    game = TestBed.inject(GameStore);
    await game.connect('r1');
    close.mockClear();
  });

  it('says so in the middle of a ranked game, and hangs up for good', () => {
    message({ roomId: 'r1', event: 'JOIN_ROOM', status: 'IN_PROGRESS', ranked: true, players });
    message({ roomId: 'r1', event: 'MAINTENANCE', status: 'FINISHED', ranked: true, players });
    expect(game.removed()).toBe('Las salas se cerraron por mantenimiento');
    expect(game.maintenance()).toEqual({ playing: true, ranked: true });
    expect(game.error()).toBeNull();
    expect(game.connected()).toBe(false);
    expect(close).toHaveBeenCalledOnce();
  });

  it('keeps that reason whatever the closed room still says', () => {
    message({ roomId: 'r1', event: 'JOIN_ROOM', status: 'IN_PROGRESS', players });
    message({ roomId: 'r1', event: 'MAINTENANCE', status: 'FINISHED', players });
    message({ roomId: 'r1', error: 'La sala ya no existe', actorId: 'me' });
    expect(game.removed()).toBe('Las salas se cerraron por mantenimiento');
  });

  it('cuts no game when none was being played, and is forgotten with the next room', async () => {
    message({ roomId: 'r1', event: 'JOIN_ROOM', status: 'WAITING', players });
    message({ roomId: 'r1', event: 'MAINTENANCE', status: 'FINISHED', players });
    expect(game.maintenance()).toEqual({ playing: false, ranked: false });
    await game.connect('r2');
    expect(game.maintenance()).toBeNull();
    expect(game.removed()).toBeNull();
  });
});
