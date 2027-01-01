import { draftKey, dropDraft, readDraft, writeDraft } from './deck-draft-storage';

const draft = (name: string, savedAt = 1) => ({ name, cards: ['a', 'a'], cover: null, isPrivate: false, savedAt });

describe('deck drafts kept on the device', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('each player and deck has its own', () => {
    writeDraft(draftKey('u1', null), draft('Nuevo'));
    writeDraft(draftKey('u1', 'd1'), draft('Uno'));
    expect(readDraft(draftKey('u1', null))?.name).toBe('Nuevo');
    expect(readDraft(draftKey('u1', 'd1'))?.cards).toEqual(['a', 'a']);
    expect(readDraft(draftKey('u1', 'd1', true))).toBeNull();
    expect(readDraft(draftKey('u2', null))).toBeNull();
    dropDraft(draftKey('u1', null));
    expect(readDraft(draftKey('u1', null))).toBeNull();
  });

  it('past twenty the oldest go, and a broken one is ignored', () => {
    for (let i = 0; i < 22; i++) writeDraft(draftKey('u1', `d${i}`), draft(`${i}`, i + 1));
    expect(readDraft(draftKey('u1', 'd0'))).toBeNull();
    expect(readDraft(draftKey('u1', 'd21'))?.name).toBe('21');
    localStorage.setItem(draftKey('u1', null), '{');
    expect(readDraft(draftKey('u1', null))).toBeNull();
  });
});
