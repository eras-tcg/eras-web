import { describe, expect, it } from 'vitest';
import { CardMeta, CardRefData, CatalogCard, DriveCard } from './card.model';
import { EMPTY_FILTERS, filterCards, hasActiveFilters, sortCards } from './card-filters';
import { cardCreatureUrl, cardImageUrl, cardShineUrl, collapseByName, matchesFileName, mergeCards, nameVariants, renderEffect, renderKeywordEffect, withAltArt, altArtsOf, isGlossyRarity } from './card-rules';

const drive = (over: Partial<DriveCard> = {}): DriveCard => ({
  id: 'd1',
  name: 'Eisten',
  edition: 'ST1',
  sub_edition: '',
  number: 1,
  color_identity: 'B',
  image_url: 'https://img/1.jpg',
  time_stamp: null,
  ...over,
});
const card = (over: Partial<CatalogCard> = {}, meta: Partial<CardMeta> | null = {}): CatalogCard => ({
  ...drive(over),
  meta: meta === null ? null : { id: 'm', ...meta },
  ...('meta' in over ? { meta: over.meta ?? null } : {}),
});

describe('matchesFileName', () => {
  it('keeps a record whose file name says the same place', () => {
    expect(matchesFileName(drive({ file_name: 'ST1-B01-Eisten.jpg' }))).toBe(true);
    expect(matchesFileName(drive({ edition: 'E1', sub_edition: '3', number: 10, file_name: 'E1_3-B10-Velkerop-1.jpg' }))).toBe(true);
  });

  it('drops a leftover whose file name says another edition, sub-edition, color or number', () => {
    // An E1.3 image recorded as E1 (it once sat in the MAIN folder)
    expect(matchesFileName(drive({ edition: 'E1', sub_edition: null, number: 10, file_name: 'E1_3-B10-ES-707.jpg' }))).toBe(false);
    expect(matchesFileName(drive({ edition: 'E1', sub_edition: '2', number: 6, color_identity: 'R', file_name: 'E1_3-R06-Caballero.jpg' }))).toBe(false);
    expect(matchesFileName(drive({ file_name: 'ST1-R01-Eisten.jpg' }))).toBe(false);
    expect(matchesFileName(drive({ file_name: 'ST1-B02-Eisten.jpg' }))).toBe(false);
  });

  it('keeps a record without a readable file name', () => {
    expect(matchesFileName(drive())).toBe(true);
    expect(matchesFileName(drive({ file_name: 'portada.png' }))).toBe(true);
  });
});

describe('mergeCards', () => {
  it('joins by edition, number, sub-edition and color', () => {
    const meta: CardMeta[] = [
      { id: 'm1', edition: 'ST1', cardNumber: 1, subEdition: null, colorIdentity: 'B', cost: 2 },
      { id: 'm2', edition: 'ST1', cardNumber: 1, subEdition: null, colorIdentity: 'R' },
    ];
    const [merged, orphan] = mergeCards([drive(), drive({ id: 'd2', number: 9 })], meta);
    expect(merged.meta?.id).toBe('m1');
    expect(orphan.meta).toBeNull();
  });

  it("takes the metadata's name: the file name has no real hyphens", () => {
    const meta: CardMeta[] = [{ id: 'm1', edition: 'ST1', cardNumber: 1, subEdition: null, colorIdentity: 'B', cardName: 'Roto-G0' }];
    const [named, unnamed] = mergeCards([drive({ name: 'Roto G0' }), drive({ id: 'd2', number: 9, name: 'Nueva Carta' })], meta);
    expect(named.name).toBe('Roto-G0');
    expect(unnamed.name).toBe('Nueva Carta');
  });

  it('lists a card with alternative arts once, with its own image (an alternative is no card of its own)', () => {
    const altArts = [
      { id: 'x1', url: 'https://img/alt1' },
      { id: 'y2', url: 'https://img/alt2', odds: 0.01 },
    ];
    const meta: CardMeta[] = [{ id: 'm1', edition: 'ST1', cardNumber: 1, subEdition: null, colorIdentity: 'B', cardName: 'Titan', altArts }];
    const cards = mergeCards([drive({ name: 'Titan' })], meta);
    expect(cards).toHaveLength(1);
    expect(cardImageUrl(cards[0])).not.toBe('https://img/alt1');
    expect(cardImageUrl(withAltArt(cards[0], 'y2'))).toBe('https://img/alt2');
    expect(withAltArt(cards[0], 'x1').id).toBe(cards[0].id);
    // The usual art, or an art the card no longer has: the card as it is
    expect(withAltArt(cards[0], null)).toBe(cards[0]);
    expect(withAltArt(cards[0], 'gone')).toBe(cards[0]);
    const [plain] = mergeCards([drive({ id: 'd2', number: 9 })], meta);
    expect(altArtsOf(plain)).toEqual([]);
  });

  it('keeps the image name when the metadata names another card', () => {
    const meta: CardMeta[] = [{ id: 'm1', edition: 'ST1', cardNumber: 1, subEdition: null, colorIdentity: 'B', cardName: 'Damon' }];
    const [card] = mergeCards([drive({ name: 'Bruja Mensajera' })], meta);
    expect(card.name).toBe('Bruja Mensajera');
    expect(card.meta?.id).toBe('m1');
  });
});

describe('cardImageUrl', () => {
  it('takes the address the backend sends, already versioned', () => {
    const render = 'https://pub.r2.dev/card-render/m1/1795241750532.jpeg';
    expect(cardImageUrl({ image_url: render, time_stamp: '2026-01-01T00:00:00Z' })).toBe(render);
    expect(cardImageUrl({ image_url: 'u?v=1767225600', time_stamp: '2026-01-01T00:00:00Z' })).toBe('u?v=1767225600');
    expect(cardImageUrl({ image_url: null, time_stamp: null })).toBeNull();
  });
});

describe('cardShineUrl / cardCreatureUrl', () => {
  it('use the public addresses the backend composes, or the cards API of before', () => {
    const meta = { id: 'm1', shineKey: 'card-shine/m1/2.png', shineUrl: 'https://pub.r2.dev/card-shine/m1/2.png', creatureKey: 'card-creature/m1/3.png', creatureUrl: null };
    expect(cardShineUrl(meta)).toBe('https://pub.r2.dev/card-shine/m1/2.png');
    expect(cardCreatureUrl(meta)).toBe('/api/cards/m1/creature?v=card-creature%2Fm1%2F3.png');
    expect(cardShineUrl({ id: 'm1', shineKey: null })).toBeNull();
  });
});

describe('filterCards', () => {
  const cards = [
    card({ id: 'a', name: 'Albigio', edition: 'E1', number: 4, color_identity: 'P' }, { cost: 1, rarity: 'R', cardType: 'creature', colors: ['P', 'G'] }),
    card({ id: 'b', name: 'Eisten', edition: 'ST1', number: 1 }, { cost: 5, rarity: 'C', cardType: 'utility', specialCost: 2 }),
    card({ id: 'c', name: 'Sin meta', edition: 'E1', sub_edition: '1', number: 7, meta: null }),
  ];
  const ids = (list: CatalogCard[]) => list.map((c) => c.id);

  it('hides cards without metadata unless asked', () => {
    expect(ids(filterCards(cards, EMPTY_FILTERS, false))).toEqual(['a', 'b']);
    expect(ids(filterCards(cards, EMPTY_FILTERS, true))).toEqual(['a', 'b', 'c']);
  });

  it('leaves the cards in testing out unless asked for', () => {
    const withTest = [...cards, card({ id: 't', name: 'Bazael', edition: 'T1', number: 1 }, { cost: 2, cardType: 'creature' })];
    expect(ids(filterCards(withTest, EMPTY_FILTERS, false))).toEqual(['a', 'b']);
    expect(ids(filterCards(withTest, { ...EMPTY_FILTERS, pool: 'all' }, false))).toEqual(['a', 'b', 't']);
    expect(ids(filterCards(withTest, { ...EMPTY_FILTERS, pool: 'test' }, false))).toEqual(['t']);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, pool: 'test' })).toBe(true);
  });

  it('filters by the design: frame and gold border (a card never designed: normal, no gold)', () => {
    const designed = [
      ...cards,
      card({ id: 'f', name: 'Full', edition: 'E2', number: 2 }, { cardType: 'creature', design: { frameStyle: 'full', goldBorder: true } }),
      card({ id: 's', name: 'Semi', edition: 'E2', number: 3 }, { cardType: 'creature', design: { frameStyle: 'semi' } }),
    ];
    expect(ids(filterCards(designed, { ...EMPTY_FILTERS, frames: ['full'] }, false))).toEqual(['f']);
    expect(ids(filterCards(designed, { ...EMPTY_FILTERS, frames: ['standard', 'semi'] }, false))).toEqual(['a', 'b', 's']);
    expect(ids(filterCards(designed, { ...EMPTY_FILTERS, borders: ['gold'] }, false))).toEqual(['f']);
    expect(ids(filterCards(designed, { ...EMPTY_FILTERS, borders: ['plain'] }, false))).toEqual(['a', 'b', 's']);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, borders: ['gold'] })).toBe(true);
  });

  it('filters by edition, including sub-editions', () => {
    expect(ids(filterCards(cards, { ...EMPTY_FILTERS, edition: 'E1' }, true))).toEqual(['a']);
    expect(ids(filterCards(cards, { ...EMPTY_FILTERS, edition: 'E1.1' }, true))).toEqual(['c']);
  });

  it('name accepts regex and falls back on invalid patterns', () => {
    expect(ids(filterCards(cards, { ...EMPTY_FILTERS, name: '^alb' }, false))).toEqual(['a']);
    expect(ids(filterCards(cards, { ...EMPTY_FILTERS, name: 'eis(' }, false))).toEqual([]);
    expect(ids(filterCards(cards, { ...EMPTY_FILTERS, name: 'ten' }, false))).toEqual(['b']);
  });

  it('matches extra colors only in "any" mode', () => {
    expect(ids(filterCards(cards, { ...EMPTY_FILTERS, colors: ['G'] }, false))).toEqual(['a']);
    expect(ids(filterCards(cards, { ...EMPTY_FILTERS, colors: ['G'], colorMode: 'identity' }, false))).toEqual([]);
  });

  it('applies ranges, rarity and type', () => {
    expect(ids(filterCards(cards, { ...EMPTY_FILTERS, cost: { min: 2, max: null } }, false))).toEqual(['b']);
    expect(ids(filterCards(cards, { ...EMPTY_FILTERS, rarities: ['R'] }, false))).toEqual(['a']);
    expect(ids(filterCards(cards, { ...EMPTY_FILTERS, type: 'UTILITY' }, false))).toEqual(['b']);
  });

  it('special cost range hides cards without special cost', () => {
    expect(ids(filterCards(cards, { ...EMPTY_FILTERS, specialCost: { min: 0, max: 5 } }, false))).toEqual(['b']);
  });

  it('matches keyword filters against parameterized keywords', () => {
    const withKw = card({ id: 'k' }, { keywordEffects: [{ keyword: 'Provocar {nivel}', number: '4' }] });
    expect(ids(filterCards([withKw], { ...EMPTY_FILTERS, keywords: ['Provocar'] }, false))).toEqual(['k']);
  });

  it('reports active filters', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, cost: { min: null, max: 3 } })).toBe(true);
  });
});

describe('sortCards', () => {
  it('sorts by key and direction, missing values last', () => {
    const list = [card({ id: 'x' }, { cost: 3 }), card({ id: 'y' }, { cost: null }), card({ id: 'z' }, { cost: 1 })];
    expect(sortCards(list, 'cost', 'asc').map((c) => c.id)).toEqual(['z', 'x', 'y']);
    expect(sortCards(list, 'cost', 'desc').map((c) => c.id)).toEqual(['y', 'x', 'z']);
  });
});

describe('collapseByName / nameVariants', () => {
  const dates = new Map([
    ['ST1', '2026-01-01'],
    ['E1', '2026-03-01'],
  ]);
  const old = card({ id: 'old', name: 'Eisten', edition: 'ST1' });
  const recent = card({ id: 'new', name: 'eisten', edition: 'E1' });
  const other = card({ id: 'other', name: 'Albigio', edition: 'ST1' });

  it('keeps the newest printing per name', () => {
    expect(collapseByName([old, recent, other], dates).map((c) => c.id)).toEqual(['new', 'other']);
  });

  it('lists printings newest first', () => {
    expect(nameVariants(old, [old, recent, other], dates).map((c) => c.id)).toEqual(['new', 'old']);
  });
});

describe('renderEffect', () => {
  const ref: CardRefData = { keywordEffects: { Imbloqueable: { displayText: 'puede atacar el turno en que entra' }, Provocar: { displayText: 'nivel {nivel} o menor' } } };

  it('builds text and keyword segments with keyword notes', () => {
    const line = renderEffect(
      {
        instance: 'En Invocación',
        ussageLimit: 'once per turn',
        effectBlocks: [{ activationCondition: 'por efecto', cost: '', resolution: '[[Imbloqueable]].' }],
        tags: ['ofensivo'],
      },
      ref,
    );
    expect(line.segments.map((s) => s.text).join('')).toBe(
      '<En Invocación> [una vez por turno] por efecto: Imbloqueable. (Imbloqueable: puede atacar el turno en que entra)',
    );
    expect(line.segments.find((s) => s.kind === 'keyword')?.text).toBe('Imbloqueable');
    expect(line.tags).toEqual(['ofensivo']);
  });

  it('never produces markup from card text', () => {
    const line = renderEffect({ effectBlocks: [{ resolution: '<img onerror=x>' }] }, null);
    expect(line.segments).toEqual([{ kind: 'text', text: '<img onerror=x>' }]);
  });

  it('describes parameterized keyword effects', () => {
    const line = renderKeywordEffect({ keyword: 'Provocar {nivel}', number: '4' }, ref);
    expect(line.segments.map((s) => s.text).join('')).toBe('Provocar 4 (nivel 4 o menor)');
  });
});

describe('isGlossyRarity', () => {
  it('is R and above', () => {
    expect(['R', 'SR', 'SEC', 'sr'].every(isGlossyRarity)).toBe(true);
    expect(['C', 'UC', '', null, 'X'].some(isGlossyRarity)).toBe(false);
  });
});
