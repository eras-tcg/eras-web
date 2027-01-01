import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StepperComponent } from './stepper.component';

@Component({ imports: [StepperComponent], template: `<eras-stepper label="Copias" [max]="max()" [(value)]="copies" />` })
class HostComponent {
  readonly copies = signal(1);
  readonly max = signal(3);
}

describe('StepperComponent', () => {
  it('goes one by one and stops at both ends', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const [less, more] = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
    const press = (button: HTMLButtonElement) => {
      button.click();
      fixture.detectChanges();
    };
    expect(less.disabled).toBe(true);
    press(more);
    press(more);
    expect(fixture.componentInstance.copies()).toBe(3);
    expect(more.disabled).toBe(true);
    press(less);
    expect(fixture.componentInstance.copies()).toBe(2);
    expect(fixture.nativeElement.querySelector('.value').textContent).toBe('2');
  });
});
