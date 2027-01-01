import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CardSlot } from '@data/simulator/simulator.model';
import { AttackTargetDialogComponent } from './attack-target-dialog.component';

describe('AttackTargetDialogComponent', () => {
  it('lays the rival and every creature in one row that scrolls sideways', () => {
    const creatures = Array.from({ length: 8 }, (_, i) => ({ instanceId: `c${i}`, cardName: `Criatura ${i}`, tapped: i > 0 }) as CardSlot);
    // Only the row: the sheet and the cards around it need a real dialog and a browser
    TestBed.configureTestingModule({
      providers: [
        { provide: DIALOG_DATA, useValue: { attacker: creatures[0], opponentName: 'Rival', creatures } },
        { provide: DialogRef, useValue: { close: vi.fn() } },
      ],
    }).overrideComponent(AttackTargetDialogComponent, { set: { imports: [], schemas: [CUSTOM_ELEMENTS_SCHEMA] } });
    const fixture = TestBed.createComponent(AttackTargetDialogComponent);
    fixture.detectChanges();
    const row = (fixture.nativeElement as HTMLElement).querySelector('.targets') as HTMLElement;
    expect(row.querySelectorAll('.target').length).toBe(9);
    expect(row.querySelectorAll('.target.exhausted').length).toBe(7);
    expect(getComputedStyle(row).flexWrap).not.toBe('wrap');
    expect(getComputedStyle(row).overflowX).toBe('auto');
  });
});
