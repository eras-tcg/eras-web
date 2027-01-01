import { Location, NgTemplateOutlet } from '@angular/common';
import { ScreenLink } from '@core/navigation/screens';
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { AuthService } from '@core/auth/auth.service';
import { EditModeService } from '@core/auth/edit-mode.service';
import { persistedFlag } from '@core/storage/persisted-flag';
import { apiErrorMessage } from '@core/http/api-error';
import {
  CardFilters,
  CardSortKey,
  EMPTY_FILTERS,
  filterCards,
  hasActiveFilters,
  sortCards,
} from '@data/cards/card-filters';
import { CatalogCard } from '@data/cards/card.model';
import {
  altArtsOf,
  cardImageUrl,
  cardShineUrl,
  collapseByName,
  fullEditionId,
  withAltArt,
} from '@data/cards/card-rules';
import { CardsStore } from '@data/cards/cards.store';
import {
  DeckCopy,
  bestFinish,
  deckCopies,
  missingCards,
  missingCopies,
  ownedFinishes,
  shineOf,
} from '@data/collection/collection-rules';
import { Finish } from '@data/collection/collection.model';
import { CollectionStore } from '@data/collection/collection.store';
import {
  DECK_NAME_MAX,
  MAX_CARDS,
  exportDeckText,
  idsFromEntries,
  parseDeckText,
} from '@data/decks/deck-rules';
import { Deck, DeckEntry } from '@data/decks/deck.model';
import { DeckBoxesStore } from '@data/decks/deckboxes.store';
import { DecksStore } from '@data/decks/decks.store';
import { isTestEdition } from '@data/editions/edition-rules';
import { EditionsStore } from '@data/editions/editions.store';
import { CardDetailComponent } from '@ui/domain/card-detail/card-detail.component';
import { CardThumbComponent } from '@ui/domain/card-thumb/card-thumb.component';
import { AlertComponent } from '@ui/feedback/alert/alert.component';
import { EmptyStateComponent } from '@ui/feedback/empty-state/empty-state.component';
import { FormFieldComponent } from '@ui/forms/form-field/form-field.component';
import { StackComponent } from '@ui/layout/stack/stack.component';
import { PageComponent } from '@ui/layout/page/page.component';
import { WorkbenchComponent } from '@ui/layout/workbench/workbench.component';
import { ButtonComponent } from '@ui/primitives/button/button.component';
import { IconComponent } from '@ui/primitives/icon/icon.component';
import { SpinnerComponent } from '@ui/primitives/spinner/spinner.component';
import { ToggleGroupComponent, ToggleOption } from '@ui/forms/toggle-group/toggle-group.component';
import { IconButtonComponent } from '@ui/primitives/icon-button/icon-button.component';
import { CraftMissingData, CraftMissingDialogComponent } from './craft-missing-dialog.component';
import { chooseDeckBox } from '../deckbox-picker-dialog.component';
import {
  DeckOption,
  DeckOptionsData,
  DeckOptionsDialogComponent,
} from './deck-options-dialog.component';
import {
  LeaveChoice,
  LeaveDeckData,
  LeaveDeckDialogComponent,
} from './leave-deck-dialog.component';
import { firstValueFrom } from 'rxjs';
import { DropzoneComponent } from '@ui/surfaces/dropzone/dropzone.component';
import { ModalService } from '@ui/surfaces/modal/modal.service';
import { openCardDetailDialog } from '@features/cards/card-detail-dialog/card-detail-dialog.component';
import { InViewDirective } from '@ui/utilities/in-view.directive';
import { cardDetailView } from '../../cards/card-detail-view';
import { CardView, DEFAULT_VIEW, SORT_OPTIONS } from '../../cards/card-view';
import {
  ProxyPrintDialogComponent,
  ProxyPrintDialogData,
} from '../proxy-print-dialog/proxy-print-dialog.component';
import {
  BuilderFiltersData,
  BuilderFiltersDialogComponent,
} from './builder-filters-dialog.component';
import { CollectionPanelComponent } from './collection-panel.component';
import { FragmentsBarComponent } from './fragments-bar.component';
import { BuilderCardData, BuilderCardDialogComponent } from './builder-card-dialog.component';
import { BuilderSheetComponent, BuilderSheetData } from './builder-sheet.component';
import { DeckDraft } from './deck-draft';
import { DismantlerDialogComponent } from './dismantler-dialog.component';
import { DeckMetricsComponent } from './deck-metrics.component';

const PAGE_SIZE = 60;
/** A phone in landscape, as the styles ask for it. */
const PHONE_LANDSCAPE = '(orientation: landscape) and (max-height: 30rem)';
/** A phone, either way up: only the deck and the search (see eras-workbench). */
const PHONE = `${PHONE_LANDSCAPE}, (max-width: 47.99rem)`;
const DRAG_TYPE = 'application/x-eras-card';

/**
 * Deck builder: search the catalog (right), build the deck (middle), inspect a card (left).
 * Anyone can build and export; saving needs manage_decks. Any card can go in a deck, but a signed-in player plays
 * only decks whose every copy is in their collection: the cards they lack show in grey (in the search, and the deck's
 * copies beyond what they own), and the card on the left can be broken or crafted.
 */
/** What a tap may hit without closing the selected card's drawer: the drawer, a card (it shows that one), a
 * dialog. */
const DRAWER_KEEPERS = '[pane-start], eras-card-thumb, .entry, eras-modal, [role="dialog"], .cdk-overlay-container';

@Component({
  selector: 'eras-deck-builder-page',
  imports: [
    NgTemplateOutlet,
    PageComponent,
    WorkbenchComponent,
    StackComponent,
    CardThumbComponent,
    CardDetailComponent,
    DeckMetricsComponent,
    AlertComponent,
    EmptyStateComponent,
    FormFieldComponent,
    DropzoneComponent,
    ButtonComponent,
    IconComponent,
    SpinnerComponent,
    InViewDirective,
    CollectionPanelComponent,
    FragmentsBarComponent,
    ToggleGroupComponent,
    IconButtonComponent,
  ],
  providers: [DeckDraft],
  templateUrl: './deck-builder.page.html',
  styleUrl: './deck-builder.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:beforeunload)': 'warnBeforeLeaving($event)',
    '(document:keydown.escape)': 'closeDrawer()',
    '(document:pointerdown)': 'closeDrawerOutside($event)',
  },
})
export class DeckBuilderPage {
  /** `?id=` deck to edit, `?copy=true` to start a copy of it (bound by the router). */
  readonly id = input<string>();
  readonly copy = input<string>();
  /** `?box=`: a new deck started inside this deckbox goes into it when first saved. */
  readonly box = input<string>();

  /** The card's shine image (an alternative art takes its foil's cut from it). */
  protected readonly shineUrl = cardShineUrl;
  protected readonly draft = inject(DeckDraft);
  protected readonly cards = inject(CardsStore);
  protected readonly collection = inject(CollectionStore);
  private readonly editions = inject(EditionsStore);
  private readonly decks = inject(DecksStore);
  private readonly auth = inject(AuthService);
  private readonly editMode = inject(EditModeService);
  private readonly deckBoxes = inject(DeckBoxesStore);
  private readonly modal = inject(ModalService);

  protected readonly maxCards = MAX_CARDS;
  protected readonly nameMax = DECK_NAME_MAX;
  protected readonly imageUrl = cardImageUrl;

  protected badge(card: CatalogCard): string | null {
    return this.showUnprogrammed() && this.cards.unprogrammedOf(card) ? 'Sin programar' : null;
  }
  protected readonly canSave = computed(
    () => this.auth.user() !== null && this.auth.can('manage_decks'),
  );
  protected readonly signedIn = computed(() => this.auth.user() !== null);
  /**
   * A system deck being edited (an administrator in edit mode): it is nobody's collection, so every card counts as owned
   * and no rarity shows.
   */
  protected readonly systemEdit = computed(() => this.draft.system());
  /** Where "back" leads: the deck's view while a saved deck is open (with that view's own way back); else the parent. */
  private readonly arrival = inject(Location).getState() as { deckArrival?: Record<string, unknown> | null } | null;
  protected readonly back = computed<ScreenLink | undefined>(() => {
    const id = this.draft.id();
    if (!id) return undefined;
    const deckArrival = this.arrival?.deckArrival;
    return { route: `/deck/${id}`, label: 'Mazo', ...(deckArrival ? { state: deckArrival } : {}) };
  });

  // ── Collection ────────────────────────────────────────────────────────
  /** Copies the deck needs that the player does not own (signed in only). */
  protected readonly missing = computed(() =>
    this.signedIn() && !this.systemEdit() ? missingCopies(this.draft.entries(), this.collection.collection()) : 0,
  );
  /** A card in testing: outside the economy (always available, never crafted or broken). */
  protected testCard(card: CatalogCard): boolean {
    return isTestEdition(card.edition);
  }

  /** The rarity on a card's tab: its metadata's (C when it has none, as crafting counts it); none without metadata. */
  protected rarityOf(card: CatalogCard): string | null {
    if (this.systemEdit()) return null;
    return card.meta ? card.meta.rarity || 'C' : '';
  }

  protected owns(card: CatalogCard): boolean {
    // A card in testing is never owned: a tester uses it as if it were (it plays in the test room)
    return !this.signedIn() || this.systemEdit() || isTestEdition(card.edition) || this.collection.owned(card.id) > 0;
  }
  /** The finest finish the player owns of a card (null when none). */
  protected best(card: CatalogCard): Finish | null {
    return bestFinish(this.collection.collection()?.cards[card.id]);
  }
  /** Each of the deck's copies of a card: its finish and art (the alternative arts first; null for one they lack). */
  protected copies(entry: DeckEntry): DeckCopy[] {
    if (this.systemEdit()) return Array.from({ length: entry.count }, () => ({ finish: 'plain' as const, art: null }));
    return deckCopies(
      this.collection.collection()?.cards[entry.card.id],
      entry.count,
      altArtsOf(entry.card).map((a) => a.id),
    );
  }
  protected altImageUrl(card: CatalogCard, art: string | null): string | null {
    return cardImageUrl(withAltArt(card, art));
  }
  protected readonly altArt = withAltArt;
  protected readonly shineOf = shineOf;
  /** The deck's cards in its order (by type, as the groups go), all together in one grid. */
  protected readonly entries = computed(() => this.draft.groups().flatMap((g) => g.entries));

  // ── Messages ──────────────────────────────────────────────────────────
  protected readonly loadError = signal<string | null>(null);
  protected readonly saveError = signal<string | null>(null);
  protected readonly savedNotice = signal(false);
  protected readonly importWarnings = signal<string[]>([]);
  protected readonly copyNotice = signal(false);

  // ── Search ────────────────────────────────────────────────────────────
  protected readonly query = signal('');
  protected readonly filters = signal<CardFilters>(EMPTY_FILTERS);
  protected readonly view = signal<CardView>({ ...DEFAULT_VIEW, size: 110 });
  /** Marks, on the card itself, the cards the simulator does not run yet (in the deck and in the search). */
  protected readonly showUnprogrammed = persistedFlag('eras-deck-builder-mark-unprogrammed');
  protected readonly renderCount = signal(PAGE_SIZE);
  protected readonly ownershipOptions: ToggleOption[] = [
    { value: 'all', label: 'Todas' },
    { value: 'owned', label: 'Las que tengo', text: 'Tengo' },
    { value: 'missing', label: 'Las que no tengo', text: 'No tengo' },
  ];
  /** At hand, over the results: only the player's cards, or all. */
  protected readonly quickOwnership: ToggleOption[] = [
    { value: 'owned', label: 'Solo obtenidas', text: 'Obtenidas' },
    { value: 'all', label: 'Todas' },
  ];
  protected setOwnership(value: string): void {
    this.ownership.set(value === 'owned' || value === 'missing' ? value : '');
  }

  protected readonly sortOptions = SORT_OPTIONS;
  protected setSort(sort: CardSortKey): void {
    this.view.set({ ...this.view(), sort });
  }
  protected flipSort(): void {
    this.view.set({ ...this.view(), direction: this.view().direction === 'asc' ? 'desc' : 'asc' });
  }

  /** "Mostrar todas las…": printings, finishes (signed in) and the cards not programmed yet, each on or off. */
  protected readonly showOptions = computed<ToggleOption[]>(() => [
    { value: 'printings', label: 'Todas las impresiones', text: 'Impresiones' },
    ...(this.signedIn()
      ? [{ value: 'finishes', label: 'Todas las rarezas (acabados que tienes)', text: 'Rarezas' }]
      : []),
    { value: 'unprogrammed', label: 'Marcar las cartas sin programar', text: 'Sin programar' },
  ]);
  protected readonly shown = computed(() =>
    [
      !this.view().collapse && 'printings',
      this.allFinishes() && 'finishes',
      this.showUnprogrammed() && 'unprogrammed',
    ].filter((v): v is string => !!v),
  );
  protected toggleShown(value: string): void {
    if (value === 'printings') this.view.set({ ...this.view(), collapse: !this.view().collapse });
    if (value === 'finishes') this.allFinishes.set(!this.allFinishes());
    if (value === 'unprogrammed') this.showUnprogrammed.set(!this.showUnprogrammed());
  }

  /** Every finish the player owns of a card as its own entry, instead of only the finest. */
  protected readonly allFinishes = signal(false);
  /** Only the cards the player has, or only the ones they lack ('' for all). */
  protected readonly ownership = signal<'' | 'owned' | 'missing'>('');
  /** "Obtenidas" or "Todas" is how the player looks at the search, not a filter; "No tengo" (only in the dialog) is one. */
  protected readonly filtersActive = computed(
    () => hasActiveFilters(this.filters()) || !!this.query() || this.ownership() === 'missing',
  );

  private readonly results = computed(() => {
    const q = this.query().trim().toLowerCase();
    const base = filterCards(this.cards.cards(), this.filters(), false).filter(
      (c) =>
        !q ||
        (c.name ?? '').toLowerCase().includes(q) ||
        fullEditionId(c).toLowerCase().includes(q),
    );
    const sorted = sortCards(base, this.view().sort, this.view().direction);
    const shown = this.view().collapse
      ? this.preferOwned(collapseByName(sorted, this.editions.releaseDates()), sorted)
      : sorted;
    const ownership = this.ownership();
    return ownership ? shown.filter((c) => this.owns(c) === (ownership === 'owned')) : shown;
  });
  /** The search's cards as shown: each with the finest finish the player owns, or one per finish they own. */
  private readonly items = computed(() =>
    this.results().flatMap((card) => {
      const finishes = this.systemEdit() ? [] : ownedFinishes(this.collection.collection()?.cards[card.id]);
      if (this.allFinishes() && finishes.length > 1)
        return finishes.map((finish) => ({ card, finish, key: `${card.id}|${finish}` }));
      return [{ card, finish: finishes[0] ?? null, key: card.id }];
    }),
  );
  protected readonly resultCount = computed(() => this.items().length);
  protected readonly visibleResults = computed(() => this.items().slice(0, this.renderCount()));

  // ── Detail ────────────────────────────────────────────────────────────
  protected readonly selected = signal<CatalogCard | null>(null);
  /** The finish of the copy picked (from "Todas las rarezas" or a deck's copy); otherwise the finest owned shows. */
  protected readonly selectedFinish = signal<Finish | null | undefined>(undefined);
  protected readonly detailShine = computed(() => {
    const card = this.selected();
    const picked = this.selectedFinish();
    return shineOf(picked !== undefined ? picked : card ? this.best(card) : null);
  });
  protected readonly detail = computed(() => {
    const card = this.selected();
    return card ? cardDetailView(card, this.cards.ref(), this.cards.unprogrammedOf(card)) : null;
  });

  /** The selected card as the deck has it (its own art, as the cover keeps it); null when the deck has none. */
  protected readonly selectedInDeck = computed(() => {
    const id = this.selected()?.id;
    return this.draft.entries().find((e) => e.card.id === id)?.card ?? null;
  });

  protected readonly isCoverPicked = computed(() => {
    const card = this.selectedInDeck();
    return !!card && this.draft.isCover(card);
  });
  protected coverPicked(): void {
    const card = this.selectedInDeck();
    if (card) this.draft.setCover(card);
  }

  /** A phone in landscape (read once, like the other screens): the deck's column is short, so the metrics start closed. */
  protected readonly phoneLandscape =
    typeof window !== 'undefined' &&
    window.matchMedia(PHONE_LANDSCAPE).matches;
  /** The metrics at the bottom of the deck, open or compact (remembered on the device, except on phones in landscape). */
  protected readonly showMetrics = this.phoneLandscape
    ? signal(false)
    : persistedFlag('eras-deck-builder-metrics-open', true);
  /** A touch screen (no hover, no right click): the empty deck says how to add cards there. */
  protected readonly touch = typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches;
  /** The selected card as phones show it, in a dialog (see pick). */
  private readonly cardDialog = viewChild.required<TemplateRef<unknown>>('cardDialog');
  protected readonly dragOver = signal(false);

  private loadedFor: string | null = null;
  /** The deck (with ?id=) whose cards are in the draft now. */
  private readonly shownDeck = signal<string | null>(null);
  /** Editing a saved deck that has not arrived yet (it waits for the catalog, then for the deck): not an empty deck. */
  protected readonly waitingForDeck = computed(() => {
    const id = this.id();
    return !!id && !this.loadError() && this.shownDeck() !== `${id}|${this.copy() === 'true'}`;
  });

  constructor() {
    void this.cards.load();
    void this.editions.load();

    // Load the deck once the catalog is there (entries are resolved against it)
    effect(() => {
      const id = this.id();
      const copy = this.copy() === 'true';
      const catalog = this.cards.cards();
      if (!id || catalog.length === 0) return;
      const key = `${id}|${copy}`;
      if (this.loadedFor === key) return;
      this.loadedFor = key;
      untracked(() => void this.loadDeck(id, copy, catalog));
    });

    // A new search starts again from the first page
    effect(() => {
      this.results();
      untracked(() => this.renderCount.set(PAGE_SIZE));
    });
  }

  private async loadDeck(
    id: string,
    copy: boolean,
    catalog: readonly CatalogCard[],
  ): Promise<void> {
    this.loadError.set(null);
    let deck: Deck;
    try {
      deck = await this.decks.getDeck(id);
    } catch (e) {
      this.loadError.set(apiErrorMessage(e, 'No se pudo cargar el mazo'));
      return;
    }
    // Only the owner can overwrite a deck (a system deck: a simulator administrator in edit mode), so anyone else edits a copy
    const notMine = deck.systemDeck ? !this.editMode.allows('simulator_admin') : deck.userId !== this.auth.user()?.id;
    this.copyNotice.set(!copy && notMine);
    this.draft.load(deck, catalog, copy || notMine);
    this.shownDeck.set(`${id}|${copy}`);
  }

  // ── Deck actions ──────────────────────────────────────────────────────

  /** Shows a card on the left, as the copy picked (`finish`) or, without one, its finest owned. */
  /** The card's detail dialog, as in the catalog (with the player's collection when signed in). */
  protected openDetail(card: CatalogCard): void {
    openCardDetailDialog(this.modal, [card], 0, { collection: this.signedIn() });
  }

  protected select(card: CatalogCard | null, finish?: Finish | null): void {
    this.selected.set(card);
    this.selectedFinish.set(finish);
  }

  /** Where the selected card is a drawer over the deck (from a tablet up to 1366px, see eras-workbench). */
  private drawerShown(): boolean {
    return (
      this.selected() !== null &&
      typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 48rem) and (max-width: 85.37rem) and (min-height: 30.01rem)').matches
    );
  }

  /** Esc closes the selected card's drawer (not while a dialog is open: Esc closes that one). */
  protected closeDrawer(): void {
    if (this.drawerShown() && !document.querySelector('.cdk-dialog-container')) this.select(null);
  }

  /** A tap outside the drawer closes it; on another card it shows that one instead, and a dialog opened from the
   * drawer (the card enlarged, crafting) leaves it as it was. */
  protected closeDrawerOutside(event: PointerEvent): void {
    if (!this.drawerShown()) return;
    const target = event.target as Element | null;
    if (!target?.closest || target.closest(DRAWER_KEEPERS)) return;
    this.select(null);
  }

  /** A card tapped in the deck or in the search: shown on the left, or on a phone (no pane there) in a dialog. */
  protected pick(card: CatalogCard, finish?: Finish | null): void {
    this.select(card, finish);
    if (typeof window === 'undefined' || !window.matchMedia(PHONE).matches) return;
    const data: BuilderCardData = { body: this.cardDialog() };
    this.modal.open(BuilderCardDialogComponent, { data });
  }

  protected add(card: CatalogCard): void {
    this.draft.add(card);
    this.select(card);
    this.savedNotice.set(false);
  }

  protected remove(card: CatalogCard): void {
    this.draft.remove(card.id);
    this.savedNotice.set(false);
  }

  protected onNameInput(event: Event): void {
    this.draft.rename((event.target as HTMLInputElement).value);
    this.savedNotice.set(false);
  }

  protected async save(): Promise<void> {
    this.saveError.set(null);
    const isNew = this.draft.id() === null;
    try {
      await this.draft.save();
      // A new deck started inside a deckbox ("Nuevo mazo" there) goes into it
      const box = this.box();
      const savedId = this.draft.id();
      if (isNew && box && savedId) await this.deckBoxes.moveDeck(savedId, box);
      this.savedNotice.set(true);
      this.copyNotice.set(false);
    } catch (e) {
      this.saveError.set(e instanceof Error ? e.message : 'No se pudo guardar el mazo');
    }
  }

  protected openSheet(title: string, body: TemplateRef<unknown>): void {
    const data: BuilderSheetData = { title, body };
    this.modal.sheet(BuilderSheetComponent, { data });
  }

  /** "Filtros": every filter, the builder's own (`body`) first. */
  protected openFilters(body: TemplateRef<unknown>): void {
    const data: BuilderFiltersData = {
      body,
      clear: () => this.clearFilters(),
      filters: this.filters,
      view: this.view,
      options: this.cards.options(),
      editions: this.editions.catalogEditions(),
    };
    this.modal.open(BuilderFiltersDialogComponent, { data });
  }

  /** The card dismantler, over the builder: the deck being edited stays as it is. */
  protected openDismantler(): void {
    this.collection.error.set(null);
    this.modal.open(DismantlerDialogComponent);
  }

  protected clearFilters(): void {
    this.filters.set(EMPTY_FILTERS);
    this.query.set('');
    if (this.ownership() === 'missing') this.ownership.set('');
  }

  /** One printing per name, as collapsed, but one the player owns when they have any of that name. */
  private preferOwned(
    collapsed: readonly CatalogCard[],
    all: readonly CatalogCard[],
  ): CatalogCard[] {
    if (!this.signedIn()) return [...collapsed];
    const owned = new Map<string, CatalogCard>();
    for (const c of all) {
      const name = (c.name ?? '').toLowerCase();
      if (name && !owned.has(name) && this.collection.owned(c.id) > 0) owned.set(name, c);
    }
    return collapsed.map((c) =>
      this.collection.owned(c.id) > 0 ? c : (owned.get((c.name ?? '').toLowerCase()) ?? c),
    );
  }

  /** Breaks every copy beyond the 4 a deck can use, keeping the finest, after asking. */
  protected async breakExtras(): Promise<void> {
    const extras = this.collection.extras();
    const ok = await this.modal.confirm({
      title: 'Romper copias sobrantes',
      message: `Tienes ${extras} ${extras === 1 ? 'copia' : 'copias'} de más (más de 4 de una misma carta). Se rompen por fragmentos y te quedas con las 4 mejores de cada una.`,
      confirmLabel: 'Romper',
      danger: true,
    });
    if (ok) await this.collection.breakExtras();
  }

  protected showMore(): void {
    if (this.renderCount() < this.resultCount()) this.renderCount.update((n) => n + PAGE_SIZE);
  }

  /** The options icon: crafting the missing cards, importing a list, exporting it, printing proxies, its deckbox. */
  protected async openOptions(): Promise<void> {
    const data: DeckOptionsData = {
      empty: this.draft.total() === 0,
      missing: this.signedIn() ? this.missing() : null,
      // Only a saved deck of the player's own (someone else's deck is edited as an unsaved copy)
      deckbox: this.canSave() && this.draft.id() !== null,
    };
    const choice = await firstValueFrom(
      this.modal.open<DeckOption, DeckOptionsData>(DeckOptionsDialogComponent, { data }).closed,
    );
    if (choice?.action === 'import') await this.importList(choice.file);
    if (choice?.action === 'export') this.exportList();
    if (choice?.action === 'proxies') this.openProxies();
    if (choice?.action === 'craft-missing') this.craftMissing();
    if (choice?.action === 'deckbox') void this.pickBox();
  }

  /** In which of the player's deckboxes the saved deck goes. */
  private async pickBox(): Promise<void> {
    const deckId = this.draft.id();
    const userId = this.auth.user()?.id;
    if (!deckId || !userId) return;
    this.saveError.set(null);
    try {
      await this.deckBoxes.load(userId);
      await chooseDeckBox(this.modal, this.deckBoxes, { deckId, deckName: this.draft.name() });
    } catch (e) {
      this.saveError.set(e instanceof Error ? e.message : 'No se pudo mover el mazo');
    }
  }

  /** What crafting the deck's missing cards costs, and crafting them all when the fragments are enough. */
  private craftMissing(): void {
    const data: CraftMissingData = {
      missing: missingCards(this.draft.entries(), this.collection.collection()),
    };
    this.modal.open(CraftMissingDialogComponent, { data });
  }

  protected openProxies(): void {
    const data: ProxyPrintDialogData = {
      deckName: this.draft.name(),
      cardIds: idsFromEntries(this.draft.entries()),
    };
    this.modal.open(ProxyPrintDialogComponent, { data });
  }

  protected exportList(): void {
    const blob = new Blob([exportDeckText(this.draft.name(), this.draft.entries())], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${this.draft.name() || 'mazo'}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  protected async importList(file: File): Promise<void> {
    if (this.draft.total() > 0) {
      const ok = await this.modal.confirm({
        title: 'Importar lista',
        message: 'La lista importada reemplaza las cartas del mazo actual.',
        confirmLabel: 'Reemplazar',
      });
      if (!ok) return;
    }
    const result = parseDeckText(await file.text(), this.cards.cards());
    if (result.entries.length === 0) {
      this.importWarnings.set([
        'No se encontró ninguna carta del archivo. ¿Es una lista exportada desde ERAS?',
        ...result.warnings,
      ]);
      return;
    }
    this.draft.replace(result.entries, result.name ?? file.name.replace(/\.txt$/i, ''));
    this.importWarnings.set(result.warnings);
  }

  // ── Drag & drop (desktop): search → deck ──────────────────────────────

  protected dragStart(event: DragEvent, card: CatalogCard): void {
    event.dataTransfer?.setData(DRAG_TYPE, card.id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy';
  }

  protected dragOverDeck(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes(DRAG_TYPE)) return;
    event.preventDefault();
    this.dragOver.set(true);
  }

  protected drop(event: DragEvent): void {
    this.dragOver.set(false);
    const id = event.dataTransfer?.getData(DRAG_TYPE);
    if (!id) return;
    event.preventDefault();
    const card = this.cards.cards().find((c) => c.id === id);
    if (card) this.add(card);
  }

  /** Right click adds from search / removes from the deck, as in the legacy builder. */
  protected contextAdd(event: MouseEvent, card: CatalogCard): void {
    event.preventDefault();
    this.add(card);
  }

  protected contextRemove(event: MouseEvent, card: CatalogCard): void {
    event.preventDefault();
    this.remove(card);
  }

  // ── Leaving with unsaved changes ──────────────────────────────────────

  /** Used by the route's canDeactivate guard: with unsaved changes it asks whether to save or discard them. */
  async confirmLeave(): Promise<boolean> {
    if (!this.draft.dirty() || this.draft.total() === 0) return true;
    const data: LeaveDeckData = { canSave: this.canSave() };
    const choice = await firstValueFrom(
      this.modal.open<LeaveChoice, LeaveDeckData>(LeaveDeckDialogComponent, { data }).closed,
    );
    if (choice === 'discard') return true;
    if (choice !== 'save') return false;
    await this.save();
    return !this.draft.dirty();
  }

  protected warnBeforeLeaving(event: BeforeUnloadEvent): void {
    if (this.draft.dirty() && this.draft.total() > 0) event.preventDefault();
  }
}
