import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { AppToolsComponent } from './app-tools.component';

function labels(path: string, admin = false): string[] {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: { pathFromRoot: [{ url: path.split('/').map((p) => ({ path: p })) }] } } },
      { provide: AuthService, useValue: { user: signal({ id: '1', username: 'ana' }), can: () => admin, isAuthenticated: () => true, logout: () => undefined } },
    ],
  });
  const fixture = TestBed.createComponent(AppToolsComponent);
  fixture.detectChanges();
  return [...(fixture.nativeElement as HTMLElement).querySelectorAll('.item .label')].map((e) => e.textContent!.trim());
}

describe('AppToolsComponent', () => {
  it('shows full screen alone on a screen without buttons of its own', () => {
    expect(labels('my-decks')).toEqual(['Pantalla completa']);
  });

  it('signs out from the profile', () => {
    expect(labels('profile')).toEqual(['Pantalla completa', 'Cerrar sesión']);
  });

  it('shows edit mode only to who may edit', () => {
    expect(labels('cards')).not.toContain('Modo edición');
    TestBed.resetTestingModule();
    expect(labels('cards', true)).toContain('Modo edición');
  });
});
