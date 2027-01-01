import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CardSlot } from '@data/simulator/simulator.model';
import { GameCardComponent } from '@ui/domain/game-card/game-card.component';
import { IconComponent } from '@ui/primitives/icon/icon.component';
import { ButtonComponent } from '@ui/primitives/button/button.component';
import { WheelScrollXDirective } from '@ui/primitives/wheel-scroll/wheel-scroll.directive';
import { SheetComponent } from '@ui/surfaces/sheet/sheet.component';
import { CardPeekComponent } from '../card-peek.component';

export interface AttackTargetData {
  attacker: CardSlot;
  opponentName: string;
  /** Enemy creatures that can be attacked: exhausted ones, or active ones it can face (Enfrentar). */
  creatures: readonly CardSlot[];
  /** Under the title; none: that it exhausts when declaring the attack. */
  subtitle?: string;
  /** A button that closes without attacking (as cancelling does), e.g. "No atacar". */
  skipLabel?: string;
}

/** The rival, or one of their creatures it can attack. Closes with the creature id, null for the rival, undefined if cancelled. */
@Component({
  selector: 'eras-attack-target-dialog',
  imports: [SheetComponent, GameCardComponent, IconComponent, CardPeekComponent, ButtonComponent, WheelScrollXDirective],
  template: `
    <eras-sheet
      size="lg"
      [title]="'Atacar con ' + (data.attacker.cardName ?? 'tu criatura')"
      [subtitle]="data.subtitle ?? 'Se agota al declarar el ataque. Elige el objetivo.'"
      (closed)="ref.close()"
    >
      <!-- One row, scrolled sideways -->
      <div class="targets" erasWheelScrollX role="group" aria-label="Objetivos del ataque">
        <button type="button" class="target rival" (click)="ref.close(null)">
          <eras-icon name="user" />
          <span>{{ data.opponentName }}</span>
          <small>Daño directo a sus vidas</small>
        </button>
        @for (c of data.creatures; track c.instanceId) {
          <!-- As it is on the board: exhausted, or active (Enfrentar) -->
          <div class="slot">
            <button
              type="button"
              class="target"
              [class.exhausted]="c.tapped"
              [attr.aria-label]="'Atacar a ' + (c.cardName ?? 'la criatura')"
              (click)="ref.close(c.instanceId)"
            >
              <eras-game-card
                [imageUrl]="c.imageUrl"
                [foil]="c.finish ?? null"
                [name]="c.cardName ?? null"
                [tapped]="!!c.tapped"
              />
              <small>{{ c.tapped ? 'Agotada' : 'Activa' }}</small>
            </button>
            <!-- Held pressed: the creature in detail -->
            <eras-card-peek [card]="c" />
          </div>
        }
      </div>
      @if (data.skipLabel) {
        <ng-container sheet-footer>
          <button erasButton variant="ghost" type="button" (click)="ref.close()">
            {{ data.skipLabel }}
          </button>
        </ng-container>
      }
    </eras-sheet>
  `,
  styles: `
    .targets {
      display: flex;
      justify-content: safe center;
      gap: var(--space-3);
      overflow-x: auto;
      overflow-y: hidden;
      overscroll-behavior: contain;
      padding-block-end: var(--space-1);
    }
    .target {
      --game-card-width: 6.5rem;
      display: flex;
      flex: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: var(--space-1);
      min-inline-size: 8rem;
      padding: var(--space-2);
      border: 2px solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      color: inherit;
      font-size: var(--font-size-sm);
      cursor: pointer;
    }
    /* An exhausted card lies sideways: its frame as wide as it is */
    .target.exhausted {
      min-inline-size: calc(var(--game-card-width) * 88 / 63 + 2 * var(--space-2) + 4px);
    }
    .target:hover {
      border-color: var(--color-danger);
    }
    .target:focus-visible {
      outline: 2px solid var(--color-focus);
      outline-offset: 2px;
    }
    .rival eras-icon {
      inline-size: 2.5rem;
      block-size: 2.5rem;
    }
    .slot {
      position: relative;
      display: flex;
      flex: none;
    }
    small {
      color: var(--color-text-muted);
    }
    /* Phones in landscape: the card and its state fit in the height the sheet has */
    @media (orientation: landscape) and (max-height: 30rem) {
      .target {
        --game-card-width: 5rem;
        min-inline-size: 6.5rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttackTargetDialogComponent {
  protected readonly data = inject<AttackTargetData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<string | null>>(DialogRef);
}
