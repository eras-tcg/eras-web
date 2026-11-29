import { PendingEffect } from '@data/simulator/simulator.model';

/**
 * The delayed links ("al final del turno: …") resolving since the chain was `previous`: those resolving now and those gone
 * from the chain without being seen resolving (resolved within one update), each once (`shown` keeps their ids).
 */
export function delayedResolving(previous: PendingEffect[], chain: PendingEffect[], shown: Set<string>): PendingEffect[] {
  const resolving = chain.filter((e) => e.delayed && e.resolutionId);
  const gone = previous.filter((e) => e.delayed && !chain.some((c) => c.id === e.id));
  const out: PendingEffect[] = [];
  for (const e of [...resolving, ...gone]) {
    if (shown.has(e.id)) continue;
    shown.add(e.id);
    out.push(e);
  }
  return out;
}
