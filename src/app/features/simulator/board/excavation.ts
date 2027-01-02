import { GameEvent } from '@data/simulator/simulator.model';

/** A card revealed by an excavation: what the engine says of it (never its id: it may go back to the deck). */
export interface ExcavatedCard {
  name: string | null;
  imageUrl: string | null;
  /** The card looked for: the excavation stopped at it. */
  found: boolean;
}

/** The cards an EXCAVATE event revealed, in order; none in a game kept before the engine said them. */
export function excavatedCards(event: GameEvent): ExcavatedCard[] {
  const cards = event.data?.cards;
  if (!Array.isArray(cards)) return [];
  return cards.map((c) => ({ name: c?.name ?? null, imageUrl: c?.imageUrl ?? null, found: !!c?.found }));
}

/** The rows and columns `count` cards are laid out in: a row up to five, two up to twelve, then three. */
export function excavationGrid(count: number): { rows: number; columns: number } {
  const rows = count <= 5 ? 1 : count <= 12 ? 2 : 3;
  return { rows, columns: Math.max(1, Math.ceil(count / rows)) };
}

/**
 * How long after a card leaves the deck the next one does, as a share of its flight: a few cards come out one by one, many of them
 * closer together (ten take about three seconds).
 */
export function excavationStep(count: number): number {
  return Math.max(0.55, Math.min(1, 1.15 - count * 0.06));
}
