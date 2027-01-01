import { BreakList, listed, listedCopies, listedFragments, withCopies, withExtras } from './break-list';
import { Collection } from './collection.model';

const collection: Collection = { cards: { a: { plain: 3, foil: 3 }, b: { plain: 2 }, c: { plain: 1, prism: 5 } }, fragments: {} };

describe('break list', () => {
  it('holds from none to the copies owned, and forgets a card with none', () => {
    const list = withCopies({}, collection, 'b', 'plain', 9);
    expect(list).toEqual({ b: { plain: 2 } });
    expect(withCopies(list, collection, 'b', 'foil', 1)).toEqual({ b: { plain: 2 } });
    expect(withCopies(list, collection, 'b', 'plain', 0)).toEqual({});
  });

  it('takes the extras beyond 4, the plainest first, without counting twice what was chosen', () => {
    const extras = withExtras({}, collection, ['a', 'b', 'c']);
    expect(extras).toEqual({ a: { plain: 2 }, c: { plain: 1, prism: 1 } });
    const chosen: BreakList = { a: { plain: 3 }, b: { plain: 1 } };
    const both = withExtras(chosen, collection, ['a', 'b']);
    expect(both).toEqual(chosen);
    expect(withExtras(extras, collection, ['a', 'b', 'c'])).toEqual(extras);
  });

  it('counts the copies and the fragments they give by rarity', () => {
    const list: BreakList = { a: { plain: 2, foil: 1 }, c: { prism: 1 } };
    expect(listed(list, 'a', 'foil')).toBe(1);
    expect(listedCopies(list)).toBe(4);
    expect(listedFragments(list, (id) => (id === 'a' ? 'C' : 'SR'))).toEqual({ C: 50, SR: 90 });
  });
});
