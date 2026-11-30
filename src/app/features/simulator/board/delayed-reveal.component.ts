import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, effect, inject, signal, untracked, viewChildren } from '@angular/core';
import { CardsStore } from '@data/cards/cards.store';
import { playsTimeline } from '@data/simulator/game-rules';
import { GameStore } from '@data/simulator/game.store';
import { GameState, PendingEffect } from '@data/simulator/simulator.model';
import { IconComponent } from '@ui/primitives/icon/icon.component';
import { delayedResolving } from './delayed-links';
import { TIMING } from './timing';

/** A delayed effect resolving: its card and why it acts now. */
interface Shown {
  id: number;
  imageUrl: string | null;
  name: string;
  label: string;
  mine: boolean;
}

/**
 * A delayed effect (the rest of an earlier one, "al final del turno: …") resolving: its card's picture with a clock shows
 * for a moment on the right of the screen, so it is clear why what it does happens now. On the right, so the choices on
 * the left stay in sight; it does not stop the game nor the clicks (designer, 2026-11-29, as in Master Duel).
 */
@Component({
  selector: 'eras-delayed-reveal',
  imports: [IconComponent],
  template: `
    @if (current(); as s) {
      <div #reveal popover="manual" class="delayed" [class.rival]="!s.mine" role="status" aria-live="polite">
        <span class="card">
          @if (s.imageUrl) {
            <img [src]="s.imageUrl" [alt]="s.name" />
          } @else {
            <span class="name">{{ s.name }}</span>
          }
          <span class="clock" aria-hidden="true"><eras-icon name="clock" /></span>
        </span>
        <span class="caption">
          <strong>Efecto diferido</strong>
          <span>{{ s.name }} · {{ s.label }}</span>
        </span>
      </div>
    }
  `,
  styles: `
    .delayed {
      position: fixed;
      inset: auto;
      inset-inline-end: max(var(--space-4), env(safe-area-inset-right));
      inset-block-start: 50%;
      translate: 0 -50%;
      margin: 0;
      padding: var(--space-3);
      display: grid;
      justify-items: center;
      gap: var(--space-2);
      inline-size: min(11rem, 28vw);
      border: 2px solid var(--color-warning);
      border-radius: var(--radius-lg, 0.75rem);
      background: rgb(8 20 32 / 85%);
      color: #f4f4f6;
      pointer-events: none;
      animation: delayed-in var(--sim-delayed, 1.6s) ease forwards;
    }
    .card { position: relative; display: block; inline-size: 100%; aspect-ratio: 5 / 7; }
    .card img { inline-size: 100%; block-size: 100%; object-fit: cover; border-radius: var(--radius-md, 0.5rem); }
    .name { display: grid; place-items: center; block-size: 100%; text-align: center; font-weight: 700; }
    .clock {
      position: absolute;
      inset-block-end: -0.5rem;
      inset-inline-end: -0.5rem;
      display: grid;
      place-items: center;
      inline-size: 2.4rem;
      block-size: 2.4rem;
      border-radius: 50%;
      background: var(--color-warning);
      color: #1a1206;
      box-shadow: 0 2px 8px rgb(0 0 0 / 50%);
      animation: tick 0.8s ease-in-out 2;
    }
    .caption { display: grid; justify-items: center; gap: 0.15rem; text-align: center; font-size: var(--font-size-sm); }
    .caption strong { color: var(--color-warning); }
    @keyframes delayed-in {
      0% { opacity: 0; transform: translateX(1.5rem); }
      15%, 80% { opacity: 1; transform: none; }
      100% { opacity: 0; }
    }
    @keyframes tick { 50% { transform: rotate(-12deg) scale(1.1); } }
    @media (prefers-reduced-motion: reduce) {
      .delayed, .clock { animation: none; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DelayedRevealComponent {
  private readonly game = inject(GameStore);
  private readonly cards = inject(CardsStore);
  private readonly reveals = viewChildren<ElementRef<HTMLElement>>('reveal');
  protected readonly current = signal<Shown | null>(null);
  private readonly queue: Shown[] = [];
  private ids = 0;
  /** The delayed links already shown (null until the first state: one resolving on joining is not shown). */
  private shown: Set<string> | null = null;
  private previous: PendingEffect[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const state = this.game.state();
      untracked(() => this.collect(state));
    });
    afterRenderEffect(() => {
      for (const r of this.reveals()) {
        const el = r.nativeElement;
        if (!el.matches(':popover-open')) el.showPopover?.();
      }
    });
  }

  private collect(state: GameState | null): void {
    const chain = state?.chain ?? [];
    const previous = this.previous;
    this.previous = chain;
    if (this.shown === null || !state || !playsTimeline(state.status)) {
      this.shown = new Set(chain.filter((e) => e.delayed && e.resolutionId).map((e) => e.id));
      return;
    }
    const me = this.game.myState()?.userId;
    for (const e of delayedResolving(previous, chain, this.shown)) {
      const slot = this.find(state, e.sourceInstanceId);
      const imageUrl = slot?.imageUrl ?? this.cards.cards().find((c) => c.name === e.sourceName)?.image_url ?? null;
      this.queue.push({ id: ++this.ids, imageUrl, name: e.sourceName, label: e.label, mine: e.controllerId === me });
    }
    if (!chain.length) this.shown = new Set();
    if (!this.current()) this.next();
  }

  private find(state: GameState, id: string) {
    for (const p of Object.values(state.players ?? {})) {
      for (const c of [...p.field, ...p.hand, ...p.tributeZone, ...p.discardPile, ...p.lifeStack, ...p.deck]) {
        if (c.instanceId === id) return c;
        const attached = [...c.materials, ...c.resources].find((a) => a.instanceId === id);
        if (attached) return attached;
      }
    }
    return null;
  }

  private next(): void {
    const item = this.queue.shift() ?? null;
    this.current.set(item);
    this.timer = item ? setTimeout(() => this.next(), TIMING.delayedShow) : null;
  }
}
