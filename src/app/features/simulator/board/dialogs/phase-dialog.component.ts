import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SheetComponent } from '@ui/surfaces/sheet/sheet.component';

export interface PhaseDialogData {
  /** Every phase of the turn, in order: the current one marked, the ones you can go to enabled. */
  phases: readonly { id: string; label: string; current: boolean; enabled: boolean }[];
}

/** Phones: the phases of the turn, in a sheet from the bottom as the effects' choices. Closes with the phase chosen. */
@Component({
  selector: 'eras-phase-dialog',
  imports: [SheetComponent],
  template: `
    <eras-sheet title="Fase del turno" (closed)="ref.close()">
      <ol class="phases" aria-label="Ir a la fase">
        @for (p of data.phases; track p.id) {
          <li>
            <button
              type="button"
              class="phase"
              [class.current]="p.current"
              [disabled]="!p.enabled"
              [attr.aria-current]="p.current ? 'step' : null"
              (click)="ref.close(p.id)"
            >{{ p.label }}</button>
          </li>
        }
      </ol>
    </eras-sheet>
  `,
  styles: `
    @use 'mixins/cut-corners';

    .phases {
      display: grid;
      grid-auto-columns: minmax(0, 1fr);
      grid-auto-flow: column;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .phase {
      @include cut-corners.cut-corners(0.6rem, var(--color-surface-muted), var(--color-border));

      inline-size: 100%;
      block-size: 100%;
      min-block-size: 3rem;
      padding: var(--space-2);
      color: var(--color-text-muted);
      font: inherit;
      font-size: var(--font-size-sm);
      font-weight: var(--font-weight-bold);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .phase:disabled:not(.current) { color: color-mix(in srgb, var(--color-text-muted) 55%, transparent); }
    .phase.current {
      @include cut-corners.cut-corners(0.6rem, color-mix(in srgb, var(--color-sim-ally) 16%, var(--color-surface)), var(--color-border));

      color: var(--color-text);
    }
    .phase:not(:disabled) {
      @include cut-corners.cut-corners(0.6rem, var(--color-surface-muted), var(--color-primary));

      color: var(--color-text);
      cursor: pointer;
    }
    .phase:not(:disabled):active { filter: brightness(1.25); }
    .phase:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhaseDialogComponent {
  protected readonly data = inject<PhaseDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<string>>(DialogRef);
}
