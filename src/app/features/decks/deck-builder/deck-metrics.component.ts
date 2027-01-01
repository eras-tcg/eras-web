import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { CARD_RARITIES, CARD_TYPE_LABELS, COLOR_LABELS } from '@data/cards/card.model';
import { CARD_TYPE_ORDER, deckMetrics } from '@data/decks/deck-rules';
import { DeckEntry } from '@data/decks/deck.model';
import { BarItem, BarListComponent } from '@ui/data/bar-list/bar-list.component';
import { Column, ColumnChartComponent } from '@ui/data/column-chart/column-chart.component';

const range = (max: number) => Array.from({ length: max + 1 }, (_, i) => i);
const maxKey = (record: Record<number, number>) => Math.max(0, ...Object.keys(record).map(Number));

/** Deck composition. Clicking a type or color filters the cost/level/rarity charts. */
@Component({
  selector: 'eras-deck-metrics',
  imports: [BarListComponent, ColumnChartComponent],
  template: `
    <div class="all">
      <div class="lists">
        <eras-bar-list title="Tipo" [items]="types()" [total]="total()" [selected]="typeFilter()" (selectedChange)="typeFilter.set($event)" />
        <eras-bar-list title="Color" [items]="colors()" [total]="total()" [selected]="colorFilter()" (selectedChange)="colorFilter.set($event)" />
      </div>
      <div class="charts">
        <eras-column-chart title="Coste" [columns]="costs()" />
        <eras-column-chart title="Nivel" [columns]="levels()" />
        <eras-column-chart title="Rareza" [columns]="rarities()" />
        @if (specialCosts().length) {
          <eras-column-chart title="Coste especial" [columns]="specialCosts()" />
        }
      </div>
    </div>
  `,
  styles: `
    .all { display: flex; flex-direction: column; gap: var(--space-4); }
    .lists, .charts { display: grid; gap: var(--space-4); }
    .lists { grid-template-columns: repeat(auto-fill, minmax(min(14rem, 100%), 1fr)); }
    .charts { grid-template-columns: repeat(auto-fill, minmax(min(10rem, 100%), 1fr)); }

    /* Phones, in their sheet: everything in sight at once, without scrolling, even with the five colors and the four
       charts, so rows and charts take their height from the screen's */
    @media (max-width: 47.99rem), (orientation: landscape) and (max-height: 30rem) {
      :host {
        --bar-list-label: 5rem;
        --bar-list-gap: 0;
        --bar-list-padding: 0;
        --bar-list-row: clamp(1.2rem, 3.2vh, 2rem);
        --column-chart-height: clamp(4rem, 11vh, 7rem);
      }
      .lists { grid-template-columns: minmax(0, 1fr); gap: var(--space-2); }
      .charts { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-2) var(--space-4); }
      eras-bar-list, eras-column-chart { gap: var(--space-1); }
    }
    /* In landscape, the lists and the charts side by side */
    @media (orientation: landscape) and (max-height: 30rem) {
      :host {
        --bar-list-row: clamp(1.1rem, 5.6vh, 2rem);
        --column-chart-height: clamp(4rem, 23vh, 7rem);
      }
      .all { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); align-items: start; gap: var(--space-5); }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeckMetricsComponent {
  readonly entries = input.required<readonly DeckEntry[]>();
  readonly total = input.required<number>();

  protected readonly typeFilter = signal<string | null>(null);
  protected readonly colorFilter = signal<string | null>(null);
  private readonly metrics = computed(() => deckMetrics(this.entries(), this.typeFilter(), this.colorFilter()));

  protected readonly types = computed<BarItem[]>(() =>
    CARD_TYPE_ORDER.filter((t) => this.metrics().types[t]).map((t) => ({ key: t, label: CARD_TYPE_LABELS[t] ?? t, value: this.metrics().types[t] })),
  );
  // Card colors are the cards' identity, so each bar wears its card color (always next to its name)
  protected readonly colors = computed<BarItem[]>(() =>
    Object.keys(COLOR_LABELS)
      .filter((c) => this.metrics().colors[c])
      .map((c) => ({ key: c, label: COLOR_LABELS[c], value: this.metrics().colors[c], color: `var(--color-card-${c.toLowerCase()})` })),
  );
  protected readonly costs = computed<Column[]>(() => {
    const m = this.metrics().costs;
    return range(maxKey(m)).map((i) => ({ label: String(i), value: m[i] ?? 0 }));
  });
  protected readonly levels = computed<Column[]>(() => {
    const m = this.metrics().levels;
    return Object.keys(m)
      .map(Number)
      .sort((a, b) => a - b)
      .map((l) => ({ label: String(l), value: m[l] }));
  });
  protected readonly rarities = computed<Column[]>(() => CARD_RARITIES.map((r) => ({ label: r, value: this.metrics().rarities[r] ?? 0 })));
  protected readonly specialCosts = computed<Column[]>(() => {
    const m = this.metrics().specialCosts;
    return Object.keys(m).length ? range(maxKey(m)).map((i) => ({ label: String(i), value: m[i] ?? 0 })) : [];
  });
}
