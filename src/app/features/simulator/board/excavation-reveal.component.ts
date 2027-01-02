import { ChangeDetectionStrategy, Component, DestroyRef, DOCUMENT, ElementRef, Injector, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { GameStore } from '@data/simulator/game.store';
import { GameEvent, GameState } from '@data/simulator/simulator.model';
import { CardFaceComponent } from '@ui/domain/card-face/card-face.component';
import { BoardChoreography } from './board-choreography';
import { pile } from './board-dom';
import { ExcavatedCard, excavatedCards, excavationGrid, excavationStep } from './excavation';
import { TIMING } from './timing';

/** An excavation being shown. */
interface Shown {
  title: string;
  cards: ExcavatedCard[];
  rows: number;
  columns: number;
  mine: boolean;
}

/** The longest the first card waits for the pictures to load. */
const PICTURES_MS = 700;

/**
 * "Excava cartas": they leave the top of the deck one by one, turning face up in their order, for both players, until the card looked for
 * (it lights up) or the last one. A step of BoardChoreography, before the update is shown: what follows (a card taken, a choice, the
 * rival's or the bot's next action) waits until it ends. It is a modal dialog, so nothing under it can be used meanwhile, and a click
 * does not skip it: every card is seen.
 */
@Component({
  selector: 'eras-excavation-reveal',
  imports: [CardFaceComponent],
  template: `
    <dialog #dialog class="excavation" [class.rival]="!shown()?.mine" [attr.aria-label]="shown()?.title" (cancel)="$event.preventDefault()" (close)="keepOpen()">
      @if (shown(); as s) {
        <p class="title">{{ s.title }}</p>
        <ol class="cards" [style.--rows]="s.rows" [style.--columns]="s.columns">
          @for (c of s.cards; track $index) {
            <li class="card" [class.found]="c.found && landed() > $index" [attr.aria-hidden]="landed() > $index ? null : true">
              <span class="turning">
                <eras-card-face class="back" hidden />
                <eras-card-face class="face" [src]="c.imageUrl" [name]="c.name" [alt]="c.name ?? 'Carta excavada'" eager />
              </span>
            </li>
          }
        </ol>
        <p class="count" role="status">{{ caption(s) }}</p>
      }
    </dialog>
  `,
  styles: `
    .excavation {
      --tone: var(--color-sim-ally);
      --gap: clamp(0.35rem, 1.2vw, 0.9rem);

      position: fixed;
      inset: 0;
      inline-size: 100%;
      max-inline-size: none;
      block-size: 100%;
      max-block-size: none;
      margin: 0;
      padding: var(--space-3);
      border: 0;
      overflow: hidden;
      background: radial-gradient(ellipse 90% 75% at 50% 50%, rgb(0 0 0 / 72%), rgb(0 0 0 / 45%) 80%, rgb(0 0 0 / 30%));
      color: #fff;
      font-size: var(--font-size-sm);
      text-align: center;
    }
    .excavation[open] { display: grid; align-content: center; justify-items: center; gap: var(--space-3); }
    .excavation.rival { --tone: var(--color-sim-rival); }
    .excavation::backdrop { background: none; }
    .title, .count { margin: 0; padding: var(--space-1) var(--space-3); border-radius: var(--radius-pill); background: rgb(0 0 0 / 65%); }
    .title { font-weight: var(--font-weight-bold); }
    /* As big as the rows and columns leave room for, and never bigger than a card shown big */
    .cards {
      --inline: calc((100vw - 2 * var(--space-3)) / var(--columns) - var(--gap));
      --block: calc(((100dvh - 7.5rem) / var(--rows) - var(--gap)) * 63 / 88);

      display: grid;
      grid-template-columns: repeat(var(--columns), min(12rem, var(--inline), var(--block)));
      justify-content: center;
      gap: var(--gap);
      margin: 0;
      padding: 0;
      list-style: none;
      perspective: 70rem;
    }
    .card { position: relative; aspect-ratio: 63 / 88; visibility: hidden; transform-style: preserve-3d; }
    .turning { position: absolute; inset: 0; display: block; transform-style: preserve-3d; }
    .turning > eras-card-face { position: absolute; inset: 0; backface-visibility: hidden; }
    .back { transform: rotateY(180deg); }
    .card.found::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: var(--radius-card);
      box-shadow: 0 0 0 3px var(--tone), 0 0 2rem 0.6rem var(--tone);
      animation: found calc(0.45s * var(--sim-pace, 1)) ease backwards;
    }
    @keyframes found { from { opacity: 0; scale: 1.25; } }
    /* A phone held upright asks to be turned: nothing over that */
    @media (orientation: portrait) and (max-width: 29.99rem) { .excavation { opacity: 0; } }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExcavationRevealComponent {
  private readonly game = inject(GameStore);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly shown = signal<Shown | null>(null);
  /** How many cards are already face up. */
  protected readonly landed = signal(0);
  private gone = false;

  constructor() {
    inject(BoardChoreography).register({ excavate: (next, event) => this.play(next, event) });
    inject(DestroyRef).onDestroy(() => (this.gone = true));
  }

  protected caption(s: Shown): string {
    const count = this.landed();
    const last = s.cards[count - 1];
    return `${count} de ${s.cards.length}` + (last?.name ? ` · ${last.name}` : '');
  }

  /** A second Esc closes a modal dialog whatever it says: open again while it plays. */
  protected keepOpen(): void {
    if (this.shown() && !this.gone) this.dialog().nativeElement.showModal();
  }

  private async play(next: GameState, event: GameEvent): Promise<void> {
    const cards = excavatedCards(event);
    if (!cards.length || !event.playerId) return;
    const mine = event.playerId === this.game.myState()?.userId;
    const who = mine ? 'Excavas tu mazo' : `${next.players?.[event.playerId]?.username ?? 'El rival'} excava su mazo`;
    const source = next.chain?.find((e) => e.id === event.effectId)?.sourceName;
    this.landed.set(0);
    this.shown.set({ title: source ? `${who} · ${source}` : who, cards, mine, ...excavationGrid(cards.length) });
    await new Promise<void>((done) => afterNextRender(() => done(), { injector: this.injector }));
    const dialog = this.dialog().nativeElement;
    try {
      if (!dialog.open) dialog.showModal();
      await this.pictures(dialog);
      await this.leaveDeck(dialog, event.playerId, cards.length);
      // The card found (or the last one) seen for a moment
      await wait(TIMING.excavateHold);
      await dialog.animate([{ opacity: 1 }, { opacity: 0 }], { duration: TIMING.excavateOut, fill: 'forwards' }).finished.catch(() => undefined);
    } finally {
      this.shown.set(null);
      if (dialog.open) dialog.close();
      dialog.getAnimations().forEach((a) => a.cancel());
    }
  }

  /** Their pictures loaded, or a short wait: a card turns over showing what it is. */
  private async pictures(dialog: HTMLElement): Promise<void> {
    const loading = [...dialog.querySelectorAll<HTMLImageElement>('.face img')].map((img) => img.decode().catch(() => undefined));
    await Promise.race([Promise.all(loading), wait(PICTURES_MS)]);
  }

  /** Each card from the deck to its place, turning face up on the way, one after another; done when the last one is there. */
  private async leaveDeck(dialog: HTMLElement, ownerId: string, count: number): Promise<void> {
    const deck = pile(this.document, ownerId, 'deck')?.getBoundingClientRect();
    const places = [...dialog.querySelectorAll<HTMLElement>('.card')];
    const step = TIMING.excavate * excavationStep(count);
    await Promise.all(
      places.map(async (place, i) => {
        await wait(i * step);
        if (this.gone) return;
        const to = place.getBoundingClientRect();
        const x = deck ? deck.left + deck.width / 2 - (to.left + to.width / 2) : 0;
        const y = deck ? deck.top + deck.height / 2 - (to.top + to.height / 2) : 0;
        const scale = deck && to.height ? Math.min(1, deck.height / to.height) : 0.5;
        place.style.visibility = 'visible';
        const timing = { duration: TIMING.excavate, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' };
        place.animate([{ transform: `translate(${x}px, ${y}px) scale(${scale})` }, { transform: 'none' }], timing);
        await place
          .querySelector('.turning')
          ?.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(180deg)', offset: 0.2 }, { transform: 'none' }], timing)
          .finished.catch(() => undefined);
        this.landed.update((n) => Math.max(n, i + 1));
      }),
    );
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}
