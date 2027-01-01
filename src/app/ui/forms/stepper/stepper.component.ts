import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { ButtonComponent } from '../../primitives/button/button.component';

/**
 * A small amount, changed one by one with − and + (nothing to type: for big or free amounts, a number field).
 *
 * <eras-stepper label="Copias" [max]="4" [(value)]="copies" />
 */
@Component({
  selector: 'eras-stepper',
  imports: [ButtonComponent],
  template: `
    <span class="label">{{ label() }}</span>
    <div class="controls" role="group" [attr.aria-label]="label()">
      <button erasButton variant="secondary" type="button" class="step" aria-label="Uno menos" [disabled]="value() <= min()" (click)="value.set(value() - 1)">−</button>
      <output class="value" aria-live="polite">{{ value() }}</output>
      <button erasButton variant="secondary" type="button" class="step" aria-label="Uno más" [disabled]="value() >= max()" (click)="value.set(value() + 1)">+</button>
    </div>
  `,
  styles: `
    :host { display: grid; gap: var(--space-2); }
    .label { font-size: var(--font-size-sm); font-weight: var(--font-weight-medium); }
    .controls { display: flex; align-items: center; justify-content: center; gap: var(--space-4); }
    .step { inline-size: 4.5rem; min-block-size: 3rem; font-size: var(--font-size-xl); font-weight: var(--font-weight-bold); }
    .value { min-inline-size: 3.5rem; font-size: 2rem; font-weight: var(--font-weight-bold); font-variant-numeric: tabular-nums; line-height: 1; text-align: center; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StepperComponent {
  readonly label = input.required<string>();
  readonly value = model.required<number>();
  readonly min = input(1);
  readonly max = input.required<number>();
}
