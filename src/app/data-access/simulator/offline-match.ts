import { KeyValueStore, erasStore } from '@core/storage/kv-store';
import { Deck } from '../decks/deck.model';
import type { CardsVersion, LocalMatchConfig, RecordedStep } from './engine-protocol';

/** A game against the bot in this browser, as it was made: with its steps, the same engine and cards play it again. */
export interface OpenMatch {
  config: LocalMatchConfig;
  /** The decks its room offers. */
  decks: Deck[];
  engineBuild: string;
  cards: CardsVersion;
}

export interface SavedMatch extends OpenMatch {
  startedAt: number;
  steps: RecordedStep[];
}

interface StoredSteps {
  startedAt: number;
  steps: RecordedStep[];
}

const PREFIX = 'offline-match:';
const headKey = (userId: string) => `${PREFIX}${userId}:game`;
const stepsKey = (userId: string) => `${PREFIX}${userId}:steps`;

/** Only the same engine and the same cards play the same game from its steps. */
export function canResume(saved: Pick<SavedMatch, 'engineBuild' | 'cards'>, engineBuild: string, cards: CardsVersion): boolean {
  return saved.engineBuild === engineBuild && saved.cards.id === cards.id;
}

/**
 * The offline game each player has in course (IndexedDB, `offline-match:<userId>:…`), so closing or reloading ERAS does
 * not lose it. The game itself is written once; each action and each move of the bot, only the steps (small). Gone when
 * the game ends or the player leaves it.
 */
export class OpenMatchStore {
  private chain: Promise<unknown> = Promise.resolve();
  private waiting: StoredSteps | null = null;

  constructor(private readonly store: KeyValueStore = erasStore) {}

  begin(userId: string, match: OpenMatch): Promise<void> {
    return this.next(async () => {
      await this.store.delete(stepsKey(userId));
      await this.store.set(headKey(userId), match);
    });
  }

  /** The steps so far; while one write is on its way only the latest waits. */
  progress(userId: string, steps: StoredSteps): void {
    const queued = this.waiting !== null;
    this.waiting = steps;
    if (queued) return;
    void this.next(async () => {
      const latest = this.waiting;
      this.waiting = null;
      if (latest) await this.store.set(stepsKey(userId), latest);
    });
  }

  /** Nothing to go on with now (in the pre-room, or the game ended): a rematch in the same room is kept again. */
  forgetSteps(userId: string): void {
    this.waiting = null;
    void this.next(() => this.store.delete(stepsKey(userId)));
  }

  clear(userId: string): Promise<void> {
    return this.next(async () => {
      await this.store.delete(stepsKey(userId));
      await this.store.delete(headKey(userId));
    });
  }

  async load(userId: string): Promise<SavedMatch | null> {
    await this.chain.catch(() => undefined);
    const [head, steps] = await Promise.all([this.store.get<OpenMatch>(headKey(userId)), this.store.get<StoredSteps>(stepsKey(userId))]);
    return head && steps?.steps.length ? { ...head, ...steps } : null;
  }

  /** There is a game to go on with. */
  async has(userId: string): Promise<boolean> {
    await this.chain.catch(() => undefined);
    return !!(await this.store.get<StoredSteps>(stepsKey(userId)))?.steps.length;
  }

  private next(task: () => Promise<void>): Promise<void> {
    const next = this.chain.catch(() => undefined).then(task);
    this.chain = next;
    return next;
  }
}

export const openMatches = new OpenMatchStore();
