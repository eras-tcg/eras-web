import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GameStore } from '@data/simulator/game.store';
import { ModalService } from '@ui/surfaces/modal/modal.service';
import { Subject } from 'rxjs';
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

  it('on a phone opens them in a sheet from the bottom, and goes to the one chosen', () => {
    const closed = new Subject<string | undefined>();
    const sheet = vi.fn<(component: unknown, options: unknown) => object>(() => ({ closed, close: () => undefined }));
    const enterEndPhase = vi.fn();
    const media = vi.fn(() => ({ matches: true }));
    vi.stubGlobal('matchMedia', media);
    TestBed.configureTestingModule({
      imports: [PhaseBarComponent],
      providers: [
        { provide: GameStore, useValue: { phase: signal('MAIN'), isMyTurn: signal(true), state: signal({}), enterEndPhase } },
        { provide: ModalService, useValue: { sheet } },
      ],
    });
    const fixture = TestBed.createComponent(PhaseBarComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('.current-phase')!.click();
    fixture.detectChanges();
    expect(host.querySelectorAll('.choice').length).toBe(0);
    const { data } = sheet.mock.calls[0][1] as { data: { phases: { id: string; enabled: boolean }[] } };
    expect(data.phases.filter((p) => p.enabled).map((p) => p.id)).toEqual(['END_PHASE']);
    closed.next('END_PHASE');
    expect(enterEndPhase).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });

  it('folds them with Escape', () => {
    const { choices } = unfolded();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(choices()).toBe(0);
  });
});
