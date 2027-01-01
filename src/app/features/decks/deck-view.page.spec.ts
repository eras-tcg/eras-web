import { BreakpointObserver } from '@angular/cdk/layout';
import { NgTemplateOutlet } from '@angular/common';
import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { EditModeService } from '@core/auth/edit-mode.service';
import { CardsStore } from '@data/cards/cards.store';
import { DeckBoxesStore } from '@data/decks/deckboxes.store';
import { DecksStore } from '@data/decks/decks.store';
import { EditionsStore } from '@data/editions/editions.store';
import { ModalService } from '@ui/surfaces/modal/modal.service';
import { of } from 'rxjs';
import { DeckViewPage } from './deck-view.page';

describe('DeckViewPage', () => {
  async function buttons(phone: boolean, userId: string) {
    const load = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: BreakpointObserver, useValue: { observe: () => of({ matches: phone }) } },
        { provide: DecksStore, useValue: { getDeck: async () => ({ id: 'd', deckName: 'Mazo', userId: 'u', cards: [] }) } },
        { provide: CardsStore, useValue: { load, cards: signal([]), loading: signal(false), error: signal(null) } },
        { provide: EditionsStore, useValue: { load } },
        { provide: DeckBoxesStore, useValue: { load, boxes: signal([]) } },
        { provide: AuthService, useValue: { user: signal({ id: userId }), isAuthenticated: () => true, can: (p: string) => p === 'manage_decks' } },
        { provide: EditModeService, useValue: { allows: () => false } },
        { provide: ModalService, useValue: {} },
      ],
    });
    TestBed.overrideComponent(DeckViewPage, { set: { imports: [NgTemplateOutlet], schemas: [NO_ERRORS_SCHEMA] } });
    const fixture = TestBed.createComponent(DeckViewPage);
    fixture.componentRef.setInput('id', 'd');
    await fixture.whenStable();
    fixture.detectChanges();
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll('[role=toolbar] > *')];
  }

  it('has every action of the owner with its name, deleting last', async () => {
    const all = await buttons(false, 'u');
    expect(all.map((b) => b.textContent?.trim())).toEqual(['Editar', 'Crear copia', 'Deckbox', 'Proxies', 'Borrar']);
    expect(all.every((b) => !b.hasAttribute('aria-label'))).toBe(true);
  });

  it('names the icons that stand alone on phones', async () => {
    const all = await buttons(true, 'other');
    expect(all.map((b) => b.getAttribute('aria-label'))).toEqual(['Crear copia', 'Proxies']);
  });
});
