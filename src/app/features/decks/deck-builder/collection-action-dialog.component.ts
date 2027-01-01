import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CatalogCard } from '@data/cards/card.model';
import { CRAFT_COST, FINISHES, FINISH_LABELS, breakPlan, craftedSummary, fragmentsFrom } from '@data/collection/collection-rules';
import { Finish } from '@data/collection/collection.model';
import { CollectionStore } from '@data/collection/collection.store';
import { AlertComponent } from '@ui/feedback/alert/alert.component';
import { StepperComponent } from '@ui/forms/stepper/stepper.component';
import { ToggleGroupComponent, ToggleOption } from '@ui/forms/toggle-group/toggle-group.component';
import { ButtonComponent } from '@ui/primitives/button/button.component';
import { ModalComponent } from '@ui/surfaces/modal/modal.component';

/** craft: n copies · break: n copies, the plainest first · finish: crafting until a finish, spending at most a limit. */
export type CollectionAction = 'craft' | 'break' | 'finish';

export interface CollectionActionData {
  card: CatalogCard;
  action: CollectionAction;
}

const TITLES: Record<CollectionAction, string> = { craft: 'Fabricar', break: 'Romper', finish: 'Fabricar acabado' };
const TARGETS: ToggleOption[] = [
  { value: 'foil', label: FINISH_LABELS.foil },
  { value: 'prism', label: FINISH_LABELS.prism },
];

/** Crafting or breaking copies of a card from the deck builder's collection panel; it shows what came out. */
@Component({
  selector: 'eras-collection-action-dialog',
  imports: [ModalComponent, ButtonComponent, StepperComponent, ToggleGroupComponent, AlertComponent],
  template: `
    <eras-modal
      [class.wide]="data.action === 'finish'"
      [title]="data.action === 'finish' ? title : title + ' · ' + (data.card.name ?? '')"
      [subtitle]="data.action === 'finish' ? (data.card.name ?? null) : null"
      (closed)="ref.close()">
      @if (result(); as text) {
        <p class="result" role="status">{{ text }}</p>
      } @else {
        @if (data.action === 'finish') {
          <!-- What to get and how much to spend on it, side by side: all in sight on a phone, with nothing to type -->
          <div class="finish">
            <div class="column">
              <eras-toggle-group label="Acabado" [options]="targets" [selected]="[target()]" (toggled)="target.set($any($event))" />
              <p class="hint">{{ stopsAt() }}</p>
            </div>
            <div class="column" role="group" aria-labelledby="spend-label">
              <span id="spend-label" class="label">Gastar como máximo</span>
              <div class="spend">
                <button erasButton variant="secondary" type="button" class="step" [attr.aria-label]="cost + ' fragmentos menos'" [disabled]="amount() <= cost" (click)="step(-1)">−</button>
                <input type="number" inputmode="numeric" aria-label="Máximo de fragmentos a gastar" [min]="cost" [step]="cost" [max]="fragments()" [value]="amount()" (input)="setAmount($event)" />
                <button erasButton variant="secondary" type="button" class="step" [attr.aria-label]="cost + ' fragmentos más'" [disabled]="amount() >= spendable()" (click)="step(1)">+</button>
              </div>
              <input type="range" aria-label="Fragmentos a gastar" [min]="cost" [step]="cost" [max]="spendable()" [value]="amount()" (input)="setAmount($event)" />
              <p class="hint ends"><strong>{{ summary() }}</strong><span>Tienes {{ fragments() }} {{ rarity }}</span></p>
            </div>
          </div>
        } @else {
          <div class="form">
            <!-- Never many: until a finish comes out, "Fabricar acabado" has its own limit to spend -->
            <eras-stepper label="Copias" [max]="max()" [(value)]="amount" />
            <p class="hint">{{ summary() }}</p>
          </div>
        }
      }
      @if (collection.error(); as message) {
        <eras-alert tone="danger">{{ message }}</eras-alert>
      }
      <ng-container modal-footer>
        @if (result()) {
          <button erasButton type="button" (click)="ref.close()">Cerrar</button>
        } @else {
          <button erasButton variant="ghost" type="button" (click)="ref.close()">Cancelar</button>
          <button erasButton type="button" [loading]="collection.busy()" [disabled]="!valid()" (click)="run()">{{ title }}</button>
        }
      </ng-container>
    </eras-modal>
  `,
  styles: `
    .wide { --modal-width: 42rem; }
    .finish { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: var(--space-3) var(--space-6); }
    .column { display: flex; flex-direction: column; gap: var(--space-2); min-inline-size: 0; }
    .label { font-size: var(--font-size-sm); font-weight: var(--font-weight-medium); }
    .spend { display: flex; gap: var(--space-2); }
    .step { flex: none; inline-size: 4rem; min-block-size: 3rem; font-size: var(--font-size-xl); font-weight: var(--font-weight-bold); }
    .spend input {
      flex: 1;
      min-inline-size: 0;
      border: var(--border-width) solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
      font-size: var(--font-size-xl);
      font-weight: var(--font-weight-bold);
      font-variant-numeric: tabular-nums;
      text-align: center;
    }
    .spend input:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 1px; }
    input[type='range'] { inline-size: 100%; block-size: 1.75rem; margin: 0; accent-color: var(--color-sim-gold); cursor: pointer; }
    .ends { display: flex; justify-content: space-between; gap: var(--space-3); font-size: var(--font-size-sm); }
    .ends strong { color: var(--color-text); }
    /* Held upright: one above the other, there is height for it */
    @media (max-width: 40rem) and (orientation: portrait) {
      .finish { grid-template-columns: minmax(0, 1fr); }
    }
    /* The lowest phones: tighter, so nothing scrolls */
    @media (orientation: landscape) and (max-height: 21rem) {
      .column { gap: var(--space-1); }
      input[type='range'] { block-size: 1.5rem; }
    }
    .form { display: flex; flex-direction: column; gap: var(--space-3); }
    /* Typed only: without the browser's own up and down arrows */
    input[type='number'] { appearance: textfield; }
    input[type='number']::-webkit-inner-spin-button,
    input[type='number']::-webkit-outer-spin-button { margin: 0; appearance: none; }
    .hint, .result { margin: 0; color: var(--color-text-muted); }
    .result { color: var(--color-text); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CollectionActionDialogComponent {
  protected readonly data = inject<CollectionActionData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef);
  protected readonly collection = inject(CollectionStore);

  protected readonly title = TITLES[this.data.action];
  protected readonly targets = TARGETS;
  protected readonly cost = CRAFT_COST;
  protected readonly rarity = this.data.card.meta?.rarity || 'C';
  private readonly copies = computed(() => this.collection.collection()?.cards[this.data.card.id] ?? {});
  private readonly owned = computed(() => FINISHES.reduce((sum, f) => sum + (this.copies()[f] ?? 0), 0));
  protected readonly fragments = computed(() => this.collection.fragments()[this.rarity] ?? 0);
  /** The most copies this can take (craft: what the fragments pay; break: the copies owned). */
  protected readonly max = computed(() => (this.data.action === 'break' ? this.owned() : Math.floor(this.fragments() / CRAFT_COST)));
  protected readonly amount = signal(this.data.action === 'finish' ? this.collection.fragments()[this.rarity] ?? 0 : 1);
  protected readonly target = signal<Finish>('foil');
  protected readonly result = signal<string | null>(null);

  protected readonly valid = computed(() =>
    this.data.action === 'finish' ? this.amount() >= CRAFT_COST && this.amount() <= this.fragments() : this.amount() >= 1 && this.amount() <= this.max(),
  );

  protected readonly summary = computed(() => {
    const n = this.amount();
    const have = `Tienes ${this.fragments()} fragmentos ${this.rarity}.`;
    if (this.data.action === 'craft') return `Gastas ${n * CRAFT_COST} fragmentos ${this.rarity}. ${have}`;
    if (this.data.action === 'finish') {
const tries = Math.floor(n / CRAFT_COST);
      return tries === 1 ? '1 intento' : `Hasta ${tries} intentos`;
    }
    const plan = breakPlan(this.copies(), n);
    const parts = FINISHES.filter((f) => plan[f]).map((f) => `${plan[f]} ${FINISH_LABELS[f].toLowerCase()}`);
    return `Se rompen ${parts.join(', ') || 'ninguna'} (las más simples primero): +${fragmentsFrom(plan)} fragmentos ${this.rarity}.`;
  });

  /** When crafting until a finish stops: a finer one than asked for counts too. */
  protected readonly stopsAt = computed(() =>
    this.target() === 'foil' ? 'Fabrica copias hasta que salga una foil o prismática.' : 'Fabrica copias hasta que salga una prismática.',
  );
  /** The most that can be spent: whole copies only. */
  protected readonly spendable = computed(() => Math.floor(this.fragments() / CRAFT_COST) * CRAFT_COST);

  /** One copy's fragments more or less, from a whole number of copies (a typed limit may be anything). */
  protected step(by: 1 | -1): void {
    const copies = this.amount() / CRAFT_COST;
    const next = (by > 0 ? Math.floor(copies) : Math.ceil(copies)) + by;
    this.amount.set(Math.min(this.spendable(), Math.max(CRAFT_COST, next * CRAFT_COST)));
  }

  protected setAmount(event: Event): void {
    const value = Math.floor(Number((event.target as HTMLInputElement).value));
    this.amount.set(Number.isFinite(value) ? Math.max(0, value) : 0);
  }

  protected async run(): Promise<void> {
    const id = this.data.card.id;
    if (this.data.action === 'break') {
      if (await this.collection.breakMany(id, this.amount())) this.ref.close();
      return;
    }
    const finishes =
      this.data.action === 'craft' ? await this.collection.craft(id, this.amount()) : await this.collection.craftUntil(id, this.target(), this.amount());
    if (finishes.length) this.result.set(`Fabricaste: ${craftedSummary(finishes)}.`);
  }
}
