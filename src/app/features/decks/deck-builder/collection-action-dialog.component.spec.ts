import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CollectionStore } from '@data/collection/collection.store';
import { CollectionActionDialogComponent } from './collection-action-dialog.component';

describe('CollectionActionDialogComponent', () => {
  const craftUntil = vi.fn().mockResolvedValue(['plain', 'foil']);

  function open(fragments: number) {
    TestBed.configureTestingModule({
      providers: [
        { provide: DIALOG_DATA, useValue: { card: { id: 'a', name: 'Eliséo', meta: { rarity: 'UC' } }, action: 'finish' } },
        { provide: DialogRef, useValue: { close: vi.fn() } },
        { provide: CollectionStore, useValue: { collection: signal({ cards: {} }), fragments: signal({ UC: fragments }), busy: signal(false), error: signal(null), craftUntil } },
      ],
    });
    TestBed.overrideComponent(CollectionActionDialogComponent, { set: { imports: [], schemas: [NO_ERRORS_SCHEMA] } });
    const fixture = TestBed.createComponent(CollectionActionDialogComponent);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const [less, more] = [...element.querySelectorAll<HTMLButtonElement>('.step')];
    const amount = element.querySelector<HTMLInputElement>('.spend input')!;
    const press = (button: HTMLButtonElement) => {
      button.click();
      fixture.detectChanges();
    };
    return { fixture, element, less, more, amount, press };
  }

  it('a finish: the limit moves by whole copies, from one to what the fragments pay', () => {
    const { less, more, amount, press, element } = open(100);
    expect(amount.value).toBe('100');
    expect(more.disabled).toBe(true);
    press(less);
    expect(amount.value).toBe('90');
    press(less);
    press(less);
    expect(amount.value).toBe('30');
    expect(less.disabled).toBe(true);
    expect(element.textContent).toContain('1 intento');
    press(more);
    expect(amount.value).toBe('60');
    expect(element.textContent).toContain('Hasta 2 intentos');
  });
});
