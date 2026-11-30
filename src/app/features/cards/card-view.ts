import { CardSortKey, SortDirection } from '@data/cards/card-filters';

/** How the grid is shown (not what is shown). */
export interface CardView {
  sort: CardSortKey;
  direction: SortDirection;
  /** One card per name (its newest printing). */
  collapse: boolean;
  /** Minimum card width in px. */
  size: number;
}

/** Size: the cards' width at 1920px (it scales with the interface); by default about a card's thumbnail (--card-thumb,
 * 116px there), on the slider's steps. */
export const DEFAULT_VIEW: CardView = { sort: 'number', direction: 'asc', collapse: true, size: 120 };

export const SORT_OPTIONS: { value: CardSortKey; label: string }[] = [
  { value: 'number', label: 'Número' },
  { value: 'name', label: 'Nombre' },
  { value: 'cost', label: 'Coste' },
  { value: 'level', label: 'Nivel' },
  { value: 'strength', label: 'Fuerza' },
];
