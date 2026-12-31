import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '@core/auth/auth.service';
import { ServerAccess } from '@core/server/server-access';
import { CardsApi } from './cards.api';
import { CardsStore } from './cards.store';

describe('CardsStore: cards published while the tab is open', () => {
  function setup(allowed = true) {
    const api = {
      listImages: vi.fn(() => of([])),
      listMeta: vi.fn(() => of([])),
      getRef: vi.fn(() => of(null)),
      listUnprogrammed: vi.fn(() => of<Record<string, string>>({ a: '1 de 1 efectos propios' })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: CardsApi, useValue: api },
        { provide: ServerAccess, useValue: { allowed: () => allowed } },
        { provide: AuthService, useValue: { user: () => null } },
      ],
    });
    return { api, store: TestBed.inject(CardsStore) };
  }

  it('asks again which ones the simulator does not run, without reading the catalog again', async () => {
    const { api, store } = setup();
    await store.load();
    expect(store.unprogrammed()).toEqual({ a: '1 de 1 efectos propios' });
    api.listUnprogrammed.mockReturnValue(of({}));
    await store.refreshUnprogrammed();
    expect(store.unprogrammed()).toEqual({});
    expect(api.listImages).toHaveBeenCalledTimes(1);
  });

  it('keeps the ones it knew when there is no answer, and asks nothing before connecting', async () => {
    const { api, store } = setup();
    await store.load();
    api.listUnprogrammed.mockReturnValue(throwError(() => new Error('down')));
    await store.refreshUnprogrammed();
    expect(store.unprogrammed()).toEqual({ a: '1 de 1 efectos propios' });

    TestBed.resetTestingModule();
    const off = setup(false);
    await off.store.refreshUnprogrammed();
    expect(off.api.listUnprogrammed).not.toHaveBeenCalled();
  });
});
