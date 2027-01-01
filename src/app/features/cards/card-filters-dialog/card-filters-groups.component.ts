import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, booleanAttribute, computed, input, signal } from '@angular/core';
import { CardFilters, NumberRange } from '@data/cards/card-filters';
import { FormFieldComponent } from '@ui/forms/form-field/form-field.component';
import { MultiselectComponent } from '@ui/forms/multiselect/multiselect.component';
import { RangeSliderComponent } from '@ui/forms/range-slider/range-slider.component';
import { ToggleGroupComponent } from '@ui/forms/toggle-group/toggle-group.component';
import { TabItem, TabsComponent } from '@ui/surfaces/tabs/tabs.component';
import { CardFiltersPanelComponent } from '../card-filters-panel/card-filters-panel.component';

type Group = 'card' | 'values' | 'effects' | 'edition' | 'show';

const GROUP_LABELS: Record<Group, string> = {
  card: 'Carta',
  values: 'Valores',
  effects: 'Efectos',
  edition: 'Edición',
  show: 'Mostrar',
};

/** How many filters are set in each group. */
export function activeByGroup(f: CardFilters): Record<Group, number> {
  const count = (...set: boolean[]) => set.filter(Boolean).length;
  const range = (r: NumberRange) => r.min !== null || r.max !== null;
  return {
    card: count(!!f.name, f.colors.length > 0, !!f.type, f.classes.length > 0, f.starterOnly),
    values: count(range(f.cost), range(f.level), range(f.strength), range(f.specialCost)),
    effects: count(f.keywords.length > 0, f.tags.length > 0, !!f.specialSummon, !!f.requirement),
    edition: count(!!f.edition, f.rarities.length > 0, f.frames.length > 0, f.borders.length > 0),
    show: count(f.pool !== 'legal'),
  };
}

/**
 * The catalog's filters for a dialog, grouped by what they are about: every group in sight with its
 * heading, or on phones one at a time, chosen in tabs. The page's own filters, and its order, are projected into the
 * last group.
 */
@Component({
  selector: 'eras-card-filters-groups',
  imports: [NgTemplateOutlet, TabsComponent, FormFieldComponent, MultiselectComponent, RangeSliderComponent, ToggleGroupComponent],
  templateUrl: './card-filters-groups.component.html',
  styleUrl: './card-filters-groups.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardFiltersGroupsComponent extends CardFiltersPanelComponent {
  /** How many of the page's own (projected) filters are set. */
  readonly ownActive = input(0);
  /** With the search by name, first. */
  readonly withName = input(false, { transform: booleanAttribute });

  protected readonly group = signal<Group>('card');
  /** On phones: each group with how many filters it has set, as the others are out of sight. */
  protected readonly tabs = computed<TabItem[]>(() => {
    const active = activeByGroup(this.filters());
    active.show += this.ownActive();
    return (Object.keys(GROUP_LABELS) as Group[]).map((key) => ({
      key,
      label: active[key] ? `${GROUP_LABELS[key]} (${active[key]})` : GROUP_LABELS[key],
    }));
  });

  protected choose(key: string): void {
    this.group.set(key as Group);
  }
}
