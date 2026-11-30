import { describe, expect, it } from 'vitest';
import { fitWordsScale } from './fit-words.directive';

describe('fitWordsScale', () => {
  it('leaves a text whose words fit as it is', () => {
    expect(fitWordsScale(120, 134)).toBe(1);
    expect(fitWordsScale(134, 134)).toBe(1);
  });

  it('shrinks a text with a word wider than its box just enough for it to fit', () => {
    expect(fitWordsScale(166, 134)).toBe(0.807);
  });

  it('leaves the box padding out: it does not shrink with the text', () => {
    // 16px of padding: 150 of room for 200 of text
    expect(fitWordsScale(216, 166, 16)).toBe(0.75);
  });

  it('does nothing before the box has a width', () => {
    expect(fitWordsScale(166, 0)).toBe(1);
  });
});
