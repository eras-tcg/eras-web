import { DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { sortCards } from '@data/cards/card-filters';
import { CatalogCard } from '@data/cards/card.model';
import { cardImageUrl, fullEditionId } from '@data/cards/card-rules';
import { CardsStore } from '@data/cards/cards.store';
import { BreakList, listed, listedCopies, listedFragments, withCopies, withExtras } from '@data/collection/break-list';
import { FINISHES, FINISH_LABELS, shineOf } from '@data/collection/collection-rules';
import { Finish } from '@data/collection/collection.model';
import { CollectionStore } from '@data/collection/collection.store';
import { RARITIES } from '@data/editions/edition.model';
import { CardThumbComponent } from '@ui/domain/card-thumb/card-thumb.component';
import { AlertComponent } from '@ui/feedback/alert/alert.component';
import { EmptyStateComponent } from '@ui/feedback/empty-state/empty-state.component';
import { ButtonComponent } from '@ui/primitives/button/button.component';
import { ModalComponent } from '@ui/surfaces/modal/modal.component';
import { ModalService } from '@ui/surfaces/modal/modal.service';
import { InViewDirective } from '@ui/utilities/in-view.directive';

const PAGE_SIZE = 60;

/** Copies of a card in one finish. */
interface Copies {
  card: CatalogCard;
  finish: Finish;
  key: string;
  owned: number;
  chosen: number;
}

/**
 * The card dismantler: like building a deck, but the player's own cards go to a list to be broken, for fragments.
 * Nothing is broken until the whole list is confirmed.
 */
@Component({
  selector: 'eras-dismantler-dialog',
  imports: [ModalComponent, ButtonComponent, CardThumbComponent, AlertComponent, EmptyStateComponent, InViewDirective],
  templateUrl: './dismantler-dialog.component.html',
  styleUrl: './dismantler-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DismantlerDialogComponent {
  protected readonly ref = inject(DialogRef);
  protected readonly collection = inject(CollectionStore);
  private readonly cards = inject(CardsStore);
  private readonly modal = inject(ModalService);

  protected readonly query = signal('');
  protected readonly breaking = signal(false);
  protected readonly renderCount = signal(PAGE_SIZE);
  private readonly list = signal<BreakList>({});

  protected readonly imageUrl = cardImageUrl;
  protected readonly shineOf = shineOf;

  /** Every card the player owns, one entry per finish, in the catalog's order. */
  private readonly all = computed<Copies[]>(() => {
    const owned = this.collection.collection()?.cards ?? {};
    const list = this.list();
    return sortCards(
      this.cards.cards().filter((c) => owned[c.id]),
      'number',
      'asc',
    ).flatMap((card) =>
      FINISHES.filter((f) => owned[card.id][f]).map((finish) => ({
        card,
        finish,
        key: `${card.id}|${finish}`,
        owned: owned[card.id][finish] ?? 0,
        chosen: listed(list, card.id, finish),
      })),
    );
  });
  protected readonly chosen = computed(() => this.all().filter((c) => c.chosen > 0));
  protected readonly found = computed(() => {
    const q = this.query().trim().toLowerCase();
    return q ? this.all().filter(({ card }) => (card.name ?? '').toLowerCase().includes(q) || fullEditionId(card).toLowerCase().includes(q)) : this.all();
  });
  protected readonly visible = computed(() => this.found().slice(0, this.renderCount()));
  protected readonly total = computed(() => listedCopies(this.list()));
  /** What breaking the list gives: "+40 C · +10 UC". */
  protected readonly gain = computed(() => {
    const rarities = new Map(this.all().map((c) => [c.card.id, this.rarityOf(c.card)]));
    const gained = listedFragments(this.list(), (id) => rarities.get(id) ?? 'C');
    return RARITIES.filter((r) => gained[r])
      .map((r) => `+${gained[r]} ${r}`)
      .join(' · ');
  });
  private readonly withAllExtras = computed(() =>
    withExtras(this.list(), this.collection.collection(), [...new Set(this.all().map((c) => c.card.id))]),
  );
  /** Extra copies (more than 4 of a card) not in the list yet. */
  protected readonly extrasLeft = computed(() => listedCopies(this.withAllExtras()) - this.total());

  protected rarityOf(card: CatalogCard): string {
    return card.meta?.rarity || 'C';
  }

  protected nameOf(c: Copies): string {
    return `${c.card.name ?? 'Carta'} (${FINISH_LABELS[c.finish].toLowerCase()})`;
  }

  protected move(c: Copies, by: 1 | -1): void {
    if (!this.breaking()) this.list.set(withCopies(this.list(), this.collection.collection(), c.card.id, c.finish, c.chosen + by));
  }

  protected addExtras(): void {
    this.list.set(this.withAllExtras());
  }

  protected clear(): void {
    this.list.set({});
  }

  protected search(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.renderCount.set(PAGE_SIZE);
  }

  protected showMore(): void {
    if (this.renderCount() < this.found().length) this.renderCount.update((n) => n + PAGE_SIZE);
  }

  /** Breaks the list after asking, a card's finish at a time: if the server refuses one, the rest stays in the list. */
  protected async breakAll(): Promise<void> {
    const n = this.total();
    const ok = await this.modal.confirm({
      title: 'Romper cartas',
      message: `Se ${n === 1 ? 'rompe 1 carta' : `rompen ${n} cartas`} y recibes ${this.gain()} en fragmentos. No se puede deshacer.`,
      confirmLabel: 'Romper',
      danger: true,
    });
    if (!ok) return;
    this.breaking.set(true);
    for (const c of this.chosen()) {
      if (!(await this.collection.breakCopies(c.card.id, c.finish, c.chosen))) break;
      this.list.set(withCopies(this.list(), this.collection.collection(), c.card.id, c.finish, 0));
    }
    this.breaking.set(false);
  }
}
