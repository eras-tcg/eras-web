import { DialogRef } from '@angular/cdk/dialog';
import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CardsStore } from '@data/cards/cards.store';
import { Collection, Finish } from '@data/collection/collection.model';
import { CollectionStore } from '@data/collection/collection.store';
import { ModalService } from '@ui/surfaces/modal/modal.service';
import { DismantlerDialogComponent } from './dismantler-dialog.component';

describe('DismantlerDialogComponent', () => {
  function open(confirmed: boolean, refused?: string) {
    const collection = signal<Collection>({ cards: { a: { plain: 3, foil: 2 }, b: { plain: 6 } }, fragments: {} });
    const breakCopies = vi.fn(async (id: string, finish: Finish, count: number) => {
      if (id === refused) return false;
      const cards = collection().cards;
      collection.set({ ...collection(), cards: { ...cards, [id]: { ...cards[id], [finish]: (cards[id][finish] ?? 0) - count } } });
      return true;
    });
    const confirm = vi.fn().mockResolvedValue(confirmed);
    const card = (id: string, rarity: string) => ({ id, name: id, edition: 'ST1', number: id, meta: { rarity } });
    TestBed.configureTestingModule({
      providers: [
        { provide: DialogRef, useValue: { close: vi.fn() } },
        { provide: CardsStore, useValue: { cards: signal([card('a', 'C'), card('b', 'UC')]) } },
        { provide: CollectionStore, useValue: { collection, error: signal(null), breakCopies } },
        { provide: ModalService, useValue: { confirm } },
      ],
    });
    TestBed.overrideComponent(DismantlerDialogComponent, { set: { imports: [], schemas: [NO_ERRORS_SCHEMA] } });
    const fixture = TestBed.createComponent(DismantlerDialogComponent);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const press = async (text: string) => {
      [...element.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!.click();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const tap = (pane: number, index: number) => {
      element.querySelectorAll('.pane')[pane].querySelectorAll('eras-card-thumb')[index].dispatchEvent(new Event('selected'));
      fixture.detectChanges();
    };
    return { element, press, tap, breakCopies, confirm };
  }

  it('moves cards to the list and back, and adds the extras of every card', async () => {
    const { element, press, tap } = open(true);
    tap(1, 0);
    expect(element.querySelector('h3')!.textContent).toContain('1');
    tap(0, 0);
    expect(element.querySelector('h3')!.textContent).toContain('0');
    await press('Eliminar extras (3)');
    expect(element.querySelector('h3')!.textContent).toContain('3');
    expect(element.querySelector('.gain')!.textContent).toBe('+10 C · +20 UC');
  });

  it('breaks nothing unless confirmed', async () => {
    const { press, breakCopies } = open(false);
    await press('Eliminar extras');
    await press('Romper (3)');
    expect(breakCopies).not.toHaveBeenCalled();
  });

  it('breaks the list, and keeps in it what the server refused', async () => {
    const { element, press, breakCopies } = open(true, 'b');
    await press('Eliminar extras');
    await press('Romper (3)');
    expect(breakCopies.mock.calls).toEqual([['a', 'plain', 1], ['b', 'plain', 2]]);
    expect(element.querySelector('h3')!.textContent).toContain('2');
  });
});
