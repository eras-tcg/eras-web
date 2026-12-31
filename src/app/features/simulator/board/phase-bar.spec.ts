import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GameStore } from '@data/simulator/game.store';
import { PhaseBarComponent } from './phase-bar.component';

function unfolded() {
  TestBed.configureTestingModule({
    imports: [PhaseBarComponent],
    providers: [{ provide: GameStore, useValue: { phase: signal('MAIN'), isMyTurn: signal(true), state: signal({}) } }],
  });
  const fixture = TestBed.createComponent(PhaseBarComponent);
  document.body.append(fixture.nativeElement);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  const choices = () => {
    fixture.detectChanges();
    return host.querySelectorAll('.choice').length;
  };
  host.querySelector<HTMLButtonElement>('.current-phase')!.click();
  expect(choices()).toBe(3);
  return { host, choices };
}

describe('PhaseBarComponent', () => {
  it('folds the phases with a press outside, even one the table keeps to itself', () => {
    const { choices } = unfolded();
    const card = document.createElement('div');
    card.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.append(card);
    card.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(choices()).toBe(0);
    card.remove();
  });

  it('keeps them unfolded with a press on one of them', () => {
    const { host, choices } = unfolded();
    host.querySelector('.choice')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(choices()).toBe(3);
  });

  it('folds them with Escape', () => {
    const { choices } = unfolded();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(choices()).toBe(0);
  });
});
