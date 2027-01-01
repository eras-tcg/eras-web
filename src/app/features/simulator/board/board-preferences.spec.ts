import { TestBed } from '@angular/core/testing';
import { BoardPreferences } from './board-preferences';

describe('BoardPreferences: the options sidebar', () => {
  const create = (phone: boolean) => {
    vi.stubGlobal('matchMedia', () => ({ matches: phone, addEventListener: () => undefined }));
    return TestBed.inject(BoardPreferences);
  };
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('"Menú dinámico" opens it while the pointer is on it', () => {
    const prefs = create(false);
    prefs.sidebarDynamic.set(true);
    expect(prefs.sidebarOpen()).toBe(false);
    prefs.sidebarHover.set(true);
    expect(prefs.sidebarOpen()).toBe(true);
  });

  it('on a phone it opens and closes only with its button', () => {
    const prefs = create(true);
    prefs.sidebarDynamic.set(true);
    prefs.sidebarHover.set(true);
    expect(prefs.sidebarOpen()).toBe(false);
    prefs.toggleSidebar();
    expect(prefs.sidebarOpen()).toBe(true);
    prefs.toggleSidebar();
    expect(prefs.sidebarOpen()).toBe(false);
  });
});
