import { DestroyRef, Directive, ElementRef, afterNextRender, inject } from '@angular/core';

/**
 * How much a text must shrink so that its widest word fits its box (1: it fits as it is). `padding`: the box's own
 * inline padding, which does not shrink with the text.
 */
export function fitWordsScale(scrollWidth: number, clientWidth: number, padding = 0): number {
  const room = clientWidth - padding;
  const text = scrollWidth - padding;
  if (room <= 0 || text <= room) return 1;
  return Math.floor((room / text) * 1000) / 1000;
}

/**
 * A title that breaks between words only, never inside one: when a word is wider than the box, sets `--fit-words`
 * (the factor its font size takes, `calc(… * var(--fit-words, 1))`) so that word fits. Measured once shown and again
 * when the box changes size.
 *
 * <span class="title" erasFitWords>…</span>   .title { font-size: calc(min(1rem, 7cqi) * var(--fit-words, 1)); }
 */
@Directive({ selector: '[erasFitWords]' })
export class FitWordsDirective {
  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    const measure = () => {
      element.style.removeProperty('--fit-words');
      const style = getComputedStyle(element);
      const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const scale = fitWordsScale(element.scrollWidth, element.clientWidth, padding);
      if (scale < 1) element.style.setProperty('--fit-words', String(scale));
    };
    afterNextRender(() => {
      measure();
      const observer = new ResizeObserver(() => measure());
      observer.observe(element.parentElement ?? element);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
