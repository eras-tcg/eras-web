import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AuthService } from '@core/auth/auth.service';
import { CatalogCard } from '@data/cards/card.model';
import { cardImageUrl } from '@data/cards/card-rules';
import { addCard, canAdd, clampDeckName, copiesOfName, copyDeckName, entriesFromIds, groupByType, idsFromEntries, removeCard, resolveCover, totalCards } from '@data/decks/deck-rules';
import { Deck, DeckEntry } from '@data/decks/deck.model';
import { DecksStore } from '@data/decks/decks.store';
import { draftKey, dropDraft, readDraft, writeDraft } from './deck-draft-storage';

interface Snapshot {
  name: string;
  entries: DeckEntry[];
  cover: string | null;
  isPrivate: boolean;
}

const EMPTY: Snapshot = { name: 'Nuevo mazo', entries: [], cover: null, isPrivate: false };

/**
 * The deck being edited in the builder. Provided per builder page, so each visit starts clean; what is not saved yet is
 * kept on the device (deck-draft-storage.ts) from `keep` on, so closing ERAS does not lose it.
 */
@Injectable()
export class DeckDraft {
  private readonly decks = inject(DecksStore);
  private readonly auth = inject(AuthService);

  private readonly state = signal<Snapshot>(EMPTY);
  /** Last saved/loaded state; null for a deck never saved. */
  private readonly saved = signal<Snapshot | null>(null);

  readonly id = signal<string | null>(null);
  /** The deck being edited is the system's (an administrator edits it; it stays public, author ERAS). */
  readonly system = signal(false);
  readonly saving = signal(false);
  /** Cards of the loaded deck that are no longer in the catalog. */
  readonly missing = signal(0);

  readonly name = computed(() => this.state().name);
  readonly entries = computed(() => this.state().entries);
  readonly cover = computed(() => this.state().cover);
  readonly isPrivate = computed(() => this.state().isPrivate);
  readonly total = computed(() => totalCards(this.entries()));
  readonly groups = computed(() => groupByType(this.entries()));
  readonly dirty = computed(() => {
    const base = this.saved() ?? EMPTY;
    const s = this.state();
    return (
      s.name !== base.name ||
      s.cover !== base.cover ||
      s.isPrivate !== base.isPrivate ||
      idsFromEntries(s.entries).sort().join() !== idsFromEntries(base.entries).sort().join()
    );
  });
  readonly canDiscard = computed(() => this.saved() !== null && this.dirty());

  /** Where the unsaved changes are kept (null: not yet, the deck is still loading). */
  private readonly keptUnder = signal<string | null>(null);
  /** The changes on screen were kept from an earlier visit. */
  readonly recovered = signal(false);

  constructor() {
    effect(() => {
      const key = this.keptUnder();
      const dirty = this.dirty() && this.total() > 0;
      const s = this.state();
      if (!key) return;
      if (dirty) writeDraft(key, { name: s.name, cards: idsFromEntries(s.entries), cover: s.cover, isPrivate: s.isPrivate, savedAt: Date.now() });
      else {
        dropDraft(key);
        untracked(() => this.recovered.set(false));
      }
    });
  }

  /**
   * The deck is loaded: from now on its unsaved changes are kept, and those an earlier visit left are put back
   * (`source`: the deck opened, null for a new one).
   */
  keep(cards: readonly CatalogCard[], source: string | null, copy: boolean): void {
    const key = draftKey(this.auth.user()?.id ?? null, source, copy);
    const kept = this.dirty() && this.saved() ? null : readDraft(key);
    if (kept) {
      const { entries } = entriesFromIds(kept.cards, cards);
      if (entries.length) {
        this.state.set({ name: clampDeckName(kept.name), entries, cover: resolveCover(entries, kept.cover), isPrivate: kept.isPrivate });
        this.recovered.set(this.dirty());
      }
    }
    this.keptUnder.set(key);
  }

  /** Nothing is kept of the unsaved changes (the player discards them). */
  forget(): void {
    const key = this.keptUnder();
    this.keptUnder.set(null);
    this.recovered.set(false);
    if (key) dropDraft(key);
  }

  /** The recovered changes go: the deck as it was saved, or an empty one. */
  dropRecovered(): void {
    this.state.set(this.saved() ?? EMPTY);
    this.recovered.set(false);
  }

  /** Loads a saved deck; `copy` starts a new unsaved deck from it. */
  load(deck: Deck, cards: readonly CatalogCard[], copy: boolean): void {
    const { entries, missing } = entriesFromIds(deck.cards ?? [], cards);
    const snapshot: Snapshot = {
      name: clampDeckName(deck.deckName || 'Mazo'),
      entries,
      cover: resolveCover(entries, deck.deckImage ?? null),
      isPrivate: deck.privateDeck ?? false,
    };
    this.missing.set(missing.length);
    this.system.set(!copy && !!deck.systemDeck);
    if (copy) {
      this.id.set(null);
      this.saved.set(null);
      this.state.set({ ...snapshot, name: copyDeckName(deck.deckName || 'Mazo') });
    } else {
      this.id.set(deck.id);
      this.saved.set(snapshot);
      this.state.set(snapshot);
    }
  }

  /** A new, empty deck (the builder without a deck loaded). */
  reset(): void {
    this.id.set(null);
    this.system.set(false);
    this.saved.set(null);
    this.state.set(EMPTY);
    this.missing.set(0);
  }

  rename(name: string): void {
    this.state.update((s) => ({ ...s, name: clampDeckName(name) }));
  }

  togglePrivate(): void {
    this.state.update((s) => ({ ...s, isPrivate: !s.isPrivate }));
  }

  canAdd(card: CatalogCard): boolean {
    return canAdd(this.entries(), card);
  }

  copiesOf(card: CatalogCard): number {
    return copiesOfName(this.entries(), card.name);
  }

  countOf(cardId: string): number {
    return this.entries().find((e) => e.card.id === cardId)?.count ?? 0;
  }

  add(card: CatalogCard): void {
    this.setEntries(addCard(this.entries(), card));
  }

  remove(cardId: string): void {
    this.setEntries(removeCard(this.entries(), cardId));
  }

  /** Replaces the whole list (import). */
  replace(entries: DeckEntry[], name: string | null): void {
    this.state.update((s) => ({ ...s, name: name === null ? s.name : clampDeckName(name) }));
    this.setEntries(entries);
  }

  setCover(card: CatalogCard): void {
    this.state.update((s) => ({ ...s, cover: cardImageUrl(card) }));
  }

  isCover(card: CatalogCard): boolean {
    return this.cover() !== null && this.cover() === cardImageUrl(card);
  }

  discard(): void {
    const base = this.saved();
    if (base) this.state.set(base);
  }

  /** Saves (create or update). Needs manage_decks; throws a readable message on failure. */
  async save(box: string | null = null): Promise<void> {
    const user = this.auth.user();
    if (!user) throw new Error('Inicia sesión para guardar el mazo');
    const s = this.state();
    this.saving.set(true);
    try {
      const saved = await this.decks.save(this.id(), {
        deckName: s.name.trim() || 'Mazo',
        cards: idsFromEntries(s.entries),
        deckImage: s.cover,
        userId: user.id,
        username: user.username,
        privateDeck: s.isPrivate,
      }, box);
      // (A new deck, or a copy, is that deck from now on: its next changes are kept under its own id)
      this.forget();
      this.id.set(saved.id ?? this.id());
      this.saved.set(s);
      this.keptUnder.set(draftKey(user.id, this.id()));
    } finally {
      this.saving.set(false);
    }
  }

  private setEntries(entries: DeckEntry[]): void {
    this.state.update((s) => ({ ...s, entries, cover: resolveCover(entries, s.cover) }));
  }
}
