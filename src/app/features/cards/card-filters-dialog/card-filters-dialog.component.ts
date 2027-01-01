import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, TemplateRef, WritableSignal, inject } from '@angular/core';
import { CardFilters } from '@data/cards/card-filters';
import { FilterOptions } from '@data/cards/card-rules';
import { Edition } from '@data/editions/edition.model';
import { ButtonComponent } from '@ui/primitives/button/button.component';
import { ModalComponent } from '@ui/surfaces/modal/modal.component';
import { CardView } from '../card-view';
import { CardFiltersGroupsComponent } from './card-filters-groups.component';

export interface CardFiltersDialogData {
  /** What the page adds (its own filters, how its cards show): it goes in the last group. */
  body: TemplateRef<unknown>;
  /** How many of the page's own filters are set. */
  ownActive: () => number;
  /** Clears every filter, the page's own too. */
  clear: () => void;
  filters: WritableSignal<CardFilters>;
  view: WritableSignal<CardView>;
  options: FilterOptions;
  editions: readonly Edition[];
  /** With the search by name, for a page without one at hand. */
  withName?: boolean;
}

/** Every filter of a card search (the deck builder's, the catalog's on phones) in a dialog; changes apply live. */
@Component({
  selector: 'eras-card-filters-dialog',
  imports: [NgTemplateOutlet, ModalComponent, ButtonComponent, CardFiltersGroupsComponent],
  template: `
    <eras-modal title="Filtros de búsqueda" size="xl" (closed)="ref.close()">
      <eras-card-filters-groups
        [ownActive]="data.ownActive()"
        [withName]="!!data.withName"
        [filters]="data.filters()"
        [view]="data.view()"
        [options]="data.options"
        [editions]="data.editions"
        (filtersChange)="data.filters.set($event)"
        (viewChange)="data.view.set($event)"
      >
        <ng-container [ngTemplateOutlet]="data.body" />
      </eras-card-filters-groups>
      <ng-container modal-footer>
        <button erasButton variant="ghost" type="button" (click)="data.clear()">Limpiar filtros</button>
        <button erasButton type="button" (click)="ref.close()">Listo</button>
      </ng-container>
    </eras-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardFiltersDialogComponent {
  protected readonly data = inject<CardFiltersDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef);
}
