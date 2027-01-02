import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '@core/auth/auth.service';
import { SessionCheck } from '@core/auth/session-check';
import { ConnectResult, ConnectionService } from '@core/server/connection.service';
import { OnlineStatus } from '@core/server/online-status';
import { APP_MODE } from '@core/server/server-access';
import { AppStart } from '@core/start/app-start';
import { VersionService } from '@core/version/version.service';
import { Freshness } from '@data/freshness/freshness';
import { StartFlow } from './start-flow';
import { startProgress } from './start-rules';

describe('the start screen', () => {
  const online = signal(true);
  const signedIn = signal(true);
  const apk = signal<string | null>(null);
  const connection = { connect: vi.fn<() => Promise<ConnectResult>>(), leave: vi.fn() };
  const version = { updateNow: vi.fn(), appUpdate: apk };
  const session = { check: vi.fn() };
  const freshness = { enter: vi.fn() };
  let flow: StartFlow;
  let start: AppStart;

  beforeEach(() => {
    vi.resetAllMocks();
    sessionStorage.clear();
    online.set(true);
    signedIn.set(true);
    apk.set(null);
    connection.connect.mockResolvedValue('connected');
    version.updateNow.mockResolvedValue(false);
    session.check.mockResolvedValue(true);
    freshness.enter.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: APP_MODE, useValue: 'app' },
        { provide: ConnectionService, useValue: connection },
        { provide: VersionService, useValue: version },
        { provide: SessionCheck, useValue: session },
        { provide: Freshness, useValue: freshness },
        { provide: OnlineStatus, useValue: { online } },
        { provide: AuthService, useValue: { isAuthenticated: signedIn, sessionExpired: () => false } },
      ],
    });
    flow = TestBed.inject(StartFlow);
    start = TestBed.inject(AppStart);
  });

  it('opens the installed app, holding the screen behind, and not again in the same visit', async () => {
    expect(start.shown()).toBe(true);
    const entered = vi.fn();
    void start.entered().then(entered);
    await Promise.resolve();
    expect(entered).not.toHaveBeenCalled();
    start.enter();
    await vi.waitFor(() => expect(entered).toHaveBeenCalled());
    expect(sessionStorage.getItem('eras-entered')).toBe('1');
  });

  it('"Jugar": version, server, account and cards, then goes in', async () => {
    await flow.play();
    expect(version.updateNow).toHaveBeenCalled();
    expect(connection.connect).toHaveBeenCalled();
    expect(session.check).toHaveBeenCalled();
    expect(freshness.enter).toHaveBeenCalled();
    expect(start.shown()).toBe(false);
  });

  it('nobody signed in: starts the server and goes on (to the login), with nothing to read yet', async () => {
    signedIn.set(false);
    await flow.play();
    expect(connection.connect).toHaveBeenCalled();
    expect(session.check).not.toHaveBeenCalled();
    expect(freshness.enter).not.toHaveBeenCalled();
    expect(start.shown()).toBe(false);
  });

  it('a session the server refuses ends in the login, without reading the cards', async () => {
    session.check.mockImplementation(() => {
      signedIn.set(false);
      return Promise.resolve(false);
    });
    await flow.play();
    expect(freshness.enter).not.toHaveBeenCalled();
    expect(start.shown()).toBe(false);
  });

  it('no internet or no answer: says so and stays, to try again', async () => {
    online.set(false);
    await flow.play();
    expect(flow.state()).toMatchObject({ kind: 'failed', message: expect.stringContaining('internet') });
    expect(connection.connect).not.toHaveBeenCalled();
    online.set(true);
    connection.connect.mockResolvedValueOnce('failed');
    await flow.play();
    expect(flow.state().kind).toBe('failed');
    expect(connection.leave).toHaveBeenCalled();
    await flow.play();
    expect(start.shown()).toBe(false);
  });

  it('an app too old has to be installed again before playing online', async () => {
    apk.set('https://example.test/ERAS.apk');
    await flow.play();
    expect(flow.state()).toEqual({ kind: 'outdated', apk: 'https://example.test/ERAS.apk' });
    expect(start.shown()).toBe(true);
  });

  it('"Jugar sin conexión" goes in asking nothing, also in the middle of connecting', async () => {
    let answer: (r: ConnectResult) => void = () => undefined;
    connection.connect.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const playing = flow.play();
    await vi.waitFor(() => expect(flow.state()).toEqual({ kind: 'working', step: 'server' }));
    flow.offline();
    expect(connection.leave).toHaveBeenCalled();
    expect(start.shown()).toBe(false);
    answer('cancelled');
    await playing;
    expect(flow.state().kind).toBe('idle');
    expect(session.check).not.toHaveBeenCalled();
  });

  it('"Jugar sin conexión" without an account on the device explains what is missing', () => {
    signedIn.set(false);
    flow.offline();
    expect(flow.state().kind).toBe('noAccount');
    expect(start.shown()).toBe(true);
  });

  it('a reload to take the new version goes on by itself, once', () => {
    start.willResume();
    expect(start.takeResume()).toBe(true);
    expect(start.takeResume()).toBe(false);
  });

  it('the bar always moves forward', () => {
    const bar = [startProgress('update', 0), ...[0, 10, 45, 90, 240].map((s) => startProgress('server', s)), startProgress('account', 240), startProgress('cards', 240)];
    expect(bar).toEqual([...bar].sort((a, b) => a - b));
    expect(new Set(bar).size).toBe(bar.length);
  });
});
