import { ChangeDetectionStrategy, Component, booleanAttribute, input, output } from '@angular/core';
import { CardImageComponent } from '../card-image/card-image.component';
import { RarityTabComponent } from '../rarity-tab/rarity-tab.component';

/**
 * Clickable card in a grid; `count` shows "×N" in the corner, `dimmed` greys it out, `foil` makes it shine. `rarity`
 * (a string, even empty) puts the rarity tab over its top edge and leaves room for it.
 */
@Component({
  selector: 'eras-card-thumb',
  imports: [CardImageComponent, RarityTabComponent],
  host: {
    '[class.with-rarity]': 'rarity() !== null && !rarityOver()',
    '[class.rarity-over]': '!!rarity() && rarityOver()',
  },
  template: `
    @if (rarity()) {
      <span
        [erasRarityTab]="rarity()"
        [over]="rarityOver()"
        [attr.aria-label]="'Rareza ' + rarity()"
      ></span>
    }
    <button
      type="button"
      [attr.aria-label]="label()"
      [class.dimmed]="dimmed()"
      [class.active]="active()"
      (click)="selected.emit()"
    >
      <eras-card-image
        [src]="imageUrl()"
        [alt]="name()"
        [badge]="badge()"
        [badgeTone]="badgeTone()"
        [foil]="foil()"
        [shineSrc]="shineSrc()"
        [noGloss]="noGloss()"
      />
      @if (count() > 1 || (showSingleCount() && count() === 1)) {
        <span class="count">×{{ count() }}</span>
      }
    </button>
  `,
  styles: `
    /* It lifts on hover with its rarity tab */
    :host {
      position: relative;
      display: block;
      transition: transform var(--duration-fast) var(--easing-standard);
    }
    :host(:hover) {
      transform: translateY(-2px);
    }
    :host(.with-rarity) {
      margin-block-start: var(--rarity-tab-height, 1.5rem);
    }
    button {
      position: relative;
      z-index: 1;
      display: block;
      inline-size: 100%;
      padding: 0;
      border: 0;
      border-radius: var(--radius-md);
      background: none;
      cursor: pointer;
      transition: opacity var(--duration-fast) var(--easing-standard);
    }
    button.active {
      outline: 2px solid var(--color-primary);
      outline-offset: 2px;
    }
    button.dimmed {
      opacity: 0.4;
    }
    .count {
      position: absolute;
      inset-block-start: var(--space-2);
      inset-inline-end: var(--space-2);
      padding: var(--space-1) var(--space-2);
      border-radius: var(--radius-pill);
      background: rgb(0 0 0 / 75%);
      color: #fff;
      font-size: var(--font-size-sm);
      font-weight: var(--font-weight-bold);
    }
    /* Under a rarity tab on the card */
    /* The card is the size reference of its tab (sizes in cqi scale with it) */
    :host(.rarity-over) {
      container-type: inline-size;
    }
    :host(.rarity-over) .count {
      inset-block-start: calc(var(--rarity-tab-height, 1.5rem) + var(--space-1));
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardThumbComponent {
  readonly name = input('');
  readonly imageUrl = input<string | null>(null);
  /** What the count says of the card, for screen readers. */
  readonly countNote = input('en el mazo');
  readonly badge = input<string | null>(null);
  readonly badgeTone = input<'danger' | 'info'>('danger');
  readonly count = input(0);
  /** Also show "×1" (e.g. in a search list, where 1 means "one already in the deck"). */
  readonly showSingleCount = input(false, { transform: booleanAttribute });
  readonly dimmed = input(false, { transform: booleanAttribute });
  readonly active = input(false, { transform: booleanAttribute });
  readonly foil = input<'foil' | 'prism' | null>(null);
  /** The card's shine image when its address says nothing of the card (an alternative art: its foil's cut). */
  readonly shineSrc = input<string | null>(null);
  /** Without the glossy coat (an alternative art: its texts may sit otherwise; its gold and foil cut are the card's). */
  readonly noGloss = input(false, { transform: booleanAttribute });
  /** The card's rarity for its tab; null: no tab (an empty string: room for it, no tab). */
  readonly rarity = input<string | null>(null);
  /** The rarity tab over the card, inside its top-right corner (no room left above it). */
  readonly rarityOver = input(false, { transform: booleanAttribute });
  readonly selected = output<void>();

  protected label(): string {
    const name = this.name() || 'Carta';
    return this.count() > 0 ? `${name}, ${this.count()} ${this.countNote()}` : name;
  }
}
