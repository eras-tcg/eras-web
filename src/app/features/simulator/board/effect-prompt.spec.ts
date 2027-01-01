import { DIALOG_DATA } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GameStore } from '@data/simulator/game.store';
import { EffectPrompt } from '@data/simulator/simulator.model';
import { SheetState } from '@ui/surfaces/sheet/sheet-state';
import { answerLabels } from './choice-labels';
import { EffectPromptDialogComponent } from './dialogs/effect-prompt-dialog.component';

const effectOf = (effectId: string) => ({ effectId, sourceId: `card-${effectId}`, sourceName: effectId, label: '', text: '' });

/** The dialog for a choice of effects to chain (its template left out: only what a tap does). */
function open(prompt: Partial<EffectPrompt>) {
  const resolvePrompt = vi.fn();
  const game = { state: signal(null), error: signal(null), promptChosen: signal(new Set<string>()), resolvePrompt };
  TestBed.configureTestingModule({
    providers: [
      SheetState,
      { provide: GameStore, useValue: game },
      {
        provide: DIALOG_DATA,
        useValue: { prompt: { id: 'p1', kind: 'CARDS', purpose: 'OPTIONAL', cards: [], validIds: [], min: 0, max: 1, effects: [effectOf('a'), effectOf('b')], ...prompt } },
      },
    ],
  }).overrideComponent(EffectPromptDialogComponent, { set: { template: '', imports: [] } });
  const dialog = TestBed.createComponent(EffectPromptDialogComponent).componentInstance as unknown as {
    tapEffect(id: string): void;
    chosen(): Set<string>;
    decline(): void;
    confirmLabel(): string;
    readonly canDecline: boolean;
    readonly declineLabel: string;
  };
  return { dialog, resolvePrompt };
}

describe('EffectPromptDialogComponent: effects to chain', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('a quick second tap on the chosen effect chains it', () => {
    const { dialog, resolvePrompt } = open({});
    dialog.tapEffect('a');
    expect(resolvePrompt).not.toHaveBeenCalled();
    vi.advanceTimersByTime(300);
    dialog.tapEffect('a');
    expect(resolvePrompt).toHaveBeenCalledWith('p1', ['a'], []);
  });

  it('a slow second tap lets the effect go', () => {
    const { dialog, resolvePrompt } = open({});
    dialog.tapEffect('a');
    vi.advanceTimersByTime(600);
    dialog.tapEffect('a');
    expect(dialog.chosen().size).toBe(0);
    expect(resolvePrompt).not.toHaveBeenCalled();
  });

  it('a tap on another effect changes the choice, without chaining', () => {
    const { dialog, resolvePrompt } = open({});
    dialog.tapEffect('a');
    dialog.tapEffect('b');
    expect([...dialog.chosen()]).toEqual(['b']);
    expect(resolvePrompt).not.toHaveBeenCalled();
  });

  it('while more effects must be chosen, a second tap lets the effect go', () => {
    const { dialog, resolvePrompt } = open({ purpose: 'ORDER', min: 2, max: 2 });
    dialog.tapEffect('a');
    dialog.tapEffect('a');
    expect(dialog.chosen().size).toBe(0);
    expect(resolvePrompt).not.toHaveBeenCalled();
  });
});

describe('EffectPromptDialogComponent: answering with nothing', () => {
  it('declines even with an effect chosen', () => {
    const { dialog, resolvePrompt } = open({});
    dialog.tapEffect('a');
    expect(dialog.canDecline).toBe(true);
    dialog.decline();
    expect(resolvePrompt).toHaveBeenCalledWith('p1', [], []);
  });

  it('a choice that must be made cannot be declined', () => {
    const { dialog, resolvePrompt } = open({ purpose: 'ORDER', min: 1, max: 1 });
    expect(dialog.canDecline).toBe(false);
    dialog.decline();
    expect(resolvePrompt).not.toHaveBeenCalled();
  });

  it('names both buttons by what they do', () => {
    const { dialog } = open({});
    expect([dialog.declineLabel, dialog.confirmLabel()]).toEqual(['No encadenar más', 'Encadenar']);
  });
});

describe('answerLabels', () => {
  it('a revealed life: play it, or to the hand', () => {
    expect(answerLabels({ purpose: 'LIFE_PLAY' } as EffectPrompt)).toEqual({ yes: 'Jugar', no: 'A la mano' });
  });

  it('a life that can reinforce: reinforce, or to the hand', () => {
    expect(answerLabels({ purpose: 'REINFORCE' } as EffectPrompt)).toEqual({ yes: 'Reforzar', no: 'A la mano' });
  });

  it('any other yes / no keeps its answers', () => {
    expect(answerLabels({ purpose: null } as EffectPrompt)).toEqual({ yes: 'Sí', no: 'No' });
  });
});
