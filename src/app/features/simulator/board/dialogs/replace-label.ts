import { OfferedEffect } from '@data/simulator/simulator.model';

/** A replacement says it ("en su lugar", Protección); the others act before the card leaves, and it leaves all the same. */
const instead = (e: OfferedEffect): boolean => /en su lugar/i.test(e.text ?? '');

/** The button of a choice about a card about to leave the field (REPLACE): with that effect chosen, or with none. */
export function replaceLabel(effects: readonly OfferedEffect[], chosen: OfferedEffect | undefined): string {
  if (chosen) return instead(chosen) ? 'Usar en su lugar' : 'Usar';
  return effects.some(instead) ? 'No evitarlo' : 'No usar';
}
