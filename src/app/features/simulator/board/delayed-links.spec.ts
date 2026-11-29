import { PendingEffect } from '@data/simulator/simulator.model';
import { delayedResolving } from './delayed-links';

const link = (id: string, extra: Partial<PendingEffect> = {}): PendingEffect => ({
  id, scriptId: 's', controllerId: 'p1', sourceInstanceId: 'c-' + id, sourceName: 'Carta ' + id, label: 'Al final del turno', text: '', link: 1, ...extra,
});

describe('delayedResolving', () => {
  it('shows a delayed link once, when it starts resolving', () => {
    const shown = new Set<string>();
    expect(delayedResolving([], [link('a', { delayed: true })], shown)).toEqual([]);
    const resolving = [link('a', { delayed: true, resolutionId: 'r1' })];
    expect(delayedResolving([link('a', { delayed: true })], resolving, shown).map((e) => e.id)).toEqual(['a']);
    expect(delayedResolving(resolving, resolving, shown)).toEqual([]);
  });

  it('shows one resolved within a single update (gone from the chain)', () => {
    const shown = new Set<string>();
    expect(delayedResolving([link('a', { delayed: true })], [], shown).map((e) => e.id)).toEqual(['a']);
  });

  it('leaves out the links that are not delayed', () => {
    expect(delayedResolving([link('a')], [link('b', { resolutionId: 'r' })], new Set())).toEqual([]);
  });
});
