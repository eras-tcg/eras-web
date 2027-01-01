/** A deck being edited, as this device remembers it until it is saved or discarded. */
export interface KeptDraft {
  name: string;
  /** Card ids, one per copy. */
  cards: string[];
  cover: string | null;
  isPrivate: boolean;
  savedAt: number;
}

const PREFIX = 'eras-deck-draft:';
/** The most drafts kept: past it the oldest go. */
const MAX_DRAFTS = 20;

/** Where a draft is kept: whose it is and which deck (`new`, a deck's id, or `copy:` and the deck copied). */
export function draftKey(userId: string | null, deckId: string | null, copy = false): string {
  return `${PREFIX}${userId ?? 'anon'}:${deckId ? (copy ? 'copy:' : '') + deckId : 'new'}`;
}

export function readDraft(key: string): KeptDraft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(key) ?? 'null') as KeptDraft | null;
    return draft && typeof draft.name === 'string' && Array.isArray(draft.cards) ? draft : null;
  } catch {
    return null;
  }
}

/** Kept at once (localStorage): it is there however the page closes. */
export function writeDraft(key: string, draft: KeptDraft): void {
  try {
    localStorage.setItem(key, JSON.stringify(draft));
    const kept = Object.keys(localStorage).filter((k) => k.startsWith(PREFIX));
    if (kept.length <= MAX_DRAFTS) return;
    const byAge = kept.map((k) => ({ k, at: readDraft(k)?.savedAt ?? 0 })).sort((a, b) => a.at - b.at);
    for (const { k } of byAge.slice(0, kept.length - MAX_DRAFTS)) localStorage.removeItem(k);
  } catch {
    // Not remembered (private window, blocked or full storage)
  }
}

export function dropDraft(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Blocked storage: nothing was kept
  }
}
