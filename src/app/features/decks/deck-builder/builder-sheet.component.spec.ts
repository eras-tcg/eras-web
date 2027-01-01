import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { CUSTOM_ELEMENTS_SCHEMA, Component, TemplateRef, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { BuilderSheetComponent } from './builder-sheet.component';

@Component({ template: `<ng-template #body><p class="count">{{ count() }}</p></ng-template>` })
class HostComponent {
  readonly body = viewChild.required<TemplateRef<unknown>>('body');
  readonly count = signal(1);
}

describe('BuilderSheetComponent', () => {
  it("shows the builder's part, which stays live", () => {
    const data: { title: string; body?: TemplateRef<unknown> } = { title: 'Filtros' };
    TestBed.configureTestingModule({
      providers: [
        { provide: DIALOG_DATA, useValue: data },
        { provide: DialogRef, useValue: { close: vi.fn() } },
      ],
    });
    TestBed.overrideComponent(BuilderSheetComponent, { set: { imports: [NgTemplateOutlet], schemas: [CUSTOM_ELEMENTS_SCHEMA] } });
    const host = TestBed.createComponent(HostComponent);
    host.detectChanges();
    data.body = host.componentInstance.body();
    const sheet = TestBed.createComponent(BuilderSheetComponent);
    sheet.detectChanges();
    const count = () => (sheet.nativeElement as HTMLElement).querySelector('.count')?.textContent;
    expect(count()).toBe('1');
    host.componentInstance.count.set(2);
    host.detectChanges();
    sheet.detectChanges();
    expect(count()).toBe('2');
  });
});
