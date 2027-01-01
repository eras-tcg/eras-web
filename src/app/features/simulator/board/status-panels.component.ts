import { ChangeDetectionStrategy, Component, computed, effect, inject, output, signal, untracked } from '@angular/core';
import { siteOrigin } from '@core/http/api-config';
import { GameStore } from '@data/simulator/game.store';
import { PickCardComponent } from '@ui/domain/pick-card/pick-card.component';
import { GameCardComponent } from '@ui/domain/game-card/game-card.component';
import { AlertComponent } from '@ui/feedback/alert/alert.component';
import { StackComponent } from '@ui/layout/stack/stack.component';
import { ButtonComponent } from '@ui/primitives/button/button.component';
import { CardBackFrameComponent } from '@ui/surfaces/card-back-frame/card-back-frame.component';
import { CardPeekComponent } from './card-peek.component';
import { mulliganStarters } from './mulligan-starters';

/** Phase-gated panels over the board: starter choice (older rooms) and mulligan. The pre-room has its own view; the post-game is the end screen (eras-match-banner). */
@Component({
  selector: 'eras-status-panels',
  imports: [CardBackFrameComponent, StackComponent, GameCardComponent, AlertComponent, ButtonComponent, CardPeekComponent, PickCardComponent],
  template: `
    <!-- A side played by a bot (or a replay) has nothing to choose here -->
    @switch (game.sideByBot() ? null : game.status()) {
      @case ('SELECTING_STARTER') {
        <!-- In the game, before the mulligan: the Iniciador set aside (rule 3.0.2), when the deck has several -->
        <section class="box mulligan starter-choice">
          <eras-card-back-frame notches="top" />
          <div class="panel">
            <header class="head">
              <div>
                <h2 class="title">Iniciador</h2>
                <p class="subtitle">{{ aside().mine ? 'Esperando al rival…' : 'Elige el Iniciador con el que empiezas.' }}</p>
              </div>
            </header>
            @if (aside().mine; as c) {
              <div class="cards">
                <div class="slot starter">
                  <div class="starter-frame">
                    <eras-game-card [imageUrl]="c.imageUrl" [foil]="c.finish ?? null" [name]="c.cardName ?? null" />
                    <span class="starter-tag">Iniciador</span>
                  </div>
                  <eras-card-peek [card]="c" [mine]="true" />
                </div>
              </div>
            } @else {
              <div class="cards">
                @for (c of starters(); track c.cardId) {
                  <div class="slot">
                    <button erasPickCard type="button" class="pick" [attr.aria-label]="'Elegir ' + c.cardName" (click)="game.selectStarter(c.cardId)">
                      <eras-game-card [imageUrl]="c.imageUrl" [foil]="c.finish ?? null" [name]="c.cardName ?? null" />
                    </button>
                    <eras-card-peek [card]="c" [mine]="true" />
                  </div>
                } @empty {
                  <eras-alert tone="danger">Tu mazo no tiene criaturas con el keyword Iniciador.</eras-alert>
                }
              </div>
            }
          </div>
        </section>
      }
      @case ('MULLIGAN') {
        <section class="box mulligan">
          <eras-card-back-frame notches="top" />
          <div class="panel">
            <header class="head">
              <div>
                <h2 class="title">Mulligan</h2>
                <p class="subtitle">{{ mulliganSent() ? 'Esperando al rival…' : 'Elige las cartas que envías al fondo del mazo.' }}</p>
              </div>
              <!-- The rival's starter, set aside and revealed (rule 3.0.2): small, at the panel's top right -->
              @if (aside().rival; as c) {
                <figure class="rival-starter">
                  <div class="slot">
                    <eras-game-card [imageUrl]="c.imageUrl" [foil]="c.finish ?? null" [name]="c.cardName ?? null" />
                    <eras-card-peek [card]="c" [mine]="false" />
                  </div>
                  <figcaption>Iniciador del oponente</figcaption>
                </figure>
              }
            </header>
            @if (!mulliganSent()) {
              <!-- The opening hand: the five to choose from and, at its end, the starter that joins it (rule 3.0.6) -->
              <div class="cards">
                @for (c of topFive(); track c.instanceId) {
                  <div class="slot">
                    <button erasPickCard type="button" class="pick" tone="danger" [chosen]="toBottom().has(c.instanceId)" [attr.aria-label]="c.cardName" (click)="toggle(c.instanceId)">
                      <eras-game-card [imageUrl]="c.imageUrl" [foil]="c.finish ?? null" [name]="c.cardName ?? null" />
                      <span class="tag">{{ toBottom().has(c.instanceId) ? 'Al fondo' : '' }}</span>
                    </button>
                    <eras-card-peek [card]="c" [mine]="true" />
                  </div>
                }
                @if (aside().mine; as c) {
                  <div class="slot starter">
                    <div class="starter-frame">
                      <eras-game-card [imageUrl]="c.imageUrl" [foil]="c.finish ?? null" [name]="c.cardName ?? null" />
                      <span class="starter-tag">Iniciador</span>
                    </div>
                    <eras-card-peek [card]="c" [mine]="true" />
                  </div>
                }
              </div>
            }
            @if (!mulliganSent()) {
              <footer class="foot">
                <span class="count">{{ toBottom().size }} de {{ topFive().length }}</span>
                <button erasButton type="button" (click)="confirmMulligan()">
                  {{ toBottom().size ? 'Enviar ' + toBottom().size + ' al fondo' : 'Quedarme con todas' }}
                </button>
              </footer>
            }
          </div>
        </section>
      }
      @case ('FINISHED') {
        <section class="box">
          <eras-card-back-frame notches="top" />
          <eras-stack [gap]="3">
            <strong>La sala se cerró</strong>
            <div><button erasButton type="button" (click)="leave.emit()">Volver al simulador</button></div>
          </eras-stack>
        </section>
      }
    }
  `,
  styles: `
    :host { display: block; }
    /* Each panel in the card back's frame, with the notch and its gem on top */
    .box {
      position: relative;
      isolation: isolate;
      padding: calc(var(--space-5) + var(--space-2)) var(--space-5) var(--space-5);
      filter: drop-shadow(0 12px 32px rgb(0 0 0 / 45%));
    }
    /* Wider for the mulligan's five cards in one row (the board reads it) */
    :host:has(.mulligan) { --status-width: 48rem; }
    :host:empty { display: none; }
    code { padding: var(--space-1) var(--space-2); border-radius: var(--radius-sm); background: var(--color-surface-muted); overflow-wrap: anywhere; }
    /* The cards to pick, centered, with the eye at their corner, as in the other choices */
    .cards { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--space-3) var(--space-2); }
    .slot { position: relative; display: flex; }
    .pick { --game-card-width: 7rem; }
    /* Sent to the bottom: faded under the danger frame */
    .pick.chosen eras-game-card { opacity: 0.6; }
    .tag { min-block-size: 1.2em; color: var(--color-danger); font-size: var(--font-size-xs); font-weight: var(--font-weight-bold); }
    /* The mulligan reads as the sheets: title and subtitle, the cards, the count and the button at the foot */
    .panel { display: grid; gap: var(--space-4); }
    .title { font-size: var(--font-size-lg); line-height: 2rem; }
    .subtitle { color: var(--color-text-muted); font-size: var(--font-size-sm); }
    /* The mulligan is always five cards: one row, the cards narrowing on a small screen */
    .mulligan .cards { flex-wrap: nowrap; }
    .mulligan .pick { --game-card-width: min(7rem, calc((100vw - 8rem) / 5)); }
    /* Six cards in the hand row: the five to choose and the starter */
    .mulligan:has(.starter) .pick, .starter { --game-card-width: min(6.4rem, calc((100vw - 14rem) / 6)); }
    /* Your starter, already in the hand: framed, with its tag under it where the others say "Al fondo" */
    .starter-frame {
      display: grid; justify-items: center; gap: var(--space-1);
      padding: var(--space-1); border: 2px solid var(--color-primary); border-radius: var(--radius-md);
    }
    .starter-tag { color: var(--color-primary); font-size: var(--font-size-xs); font-weight: var(--font-weight-bold); }
    /* The header: title and subtitle on the left, the rival's starter small on the right, the hand below it with room */
    .head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-4); }
    .panel:has(.rival-starter) { gap: var(--space-5); }
    .rival-starter { display: grid; justify-items: center; gap: var(--space-1); margin: 0; --game-card-width: 3.4rem; }
    .rival-starter figcaption { color: var(--color-text-muted); font-size: var(--font-size-xs); white-space: nowrap; }
    .foot { display: flex; align-items: center; justify-content: flex-end; gap: var(--space-3); }
    .count { color: var(--color-text-muted); font-size: var(--font-size-sm); }
    /* Phones in landscape: a smaller panel, clear of the game menu's button at the table's top left */
    @media (orientation: landscape) and (max-height: 30rem) {
      :host:has(.mulligan) { --status-width: min(34rem, 62vw); }
      .box { padding: calc(var(--space-3) + var(--space-2)) var(--space-3) var(--space-3); }
      .panel { gap: var(--space-2); }
      .title { font-size: 1rem; line-height: 1.5rem; }
      .subtitle { font-size: var(--font-size-xs); }
      .mulligan .pick { --game-card-width: min(4.6rem, calc((62vw - 5rem) / 5)); padding: 2px; }
      .tag { min-block-size: 0; }
      .mulligan:has(.starter) .pick, .starter { --game-card-width: min(4rem, calc((62vw - 8.5rem) / 6)); }
      .rival-starter { --game-card-width: 2.2rem; }
      /* The choice of the starter: a few cards, with room to read them */
      .mulligan.starter-choice .cards { flex-wrap: wrap; }
      .mulligan.starter-choice .pick, .starter-choice .starter { --game-card-width: 6.5rem; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusPanelsComponent {
  readonly leave = output<void>();
  protected readonly game = inject(GameStore);

  protected readonly copied = signal(false);
  protected readonly toBottom = signal(new Set<string>());
  protected readonly mulliganSent = signal(false);

  protected readonly link = computed(() => `${siteOrigin()}/simulator/${this.game.roomId() ?? ''}`);
  protected readonly players = computed(() => Object.values(this.game.state()?.players ?? {}));
  /** The Iniciadores of my deck, one per card: from my deck list (the deck itself comes as backs). */
  protected readonly starters = computed(() => {
    const seen = new Set<string>();
    return (this.game.myState()?.originalDeck ?? []).filter((c) => c.starter && !seen.has(c.cardId) && !!seen.add(c.cardId));
  });
  protected readonly aside = computed(() => mulliganStarters(this.game.myState(), this.game.opponentState()));
  protected readonly topFive = computed(() => (this.game.myState()?.deck ?? []).slice(0, 5));

  constructor() {
    // A new game (rematch) goes through the same phases again
    effect(() => {
      this.game.status();
      // A test room switches sides: the mulligan panel is that side's
      const side = this.game.myState()?.userId;
      untracked(() => {
        this.mulliganSent.set(!!side && (this.game.state()?.mulliganReady ?? []).includes(side));
        this.toBottom.set(new Set());
      });
    });
  }

  protected async copy(): Promise<void> {
    await navigator.clipboard?.writeText(this.link()).catch(() => undefined);
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 2000);
  }

  protected toggle(id: string): void {
    this.toBottom.update((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected confirmMulligan(): void {
    this.mulliganSent.set(true);
    this.game.confirmMulligan([...this.toBottom()]);
  }

}
