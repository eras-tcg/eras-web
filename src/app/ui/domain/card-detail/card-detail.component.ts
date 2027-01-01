import { ChangeDetectionStrategy, Component, booleanAttribute, input, output } from '@angular/core';
import { ButtonComponent } from '../../primitives/button/button.component';
import { IconComponent } from '../../primitives/icon/icon.component';
import { CardFact, CardFactsComponent } from '../card-facts/card-facts.component';
import { CardImageComponent } from '../card-image/card-image.component';
import { RarityTabComponent } from '../rarity-tab/rarity-tab.component';
import { ColorPipComponent } from '../color-pip/color-pip.component';
import { HoldPeekDirective } from '../../utilities/hold-peek';

export interface CardTextSegment {
  kind: 'text' | 'keyword' | 'note';
  text: string;
}

export interface CardTextLine {
  segments: CardTextSegment[];
  tags: string[];
}

export interface CardTextGroup {
  title: string;
  lines: CardTextLine[];
}

/**
 * Full view of one card: name, printing badges (with previous/next printing arrows),
 * facts, effect text and the image. Admin actions go into [detail-actions]; controls for the card (as the deck
 * builder's copies bar) into [detail-top], right under the printing badges, and [detail-under-image] right under
 * the image.
 */
@Component({
  selector: 'eras-card-detail',
  imports: [
    ButtonComponent,
    IconComponent,
    CardImageComponent,
    RarityTabComponent,
    ColorPipComponent,
    CardFactsComponent,
    HoldPeekDirective,
  ],
  templateUrl: './card-detail.component.html',
  styleUrl: './card-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.stacked]': 'stacked()', '[class.fill]': 'fill()', '[class.image-first]': 'imageFirst()' },
})
export class CardDetailComponent {
  /**
   * One column for narrow containers (side panels), compact: name and printing, [detail-top], the image, the facts
   * and the effect text.
   */
  readonly stacked = input(false, { transform: booleanAttribute });
  /**
   * Takes its container's whole size, which stays the same from card to card (a dialog of a fixed size): the image and
   * [detail-under-image] fill the height and never move, the rest of the width is for the text, the only part that
   * scrolls. The container says how tall [detail-under-image] is with `--detail-under-size`.
   */
  readonly fill = input(false, { transform: booleanAttribute });
  /** With `fill`, side by side: the image on the left, and the text and its controls on the right (by the thumb). */
  readonly imageFirst = input(false, { transform: booleanAttribute });
  readonly name = input.required<string>();
  readonly edition = input.required<string>();
  readonly number = input<number | null>(null);
  readonly color = input<string | null>(null);
  readonly colorLabel = input<string | null>(null);
  readonly imageUrl = input<string | null>(null);
  /** A foil copy shines over its image: holographic (foil) or starlight (prism). */
  readonly foil = input<'foil' | 'prism' | null>(null);
  /** The card's rarity, on a tab over the image's top edge; null: no tab. */
  readonly rarity = input<string | null>(null);
  readonly facts = input<CardFact[]>([]);
  readonly textGroups = input<CardTextGroup[]>([]);
  readonly notice = input<string | null>(null);
  readonly hasPreviousPrinting = input(false);
  readonly hasNextPrinting = input(false);
  /** Total printings of this name; arrows show only when > 1. */
  readonly printings = input(1);

  readonly previousPrinting = output<void>();
  readonly nextPrinting = output<void>();
  /** The image can be clicked or held pressed (imageOpened); `zoomLabel` says what it opens. */
  readonly zoomable = input(false, { transform: booleanAttribute });
  readonly zoomLabel = input('Ver la carta');
  /** The image leans toward the pointer, its shine moving (eras-card-image `live`). */
  readonly live = input(false, { transform: booleanAttribute });
  /** The card's shine image when it cannot be found from `imageUrl` (eras-card-image `shineSrc`). */
  readonly shineSrc = input<string | null>(null);
  /** Without the glossy coat (an alternative art, eras-card-image `noGloss`). */
  readonly noGloss = input(false, { transform: booleanAttribute });
  readonly imageOpened = output<void>();
}
