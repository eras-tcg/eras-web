import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { persistedFlag } from '../storage/persisted-flag';
import { resetPreferencesForTests } from '../storage/preference-registry';
import { PreferenceSync } from './preference-sync';

const URL = '/api/drive/preferences/me';
const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '');

function setOnline(online: boolean): void {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
  window.dispatchEvent(new Event(online ? 'online' : 'offline'));
}

function start(): HttpTestingController {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
  TestBed.inject(PreferenceSync);
  TestBed.tick();
  return TestBed.inject(HttpTestingController);
}

describe('PreferenceSync without the connection', () => {
  beforeEach(() => {
    localStorage.clear();
    resetPreferencesForTests();
    localStorage.setItem('auth_token', `${encode({ alg: 'none' })}.${encode({ sub: 'u1' })}.x`);
    localStorage.setItem('auth_user', JSON.stringify({ id: 'u1', username: 'ana', permissions: [] }));
  });

  afterEach(() => {
    setOnline(true);
    localStorage.clear();
    resetPreferencesForTests();
  });

  it('a change made offline wins over the account once connected, and is sent', async () => {
    const flag = persistedFlag('eras-test-flag', true);
    setOnline(false);
    const http = start();
    http.expectNone(URL);
    flag.set(false);

    setOnline(true);
    TestBed.tick();
    http.expectOne(URL).flush({ prefs: { 'eras-test-flag': true, 'eras-other': 3 } });
    const put = await vi.waitFor(() => http.expectOne({ url: URL, method: 'PUT' }), { timeout: 2000 });
    expect(flag()).toBe(false);
    expect(put.request.body.prefs).toEqual({ 'eras-test-flag': false, 'eras-other': 3 });
    put.flush({ prefs: put.request.body.prefs });
    await vi.waitFor(() => expect(localStorage.getItem('eras-preferences-pending')).toBeNull());
  });

  it('it is still sent after closing the page, before any screen asks for that preference', async () => {
    setOnline(false);
    const flag = persistedFlag('eras-test-flag', true);
    start();
    flag.set(false);
    TestBed.resetTestingModule();
    resetPreferencesForTests();

    setOnline(true);
    const http = start();
    http.expectOne(URL).flush({ prefs: { 'eras-test-flag': true } });
    const put = await vi.waitFor(() => http.expectOne({ url: URL, method: 'PUT' }), { timeout: 2000 });
    expect(put.request.body.prefs['eras-test-flag']).toBe(false);
    expect(persistedFlag('eras-test-flag', true)()).toBe(false);
  });
});
