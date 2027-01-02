import type { StartStep } from './start-flow';

/** How full the bar is when each step begins, in %. Starting the server takes nearly all the time. */
const FROM: Record<StartStep, number> = { update: 5, server: 12, account: 88, cards: 93 };
/** What starting the server usually takes, in seconds (half of its part of the bar has gone by then, and more). */
const USUAL_S = 45;

/** The bar's %, which always moves on while the server starts (`waited` seconds) without reaching the next step. */
export function startProgress(step: StartStep, waited: number): number {
  const from = FROM[step];
  if (step !== 'server') return from;
  return Math.floor(from + (FROM.account - from) * (1 - Math.exp(-waited / USUAL_S)));
}
