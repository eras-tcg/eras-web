import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, TemplateRef, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EMPTY_FILTERS } from '@data/cards/card-filters';
import { filterOptions } from '@data/cards/card-rules';
import { DEFAULT_VIEW } from '../../cards/card-view';
import { BuilderFiltersDialogComponent } from './builder-filters-dialog.component';

@Component({ template: `<ng-template #body><p class="own">Colección</p></ng-template>` })
class HostComponent {
  readonly body = viewChild.required<TemplateRef<unknown>>('body');
}

describe('BuilderFiltersDialogComponent', () => {
  it("has the builder's own filters and the catalog's, without the order, and clears them all", () => {
    const clear = vi.fn();
    const data: Record<string, unknown> = { clear, ownActive: () => 0, filters: signal(EMPTY_FILTERS), view: signal(DEFAULT_VIEW), options: filterOptions([], [], null), editions: [] };
    TestBed.configureTestingModule({
      providers: [
        { provide: DIALOG_DATA, useValue: data },
        { provide: DialogRef, useValue: { close: vi.fn() } },
      ],
    });
    const host = TestBed.createComponent(HostComponent);
    host.detectChanges();
    data['body'] = host.componentInstance.body();
    const dialog = TestBed.createComponent(BuilderFiltersDialogComponent);
    dialog.detectChanges();
    const element = dialog.nativeElement as HTMLElement;
    expect(element.querySelector('.own')).not.toBeNull();
    expect(element.textContent).toContain('Requerimiento');
    expect(element.textContent).not.toContain('Ordenar por');
    expect([...element.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['Carta', 'Efectos', 'Edición y rareza', 'Valores', 'Mostrar']);
    expect(element.textContent).not.toContain('Tamaño de cartas');
    [...element.querySelectorAll('button')].find((b) => b.textContent?.includes('Limpiar filtros'))?.click();
    expect(clear).toHaveBeenCalled();
  });
});
