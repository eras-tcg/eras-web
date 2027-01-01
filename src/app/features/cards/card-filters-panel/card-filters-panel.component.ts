import { ChangeDetectionStrategy, Component, booleanAttribute, computed, input, model, output } from '@angular/core';
import { CARD_BORDERS, CARD_BORDER_LABELS, CARD_FRAMES, CARD_FRAME_LABELS, CARD_POOL_LABELS, CardFilters, CardPool, CardSortKey, NumberRange } from '@data/cards/card-filters';
import { FilterOptions } from '@data/cards/card-rules';
import { CARD_TYPE_LABELS, COLOR_LABELS, SPECIAL_SUMMON_LABELS } from '@data/cards/card.model';
import { Edition } from '@data/editions/edition.model';
import { FormFieldComponent } from '@ui/forms/form-field/form-field.component';
import { MultiselectComponent } from '@ui/forms/multiselect/multiselect.component';
import { RangeSliderComponent } from '@ui/forms/range-slider/range-slider.component';
import { ToggleGroupComponent, ToggleOption } from '@ui/forms/toggle-group/toggle-group.component';
import { StackComponent } from '@ui/layout/stack/stack.component';
import { ButtonComponent } from '@ui/primitives/button/button.component';
import { IconComponent } from '@ui/primitives/icon/icon.component';
import { CardView, SORT_OPTIONS } from '../card-view';

type RangeKey = 'cost' | 'level' | 'strength' | 'specialCost';
type ListKey = 'classes' | 'keywords' | 'tags' | 'rarities' | 'frames' | 'borders';

/**
 * Sidebar with every card filter plus the grid view options and the catalog's marks ("Mostrar obtenidas" first,
 * "Sin metadatos" for editors with the view's preferences at the end). Stateless: emits the new values; the marks are
 * two-way (`model`), the page remembers them on the device.
 */
@Component({
  selector: 'eras-card-filters-panel',
  imports: [StackComponent, FormFieldComponent, MultiselectComponent, RangeSliderComponent, ButtonComponent, IconComponent, ToggleGroupComponent],
  templateUrl: './card-filters-panel.component.html',
  styles: `
    /* In a dialog there is width: as many columns as fit */
    :host(.filters-only) .all { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(12rem, 100%), 1fr)); grid-auto-flow: dense; }
    /* Long names in a narrow column: smaller, and in two lines before being cut */
    :host(.filters-only) ::ng-deep .segment:not(.swatch) { min-inline-size: 0; padding-inline: var(--space-1); font-size: var(--font-size-xs); line-height: 1.1; white-space: normal; }
  `,
  host: { '[class.filters-only]': 'filtersOnly()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardFiltersPanelComponent {
  readonly filters = input.required<CardFilters>();
  readonly options = input.required<FilterOptions>();
  readonly editions = input.required<readonly Edition[]>();
  readonly view = input.required<CardView>();
  /** "Sin metadatos" is for card editors only. */
  readonly canManage = input(false, { transform: booleanAttribute });

  /** Only the filters, in columns (a dialog): no order, view or marks; the host's own filters are projected first. */
  readonly filtersOnly = input(false, { transform: booleanAttribute });

  /** Each card in the player's finest finish; in grey the ones they lack. */
  readonly showCollection = model(false);
  /** Marks the cards without metadata (editors). */
  readonly showNoMeta = model(false);

  readonly filtersChange = output<CardFilters>();
  readonly viewChange = output<CardView>();

  protected readonly sortOptions = SORT_OPTIONS;
  protected readonly typeLabels = CARD_TYPE_LABELS;
  protected readonly summonLabels = SPECIAL_SUMMON_LABELS;
  protected readonly colorLabels = COLOR_LABELS;

  protected readonly colorOptions = computed<ToggleOption[]>(() =>
    this.options().colors.map((c) => ({ value: c, label: COLOR_LABELS[c] ?? c, color: `var(--color-card-${c.toLowerCase()})`, swatch: true })),
  );
  /** All colors on = no color filter (same as the legacy page). */
  protected readonly activeColors = computed(() => (this.filters().colors.length ? this.filters().colors : this.options().colors));
  /** Same rule as colors: no rarity filter = every rarity on. */
  protected readonly activeRarities = computed(() => (this.filters().rarities.length ? this.filters().rarities : this.options().rarities));
  protected readonly rarityOptions = computed<ToggleOption[]>(() =>
    this.options().rarities.map((r) => ({ value: r, label: r, color: `var(--color-rarity-${r.toLowerCase()})` })),
  );
  protected readonly poolOptions: ToggleOption[] = (Object.keys(CARD_POOL_LABELS) as CardPool[]).map((value) => ({ value, label: CARD_POOL_LABELS[value] }));
  protected readonly colorModeOptions: ToggleOption[] = [
    { value: 'any', label: 'Cualquier color' },
    { value: 'identity', label: 'Solo identidad' },
  ];
  protected readonly viewOptions: ToggleOption[] = [
    { value: 'collapse', label: 'Colapsar repetidas' },
    { value: 'all', label: 'Mostrar todas' },
  ];

  protected set<K extends keyof CardFilters>(key: K, value: CardFilters[K]): void {
    this.filtersChange.emit({ ...this.filters(), [key]: value });
  }

  protected setText(key: 'name' | 'type' | 'specialSummon' | 'requirement' | 'edition', event: Event): void {
    this.set(key, (event.target as HTMLInputElement | HTMLSelectElement).value);
  }

  protected setRange(key: RangeKey, value: NumberRange): void {
    this.set(key, value);
  }

  protected setList(key: ListKey, value: string[]): void {
    this.set(key, value);
  }

  /** Same behaviour as the legacy page: all colors on = no color filter. */
  protected toggleColor(color: string): void {
    this.set('colors', toggleInAll(this.filters().colors, color, this.options().colors));
  }

  protected toggleRarity(rarity: string): void {
    this.setList('rarities', toggleInAll(this.filters().rarities, rarity, this.options().rarities));
  }

  /** The card's design and its gold border: the same rule as the colors (all on = no filter). */
  protected readonly frameOptions: ToggleOption[] = CARD_FRAMES.map((v) => ({ value: v, label: CARD_FRAME_LABELS[v] }));
  protected readonly borderOptions: ToggleOption[] = CARD_BORDERS.map((v) => ({ value: v, label: CARD_BORDER_LABELS[v] }));
  protected readonly activeFrames = computed(() => (this.filters().frames.length ? this.filters().frames : [...CARD_FRAMES]));
  protected readonly activeBorders = computed(() => (this.filters().borders.length ? this.filters().borders : [...CARD_BORDERS]));

  protected toggleFrame(frame: string): void {
    this.setList('frames', toggleInAll(this.filters().frames, frame, CARD_FRAMES));
  }

  protected toggleBorder(border: string): void {
    this.setList('borders', toggleInAll(this.filters().borders, border, CARD_BORDERS));
  }

  protected setView<K extends keyof CardView>(key: K, value: CardView[K]): void {
    this.viewChange.emit({ ...this.view(), [key]: value });
  }

  protected setSort(event: Event): void {
    this.setView('sort', (event.target as HTMLSelectElement).value as CardSortKey);
  }

  protected setSize(event: Event): void {
    this.setView('size', (event.target as HTMLInputElement).valueAsNumber);
  }
}

/**
 * Toggle where "nothing selected" means "everything on": the first click keeps only that value,
 * the next ones add or remove values, and selecting all (or none) goes back to no filter.
 */
function toggleInAll(current: readonly string[], value: string, all: readonly string[]): string[] {
  let next: string[];
  if (current.length === 0) next = [value];
  else if (current.includes(value)) next = current.filter((v) => v !== value);
  else next = [...current, value];
  return next.length >= all.length ? [] : next;
}
