import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BoardAnimations } from './board-animations';
import { BoardPreferences } from './board-preferences';
import { CardFlyer } from './card-flyer';
import { TableMeasure } from './card-seen';
import { TIMING } from './timing';
import { TurnDraw } from './turn-draw';

const CARD = { id: 'c1', imageUrl: null };

describe('TurnDraw', () => {
  let animations: BoardAnimations;
  let draw: TurnDraw;
  let deck: HTMLElement;
  let ending: boolean;
  const takeIn = vi.fn(() => []);
  const button = () => document.querySelector('[aria-label="Robar"]');
  /** The draw starts in a microtask, once the board is idle. */
  const start = async () => {
    animations.toTake.set(new Set([CARD.id]));
    draw.play(deck, [CARD], takeIn);
    await Promise.resolve();
    TestBed.tick();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    takeIn.mockClear();
    ending = false;
    // jsdom has no Web Animations
    Element.prototype.animate = vi.fn(() => ({ cancel: vi.fn(), finished: Promise.resolve() }) as unknown as Animation);
    TestBed.configureTestingModule({ providers: [BoardAnimations, BoardPreferences] });
    animations = TestBed.inject(BoardAnimations);
    draw = new TurnDraw(document, animations, {} as TableMeasure, {} as CardFlyer, () => ending);
    deck = document.createElement('div');
    deck.append(document.createElement('eras-game-card'));
    document.body.append(deck);
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
    delete (Element.prototype as Partial<Element>).animate;
  });

  it('keeps the board on hold until the player takes the card', async () => {
    await start();
    vi.advanceTimersByTime(60_000);
    expect(button()).not.toBeNull();
    expect(animations.idle()).toBe(false);
    expect(animations.toTake().size).toBe(1);
  });

  it.each([
    ['while the deck rises', 0],
    ['with the deck waiting for the click', TIMING.flight + 1000],
  ])('lets the board go when the game ends %s', async (_, ms) => {
    await start();
    vi.advanceTimersByTime(ms);
    draw.giveUp();
    expect(button()).toBeNull();
    expect(animations.idle()).toBe(true);
    expect(animations.toTake().size).toBe(0);
    expect(deck.querySelector<HTMLElement>('eras-game-card')!.style.visibility).toBe('');
    // What was left of the deck rising changes nothing
    vi.advanceTimersByTime(60_000);
    expect(animations.idle()).toBe(true);
    expect(takeIn).not.toHaveBeenCalled();
  });

  it('does not start once the end of the game waits to be shown', async () => {
    const playing = animations.begin();
    await start();
    ending = true;
    playing();
    TestBed.tick();
    expect(button()).toBeNull();
    expect(animations.idle()).toBe(true);
    expect(animations.toTake().size).toBe(0);
  });
});
