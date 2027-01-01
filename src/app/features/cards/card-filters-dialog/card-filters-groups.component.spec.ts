import { TestBed } from '@angular/core/testing';
import { CardFilters, EMPTY_FILTERS } from '@data/cards/card-filters';
import { filterOptions } from '@data/cards/card-rules';
import { DEFAULT_VIEW } from '../card-view';
import { CardFiltersGroupsComponent, activeByGroup } from './card-filters-groups.component';

describe('CardFiltersGroupsComponent', () => {
  const filters: CardFilters = { ...EMPTY_FILTERS, type: 'CREATURE', starterOnly: true, cost: { min: 2, max: null }, pool: 'all' };

  it('counts the filters set in each group', () => {
    expect(activeByGroup(EMPTY_FILTERS)).toEqual({ card: 0, values: 0, effects: 0, edition: 0, show: 0 });
    expect(activeByGroup(filters)).toEqual({ card: 2, values: 1, effects: 0, edition: 0, show: 1 });
  });

  it("says in each tab how many it has set, the builder's own too, and shows the group chosen", () => {
    const fixture = TestBed.createComponent(CardFiltersGroupsComponent);
    const inputs = { filters, view: DEFAULT_VIEW, options: filterOptions([], [], null), editions: [], ownActive: 1 };
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const tabs = [...element.querySelectorAll<HTMLElement>('[role=tab]')];
    expect(tabs.map((t) => t.textContent?.trim())).toEqual(['Carta (2)', 'Valores (1)', 'Efectos', 'Edición', 'Mostrar (2)']);
    expect(element.textContent).not.toContain('Nombre');
    fixture.componentRef.setInput('withName', true);
    tabs[2].click();
    fixture.detectChanges();
    expect(element.querySelector('section.card')?.textContent).toContain('Nombre');
    expect(element.querySelector('section.current')?.getAttribute('aria-label')).toBe('Efectos');
  });
});
