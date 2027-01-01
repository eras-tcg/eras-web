import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Three working panes: [pane-start] | main | [pane-end]. Each pane scrolls on its own on wide
 * screens; on medium screens the start pane moves below; on narrow ones they stack (main, start, end), and a
 * start pane whose content is marked `data-idle` (nothing selected) is left out.
 *
 * A page that scales as a whole (class "scaled") sizes the side panes (--bench-start, --bench-end, --bench-columns)
 * and keeps the three side by side; under 1366px the start pane becomes a drawer over the main one.
 */
@Component({
  selector: 'eras-workbench',
  template: `
    <section class="pane start"><ng-content select="[pane-start]" /></section>
    <section class="pane main"><ng-content /></section>
    <section class="pane end"><ng-content select="[pane-end]" /></section>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: var(--bench-columns, minmax(16rem, 20rem) minmax(0, 1fr) minmax(18rem, 26rem));
      grid-template-areas: 'start main end';
      gap: var(--space-4);
      block-size: calc(100dvh - 8rem);
      min-block-size: 32rem;
    }
    .pane {
      min-inline-size: 0;
      min-block-size: 0;
      overflow: auto;
      overscroll-behavior: none;
      padding: var(--space-4);
      border: var(--border-width) solid var(--color-border);
      border-radius: var(--radius-lg);
      background: var(--color-surface-glass);
    }
    .start { grid-area: start; }
    .main { grid-area: main; }
    .end { grid-area: end; }
    /* A page that scales as a whole (class "scaled") sets its own columns (--bench-columns) and keeps three panes
       down to a tablet */
    @media (max-width: 75rem) {
      :host(:not(.scaled)) {
        grid-template-columns: minmax(0, 1fr) minmax(18rem, 24rem);
        grid-template-areas: 'main end' 'start end';
        grid-template-rows: minmax(0, 1fr) auto;
      }
      :host(:not(.scaled)) .start { max-block-size: 24rem; }
    }
    /* A scaled page under 1366px (where it stops scaling): the start pane (a selected item's detail) is a drawer over
       the main one, shown while something is selected, so the main pane and the end one keep their room. It opens on
       the main pane's far side, beside the end pane: the main pane fills from its start, so it covers the least */
    @media (min-width: 48rem) and (max-width: 85.37rem) and (min-height: 30.01rem) {
      :host(.scaled) {
        position: relative;
        grid-template-columns: minmax(0, 1fr) var(--bench-end, 26rem);
        grid-template-areas: 'main end';
      }
      /* Its own layer, so nothing inside it (a card's rarity tab, its buttons) shows through the drawer */
      :host(.scaled) .main { isolation: isolate; }
      :host(.scaled) .start {
        position: absolute;
        z-index: 3;
        inset-block: 0;
        inset-inline-end: calc(var(--bench-end, 26rem) + var(--space-4));
        inline-size: var(--bench-start, 20rem);
        background: var(--color-surface);
        box-shadow: 0 0.5rem 2rem rgb(0 0 0 / 0.5);
      }
      :host(.scaled) .start:has(> [data-idle]) { display: none; }
    }
    @media (max-width: 47.99rem) {
      :host {
        display: flex;
        flex-direction: column;
        block-size: auto;
      }
      .pane { overflow: visible; }
      /* The start pane (a selected item's detail) right above the search, so it is in sight of what was picked;
         with nothing to show (marked data-idle) it is left out */
      .main { order: 1; }
      .start { order: 2; max-block-size: none; }
      .start:has(> [data-idle]) { display: none; }
      .end { order: 3; max-block-size: 80dvh; overflow: auto; }
    }
    /* Phones in landscape (after the width rules, which it overrides): little height, so the three panes stay side
       by side, each scrolling on its own, and nothing goes below the screen */
    @media (orientation: landscape) and (max-height: 30rem) {
      :host {
        display: grid;
        grid-template-columns: var(--bench-phone-columns, minmax(9.5rem, 12rem) minmax(0, 1fr) minmax(0, 1.4fr));
        grid-template-areas: 'start main end';
        grid-template-rows: minmax(0, 1fr);
        gap: var(--space-2);
        block-size: auto;
        min-block-size: 0;
      }
      .pane { overflow: auto; padding: var(--space-2); }
      .start { max-block-size: none; }
      .end { max-block-size: none; }
      /* With nothing picked the start pane is left out, and the other two share its room */
      .start:has(> [data-idle]) { display: none; }
      :host(:has(> .start > [data-idle])) {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        grid-template-areas: 'main end';
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkbenchComponent {}
