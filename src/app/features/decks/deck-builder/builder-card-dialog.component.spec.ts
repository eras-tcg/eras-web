import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, TemplateRef, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BuilderCardDialogComponent } from './builder-card-dialog.component';

@Component({ template: `<ng-template #body><p class="count">{{ count() }} en el mazo</p></ng-template>` })
class HostComponent {
  readonly body = viewChild.required<TemplateRef<unknown>>('body');
  readonly count = signal(3);
}

describe('BuilderCardDialogComponent', () => {
  it("shows the builder's card, its copies live, and closes", () => {
    const data: { body?: TemplateRef<unknown> } = {};
    const close = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: DIALOG_DATA, useValue: data },
        { provide: DialogRef, useValue: { close } },
      ],
    });
    const host = TestBed.createComponent(HostComponent);
    host.detectChanges();
    data.body = host.componentInstance.body();
    const dialog = TestBed.createComponent(BuilderCardDialogComponent);
    dialog.detectChanges();
    const element = dialog.nativeElement as HTMLElement;
    expect(element.querySelector('.count')?.textContent).toBe('3 en el mazo');
    host.componentInstance.count.set(4);
    host.detectChanges();
    dialog.detectChanges();
    expect(element.querySelector('.count')?.textContent).toBe('4 en el mazo');
    element.querySelector<HTMLButtonElement>('[aria-label="Cerrar"]')?.click();
    expect(close).toHaveBeenCalled();
  });
});
