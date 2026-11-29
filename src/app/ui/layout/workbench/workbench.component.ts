import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Three working panes: [pane-start] | main | [pane-end]. Each pane scrolls on its own on wide
 * screens; on medium screens the start pane moves below; on narrow ones they stack (main, start, end), and a
 * start pane whose content is marked `data-idle` (nothing selected) is left out.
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
      grid-template-columns: minmax(16rem, 20rem) minmax(0, 1fr) minmax(18rem, 26rem);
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
    @media (max-width: 75rem) {
      :host {
        grid-template-columns: minmax(0, 1fr) minmax(18rem, 24rem);
        grid-template-areas: 'main end' 'start end';
        grid-template-rows: minmax(0, 1fr) auto;
      }
      .start { max-block-size: 24rem; }
    }
    @media (max-width: 48rem) {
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
        grid-template-columns: minmax(9.5rem, 12rem) minmax(0, 1fr) minmax(0, 1.4fr);
        grid-template-areas: 'start main end';
        grid-template-rows: minmax(0, 1fr);
        gap: var(--space-2);
        block-size: auto;
        min-block-size: 0;
      }
      .pane { overflow: auto; padding: var(--space-2); }
      .start { max-block-size: none; }
      .end { max-block-size: none; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkbenchComponent {}
