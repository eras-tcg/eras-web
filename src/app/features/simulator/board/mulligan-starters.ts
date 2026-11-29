import { CardSlot, PlayerState } from '@data/simulator/simulator.model';

/** The starters set aside in the mulligan: yours (the panel's left reserve) and the rival's (its right one). */
export interface MulliganStarters {
  mine: CardSlot | null;
  rival: CardSlot | null;
}

/**
 * The starters set aside during the mulligan (rule 3.0.2: separated and revealed, off the table). Null once they joined
 * the hands, or in an older room that kept them on the field.
 */
export function mulliganStarters(me: PlayerState | null | undefined, rival: PlayerState | null | undefined): MulliganStarters {
  return { mine: me?.starterAside ?? null, rival: rival?.starterAside ?? null };
}
