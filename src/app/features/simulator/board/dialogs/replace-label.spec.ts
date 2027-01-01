import { OfferedEffect } from '@data/simulator/simulator.model';
import { replaceLabel } from './replace-label';

const effect = (text: string) => ({ effectId: text, sourceId: 'c1', text }) as OfferedEffect;

describe('replaceLabel', () => {
  const saves = effect('Cuando esta carta fuera a ser destruida: en su lugar, puedes tributar 2 materiales.');
  const before = effect('Cuando un aliado fuera a ser removido: puedes tributar 2 de sus recursos para jugar esta carta sin pagar su coste.');

  it('says "en su lugar" only for an effect that keeps the card', () => {
    expect(replaceLabel([saves], saves)).toBe('Usar en su lugar');
    expect(replaceLabel([saves, before], before)).toBe('Usar');
  });

  it('says what choosing none does', () => {
    expect(replaceLabel([saves, before], undefined)).toBe('No evitarlo');
    expect(replaceLabel([before], undefined)).toBe('No usar');
  });
});
