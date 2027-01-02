import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { ServerAccess } from '@core/server/server-access';
import { ServerWarmupService } from '@core/server/server-warmup.service';
import { VersionService } from '@core/version/version.service';
import { CardsStore } from '../cards/cards.store';
import { EditionsStore } from '../editions/editions.store';
import { publishedCards } from '../simulator/published-cards';
import { Freshness } from './freshness';

describe('Freshness', () => {
  const allowed = signal(true);
  const cards = { refresh: vi.fn(() => Promise.resolve()) };
  const editions = { refresh: vi.fn(() => Promise.resolve()) };
  const version = { check: vi.fn(() => Promise.resolve()) };
  const answers = vi.fn(() => Promise.resolve(true));
  let published: ReturnType<typeof vi.spyOn>;
  let freshness: Freshness;

  beforeEach(() => {
    vi.clearAllMocks();
    allowed.set(true);
    vi.useFakeTimers({ toFake: ['Date'] });
    published = vi.spyOn(publishedCards, 'refresh').mockResolvedValue(undefined as never);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { user: signal({ id: 'u1' }) } },
        { provide: ServerAccess, useValue: { allowed } },
        { provide: ServerWarmupService, useValue: { answers, ready: signal(false) } },
        { provide: VersionService, useValue: version },
        { provide: CardsStore, useValue: cards },
        { provide: EditionsStore, useValue: editions },
      ],
    });
    freshness = TestBed.inject(Freshness);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('reads the catalog and the published cards, and not again until a while later', async () => {
    await freshness.check('menu');
    expect(cards.refresh).toHaveBeenCalledTimes(1);
    expect(editions.refresh).toHaveBeenCalledTimes(1);
    expect(published).toHaveBeenCalledTimes(1);
    await freshness.check('resume');
    expect(cards.refresh).toHaveBeenCalledTimes(1);
    expect(version.check).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 6 * 60_000);
    await freshness.check('resume');
    expect(cards.refresh).toHaveBeenCalledTimes(2);
  });

  it('playing without the server it asks nothing to anybody', async () => {
    allowed.set(false);
    await freshness.check('menu');
    expect(version.check).not.toHaveBeenCalled();
    expect(published).not.toHaveBeenCalled();
    expect(answers).not.toHaveBeenCalled();
  });

  it('a server that went to sleep is not woken up, and is asked at the next moment', async () => {
    answers.mockResolvedValueOnce(false);
    await freshness.check('menu');
    expect(cards.refresh).not.toHaveBeenCalled();
    await freshness.check('gameOver');
    expect(cards.refresh).toHaveBeenCalledTimes(1);
  });

  it('with nobody touching the app, the timer leaves the server alone', async () => {
    vi.setSystemTime(Date.now() + 20 * 60_000);
    await freshness.check('timer');
    expect(version.check).toHaveBeenCalledTimes(1);
    expect(answers).not.toHaveBeenCalled();
  });
});
