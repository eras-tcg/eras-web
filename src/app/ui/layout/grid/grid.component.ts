import { ChangeDetectionStrategy, Component, booleanAttribute, computed, input } from '@angular/core';
import { Space } from '../stack/stack.component';

/**
 * Responsive grid: as many columns of at least `minColumn` as fit. `fixed`: the columns are exactly `minColumn` (a
 * card's thumbnail, the same size on every screen and whatever the count), filled from the start.
 */
@Component({
  selector: 'eras-grid',
  template: '<ng-content />',
  styleUrl: './grid.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[style.grid-template-columns]': 'columns()',
    '[style.gap]': 'gapValue()',
    '[style.justify-content]': "fixed() ? 'start' : null",
  },
})
export class GridComponent {
  readonly minColumn = input('16rem');
  readonly gap = input<Space>(4);
  readonly fixed = input(false, { transform: booleanAttribute });

  protected readonly columns = computed(() =>
    this.fixed()
      ? `repeat(auto-fill, ${this.minColumn()})`
      : `repeat(auto-fill, minmax(min(${this.minColumn()}, 100%), 1fr))`,
  );
  protected readonly gapValue = computed(() => `var(--space-${this.gap()})`);
}
