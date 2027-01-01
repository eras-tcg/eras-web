import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, TemplateRef, WritableSignal, inject } from '@angular/core';
import { CardFilters } from '@data/cards/card-filters';
import { FilterOptions } from '@data/cards/card-rules';
import { Edition } from '@data/editions/edition.model';
import { ButtonComponent } from '@ui/primitives/button/button.component';
import { ModalComponent } from '@ui/surfaces/modal/modal.component';
import { CardView } from '../../cards/card-view';
import { BuilderFiltersPanelComponent } from './builder-filters-panel.component';

export interface BuilderFiltersData {
  /** The builder's own filters, from its page: they go in the last group. */
  body: TemplateRef<unknown>;
  /** How many of them are set. */
  ownActive: () => number;
  /** Clears every filter, the builder's own too. */
  clear: () => void;
  filters: WritableSignal<CardFilters>;
  view: WritableSignal<CardView>;
  options: FilterOptions;
  editions: readonly Edition[];
}

/** Every filter of the builder's search, in a dialog (its order is at hand, over the results); changes apply live to the builder's search. */
@Component({
  selector: 'eras-builder-filters-dialog',
  imports: [NgTemplateOutlet, ModalComponent, ButtonComponent, BuilderFiltersPanelComponent],
  template: `
    <eras-modal title="Filtros de búsqueda" size="xl" (closed)="ref.close()">
      <eras-builder-filters-panel
        [ownActive]="data.ownActive()"
        [filters]="data.filters()"
        [view]="data.view()"
        [options]="data.options"
        [editions]="data.editions"
        (filtersChange)="data.filters.set($event)"
        (viewChange)="data.view.set($event)"
      >
        <ng-container [ngTemplateOutlet]="data.body" />
      </eras-builder-filters-panel>
      <ng-container modal-footer>
        <button erasButton variant="ghost" type="button" (click)="data.clear()">Limpiar filtros</button>
        <button erasButton type="button" (click)="ref.close()">Listo</button>
      </ng-container>
    </eras-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuilderFiltersDialogComponent {
  protected readonly data = inject<BuilderFiltersData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef);
}
