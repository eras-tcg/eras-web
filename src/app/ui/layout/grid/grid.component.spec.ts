import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { GridComponent } from './grid.component';

@Component({
  imports: [GridComponent],
  template: `<eras-grid minColumn="var(--card-thumb)" [fixed]="fixed()" [gap]="2" />`,
})
class HostComponent {
  readonly fixed = signal(false);
}

describe('GridComponent', () => {
  function grid(fixed: boolean): HTMLElement {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.fixed.set(fixed);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('eras-grid') as HTMLElement;
  }

  it('stretches its columns to fill the row by default', () => {
    const el = grid(false);
    expect(el.style.gridTemplateColumns).toBe('repeat(auto-fill, minmax(min(var(--card-thumb), 100%), 1fr))');
    expect(el.style.justifyContent).toBe('');
  });

  it('keeps every column exactly at minColumn when fixed, filled from the start', () => {
    const el = grid(true);
    expect(el.style.gridTemplateColumns).toBe('repeat(auto-fill, var(--card-thumb))');
    expect(el.style.justifyContent).toBe('start');
  });
});
