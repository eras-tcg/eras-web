import { DOCUMENT } from '@angular/common';
import { ApplicationRef, ChangeDetectionStrategy, Component, EnvironmentInjector, afterRenderEffect, effect, inject, untracked } from '@angular/core';
import { cardCreatureUrl } from '@data/cards/card-rules';
import { CardsStore } from '@data/cards/cards.store';
import { PILES, displayStrength, findSlot } from '@data/simulator/game-rules';
import { GameStore } from '@data/simulator/game.store';
import { fieldRows } from '@data/simulator/legal-actions';
import { CardSlot, GameEvent, GameState, ZoneName } from '@data/simulator/simulator.model';
import { BoardAnimations } from './board-animations';
import { BoardChoreography } from './board-choreography';
import { fieldCard, fieldSprite, handCard, handPlace, pile } from './board-dom';
import { CardFlyer } from './card-flyer';
import { CardMotions } from './card-motions';
import { CreatureMoments, creatureMomentOf } from './creature-moments';
import { poseOf } from './card-pose';
import { Seen, TableMeasure } from './card-seen';
import { LifeFlights } from './life-flights';
import { TimelineCursor } from './timeline-cursor';
import { TIMING, impactWeight, summonTiming } from './timing';
import { TurnDraw } from './turn-draw';
import { SpecialSummonKind, isSpecialSummonKind } from './special-summon-fx';

/** A move of a card from pile to pile in this update, from the timeline, with the turn it plays in. */
interface Hop {
  from: ZoneName;
  to: ZoneName;
  /** Moves of one update play in turns, in the order they happened ("coloca 1 carta al tope. Luego: tributa 2"). */
  delay: number;
}

/**
 * Animates where each update moved the cards, comparing it with how the board was drawn before:
 * - a card leaving the field flies to the zone it went to (a destroyed one has already broken where it lay);
 * - a draw flies from the deck to its place in the hand, face up if it is yours;
 * - cards leaving a hand (the mulligan, a tribute, a discard) or going from pile to pile fly there, in the turns they
 *   happened;
 * - a card that joins a creature as a Material or Recurso flies under it;
 * - on the field, a card that changes line flies there in an arc, and a summoned one comes from its hand or pile and
 *   lands with a burst of light (a copy flies over the table; the card's place, its Enlace band and marks stay still);
 * - the life lost by direct damage turns face up on its pile (and waits there while its owner decides to Reforzar).
 * The opening hand is not dealt: the cards kept in the mulligan are already the hand, only the ones drawn to replace
 * those sent to the bottom fly.
 */
@Component({
  selector: 'eras-card-flights',
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardFlightsComponent {
  private readonly game = inject(GameStore);
  private readonly document = inject(DOCUMENT);
  private readonly animations = inject(BoardAnimations);
  private readonly choreography = inject(BoardChoreography);
  private readonly measure = new TableMeasure(this.document);
  private readonly flyer = new CardFlyer(this.document, this.animations, this.measure, {
    now: () => this.game.state(),
    before: () => this.previous,
    deferring: () => this.deferring,
  });
  private readonly motions = new CardMotions(this.document, this.animations, this.measure, (fn) => this.run(fn));
  private readonly lives = new LifeFlights(this.document, this.measure, this.flyer);
  private readonly turnDraw = new TurnDraw(this.document, this.animations, this.measure, this.flyer, () => this.game.ending());
  private readonly app = inject(ApplicationRef);
  private readonly timeline = new TimelineCursor();
  private readonly cards = inject(CardsStore);
  private readonly creatures = new CreatureMoments(this.document, this.app, inject(EnvironmentInjector));

  /** Where each field card was drawn last time: it flies from there when it leaves the field. */
  private seen = new Map<string, Seen>();
  /** Where each card of a hand was drawn last time: a summon leaves from there. */
  private handSeen = new Map<string, Seen>();
  /** The pile each card was in last time ("<owner>:<zone>"): a card summoned from it leaves from that pile. */
  private pileOf = new Map<string, string>();
  /** The state shown before this update: what each pile showed on top until now. */
  private previous: GameState | null = null;
  /** The cards in each deck last time; null until the first state (joining a game does not draw). */
  private deckIds: Set<string> | null = null;
  /** The Materiales and Recursos of each field card last time, to fly the new ones under it. */
  private attached = new Set<string>();
  /**
   * Something started playing with this update (a chain link shown, a resolution): what the update did waits for it,
   * the cards held where they were until then.
   */
  private deferring = false;
  /** The pile-to-pile moves of this update, by card, in order. */
  private hops = new Map<string, Hop[]>();
  /**
   * The pile each card of this update's moves left first, by the timeline: a card of a deck is sent as a back with an
   * id of its own (StateMask), so the pile it was in is only known from the move.
   */
  private origins = new Map<string, ZoneName>();
  /** Each player still choosing their mulligan: the five cards shown to them (the top of their deck). */
  private mulliganTop = new Map<string, Set<string>>();
  /** Cards that do not fly in this update: what a mulligan settled (the hand kept, the starter, the lives). */
  private settled = new Set<string>();

  /** Runs an animation now, or once what plays ends. */
  private run(fn: () => void): void {
    if (this.deferring) this.animations.whenIdle(fn);
    else fn();
  }

  private me(): string | undefined {
    return this.game.myState()?.userId;
  }

  constructor() {
    // Before an update is shown, on the table as it still is: a destroyed card breaks where it lies, the life lost
    // turns face up on its pile
    this.choreography.register({
      shatter: (id) => this.shatterNow(id),
      showLife: (owner, lifeId, next) => this.lives.show(owner, lifeId, next, this.game.state()),
    });
    // The game ended with your turn's draw still to take: the result does not wait for it
    effect(() => {
      if (this.game.ending()) untracked(() => this.turnDraw.giveUp());
    });
    afterRenderEffect({
      read: () => {
        const state = this.game.state();
        if (!state) return;
        this.lives.park(state);
        // A jump through time: nothing flies, the cards are just where they are now
        if (this.game.jumped()) {
          this.animations.toTake.set(new Set());
          this.seen = this.measure.field(state);
          this.handSeen = this.measure.hands(state);
          this.deckIds = new Set(Object.values(state.players ?? {}).flatMap((p) => p.deck.map((c) => c.instanceId)));
          this.timeline.skip(state);
          this.motions.releaseAll();
          return;
        }
        this.deferring = !this.animations.idle();
        this.settled = this.mulliganSettled(state);
        const onField = new Set(Object.values(state.players ?? {}).flatMap((p) => p.field.map((c) => c.instanceId)));
        this.hops = this.hopsNow(state);
        this.origins = this.originsNow(state);
        this.fieldLeaves(state, onField);
        this.lives.unpark(state, this.me());
        this.handLeaves(state, onField);
        this.pileMoves(state);
        this.attachments(state);
        // A card drawn with a summon (an effect's) is drawn once the summon has landed
        this.preloadCreatures(state);
        if (this.fieldMoves(state)) this.deferring = true;
        this.handSlides(state);
        this.seen = this.measure.field(state);
        this.handSeen = this.measure.hands(state);
        this.pileOf = new Map(
          Object.values(state.players ?? {}).flatMap((p) => PILES.flatMap((z) => (p[z] as CardSlot[]).map((c) => [c.instanceId, `${p.userId}:${z}`] as const))),
        );
        this.draws(state);
        this.mulliganTop = new Map(
          Object.values(state.players ?? {})
            .filter((p) => state.status === 'MULLIGAN' && !p.hand.length)
            .map((p) => [p.userId, new Set(p.deck.slice(0, 5).map((c) => c.instanceId))]),
        );
        this.previous = state;
      },
    });
  }

  /** Cards that left the field fly to their zone (a destroyed one has already broken where it lay: BoardChoreography). */
  private fieldLeaves(state: GameState, onField: Set<string>): void {
    for (const [id, from] of this.seen) {
      if (onField.has(id) || this.settled.has(id)) continue;
      const to = this.measure.destination(state, id, this.me());
      // A destroyed card waiting where it broke: its flight takes over from it
      this.motions.release(id);
      if (to) this.flyer.fly(from, to.element, to.faceDown);
    }
  }

  /**
   * A player who confirmed their mulligan in this update: the cards they kept, their starter joining the hand and
   * their lives just appear. Only the cards drawn to replace those sent to the bottom are drawn from the deck.
   */
  private mulliganSettled(state: GameState): Set<string> {
    const settled = new Set<string>();
    for (const p of Object.values(state.players ?? {})) {
      const top = this.mulliganTop.get(p.userId);
      if (!top || !p.hand.length) continue;
      const replaced = (c: CardSlot) => !top.has(c.instanceId) && !!this.deckIds?.has(c.instanceId);
      p.hand.filter((c) => !replaced(c)).forEach((c) => settled.add(c.instanceId));
      p.lifeStack.forEach((c) => settled.add(c.instanceId));
    }
    // The starters set aside join the hands once both kept theirs: they just appear there
    for (const p of Object.values(this.previous?.players ?? {})) if (p.starterAside) settled.add(p.starterAside.instanceId);
    return settled;
  }

  /**
   * Cards drawn fly from the deck to their place in the hand: those that were in the deck last time, those of a new DRAW
   * event (an effect that looked at the top cards took them out of the deck before drawing), and those new in a hand that
   * were nowhere before (a deck's cards reach the board as backs with ids of their own: the turn's draw has no event).
   * Your own draw at the start of your turn waits for you to take it from your deck (TurnDraw).
   */
  private draws(state: GameState): void {
    const before = this.deckIds;
    const players = Object.values(state.players ?? {});
    this.deckIds = new Set(players.flatMap((p) => p.deck.map((c) => c.instanceId)));
    const events = this.timeline.fresh(state);
    if (!before) return;
    const drawnByEvent = new Set(events.filter((e) => e.type === 'DRAW' && e.cardInstanceId).map((e) => e.cardInstanceId));
    const known = this.previous ? cardIds(this.previous) : null;
    const me = this.me();
    const myTurnStarted = !!me && state.currentTurnUserId === me && this.previous?.currentTurnUserId !== me && !this.game.sideByBot();
    for (const p of players) {
      const deck = pile(this.document, p.userId, 'deck');
      if (!deck) continue;
      const fromDeck = (id: string) => before.has(id) || drawnByEvent.has(id) || (!!known && !known.has(id));
      const drawn = p.hand.filter((c) => fromDeck(c.instanceId) && !this.settled.has(c.instanceId));
      if (p.userId === me && myTurnStarted && drawn.length && !this.animations.still()) {
        const ids = drawn.map((c) => c.instanceId);
        // Out of the hand before it is painted: room for them would tell what they are (a sorted hand)
        this.animations.toTake.set(new Set(ids));
        this.turnDraw.play(deck, drawn.map((c) => ({ id: c.instanceId, imageUrl: c.imageUrl })), () => this.takeIn(ids));
        continue;
      }
      drawn.forEach((c, i) => {
        const card = handCard(this.document, c.instanceId);
        const target = card ?? pile(this.document, p.userId, 'hand');
        if (!target) return;
        // It leaves from the deck's top card, at its size (the empty pile when it was the last one)
        const from = this.measure.pileTop(deck, c.imageUrl);
        const faceUp = p.userId === me && !c.faceDown;
        // Over its place in the hand (which makes room for it meanwhile), then set down into it
        this.flyer.fly(from, target, !faceUp, {
          fromBack: true,
          delay: i * TIMING.drawStagger,
          duration: card ? TIMING.draw + TIMING.drawHold + TIMING.drawDown : TIMING.draw,
          hide: card,
          settle: card ? { hold: TIMING.drawHold, down: TIMING.drawDown } : undefined,
        });
      });
    }
  }

  /**
   * The moves from pile to pile of this update (its new timeline events), by card. They play in turns, in the order they
   * happened: a run of moves alike (the same kind, from and to the same zones, as the 2 cards of "tributa 2") is one turn,
   * its cards leaving one after another.
   */
  private hopsNow(state: GameState): Map<string, Hop[]> {
    const piles = new Set<string>(PILES);
    const events = this.timeline
      .peek(state)
      .filter((e): e is GameEvent & { cardInstanceId: string; fromZone: ZoneName; toZone: ZoneName } =>
        !!e.cardInstanceId && piles.has(e.fromZone ?? '') && piles.has(e.toZone ?? '') && e.fromZone !== e.toZone)
      .sort((a, b) => a.seq - b.seq);
    const hops = new Map<string, Hop[]>();
    // A run's cards leave one after another (as a draw's), so each one is seen; the next run starts once its last has landed
    let start = -TIMING.flight;
    let at = 0;
    let index = 0;
    let last = '';
    for (const e of events) {
      const key = `${e.type}|${e.playerId}|${e.fromZone}|${e.toZone}`;
      if (key !== last) {
        start = (last ? at : start) + TIMING.flight;
        index = 0;
      }
      last = key;
      at = start + index++ * TIMING.drawStagger;
      hops.set(e.cardInstanceId, [...(hops.get(e.cardInstanceId) ?? []), { from: e.fromZone, to: e.toZone, delay: at }]);
    }
    return hops;
  }

  /** The first pile each card of this update's new timeline events left (to a pile, the field or under a creature). */
  private originsNow(state: GameState): Map<string, ZoneName> {
    const piles = new Set<string>(PILES);
    const origins = new Map<string, ZoneName>();
    for (const e of [...this.timeline.peek(state)].sort((a, b) => a.seq - b.seq)) {
      if (e.cardInstanceId && piles.has(e.fromZone ?? '') && !origins.has(e.cardInstanceId)) origins.set(e.cardInstanceId, e.fromZone as ZoneName);
    }
    return origins;
  }

  /** The pile a card was in before this update ("<owner>:<zone>"): as drawn, else (a card of a deck) as its move says. */
  private pileBefore(id: string, owner: string): string | undefined {
    const zone = this.origins.get(id);
    return this.pileOf.get(id) ?? (zone ? `${owner}:${zone}` : undefined);
  }

  /**
   * Cards that left a hand for a pile (the mulligan, a tribute, a discard) fly from where they were in it. One that went
   * through another pile first ("colócala al tope de tu mazo", then tributed from there) stops there on its way.
   */
  private handLeaves(state: GameState, onField: Set<string>): void {
    if (!this.handSeen.size) return;
    const players = Object.values(state.players ?? {});
    const inHand = new Set(players.flatMap((p) => p.hand.map((c) => c.instanceId)));
    for (const [id, from] of this.handSeen) {
      if (inHand.has(id) || onField.has(id) || this.lives.flown.has(id) || this.lives.isParked(id)) continue;
      const to = this.measure.destination(state, id, this.me());
      this.motions.release(id);
      if (!to) continue;
      const hops = this.hops.get(id) ?? [];
      const owner = players.find((p) => PILES.some((z) => (p[z] as CardSlot[]).some((c) => c.instanceId === id)))?.userId;
      if (hops.length < 2 || hops[0].from !== 'hand' || !owner) {
        this.flyer.fly(from, to.element, to.faceDown, { delay: hops.at(-1)?.delay ?? 0 });
        continue;
      }
      let at: Seen = from;
      hops.forEach((hop, i) => {
        const last = i === hops.length - 1;
        const target = last ? to.element : pile(this.document, owner, hop.to);
        if (!target) return;
        const downThere = last ? to.faceDown : hop.to === 'deck' || hop.to === 'lifeStack';
        this.flyer.fly(at, target, downThere, { delay: hop.delay, fromBack: i > 0 && (hop.from === 'deck' || hop.from === 'lifeStack') });
        at = { ...(this.measure.pile(`${owner}:${hop.to}`) ?? at), imageUrl: at.imageUrl };
      });
    }
  }

  /**
   * Cards that went from one pile to another (a life healed from the deck, a card of the Tributos to the hand) fly
   * from pile to pile. A draw (deck to hand) has its own flight.
   */
  private pileMoves(state: GameState): void {
    if (!this.pileOf.size) return;
    for (const p of Object.values(state.players ?? {})) {
      for (const zone of PILES) {
        for (const c of p[zone] as CardSlot[]) {
          const was = this.pileBefore(c.instanceId, p.userId);
          const now = `${p.userId}:${zone}`;
          if (!was || was === now || was.endsWith(':hand') || this.settled.has(c.instanceId) || this.lives.isParked(c.instanceId)) continue;
          if (zone === 'hand' && was.endsWith(':deck')) continue;
          const from = this.measure.pile(was);
          const to = this.measure.destination(state, c.instanceId, this.me());
          const delay = this.hops.get(c.instanceId)?.at(-1)?.delay ?? 0;
          // A life shown face up on its pile (direct damage) leaves face up
          const revealed = this.choreography.revealedLives.delete(c.instanceId);
          const fromBack = was.endsWith(':deck') || (was.endsWith(':lifeStack') && !revealed);
          if (from && to) this.flyer.fly({ ...from, imageUrl: c.imageUrl }, to.element, to.faceDown, { fromBack, delay });
        }
      }
    }
  }

  /** A card that joins a creature as a Material or Recurso flies under it, from wherever it was. */
  private attachments(state: GameState): void {
    const now = new Set<string>();
    for (const p of Object.values(state.players ?? {})) {
      for (const host of p.field) {
        const target = fieldCard(this.document, host.instanceId);
        for (const a of [...host.materials, ...host.resources]) {
          now.add(a.instanceId);
          if (this.attached.has(a.instanceId) || !target || (!this.seen.size && !this.handSeen.size)) continue;
          const from = this.handSeen.get(a.instanceId) ?? this.seen.get(a.instanceId) ?? this.measure.pile(this.pileBefore(a.instanceId, p.userId));
          if (from) this.flyer.fly({ ...from, imageUrl: a.imageUrl }, target, !!a.faceDown, { duration: TIMING.flight, under: true });
        }
      }
    }
    this.attached = now;
  }

  /**
   * Field cards that changed line fly there in an arc; those new on the field (summoned) come from the hand or
   * the pile they were in, and light up as they land. A copy flies over the table while the card's sprite waits hidden
   * in its place (the place itself, its Enlace band and marks, never move). Only once there is a previous drawing to
   * compare with. True when a card was summoned.
   */
  private fieldMoves(state: GameState): boolean {
    if (!this.seen.size && !this.handSeen.size) return false;
    let summoned = false;
    const me = this.me();
    // Special summons of this update, by card: each has its own animation
    const specials = new Map<string, SpecialSummonKind>();
    for (const e of this.timeline.peek(state)) {
      const kind = e.data?.['summonType'];
      if (e.type === 'SPECIAL_SUMMON' && e.cardInstanceId && isSpecialSummonKind(kind)) specials.set(e.cardInstanceId, kind);
    }
    for (const p of Object.values(state.players ?? {})) {
      const front = new Set(fieldRows(p.field).front.map((c) => c.instanceId));
      for (const c of p.field) {
        const sprite = fieldSprite(this.document, c.instanceId);
        const card = sprite?.querySelector<HTMLElement>('eras-game-card');
        if (!sprite || !card) continue;
        const was = this.seen.get(c.instanceId);
        if (was) {
          if (was.front !== front.has(c.instanceId)) this.glide(sprite, card, c, was, TIMING.move);
          continue;
        }
        // New on the field: from its place in the hand, else from the pile it was in. Where it lands is measured
        // before it starts to travel (once it moves, its box is where it comes from)
        const landing = card.getBoundingClientRect();
        // A revealed life played onto the field comes from the top of the lives, where it waited (the rules play it from
        // the lives, though the engine kept it in the hand while asking)
        const from =
          this.lives.fieldFrom(c.instanceId) ??
          this.lifePlayed(c, p.userId) ??
          this.handSeen.get(c.instanceId) ??
          this.fromPile(c, this.pileBefore(c.instanceId, p.userId));
        // The stronger, the longer it hangs over its place and the harder it lands
        const weight = impactWeight(displayStrength(c));
        const { hang, duration } = summonTiming(weight);
        const special = specials.get(c.instanceId) ?? null;
        const land = (now: boolean) => {
          if (from) this.glide(sprite, card, c, from, duration, hang, now);
          this.motions.burst(card, landing, p.userId === me, from ? duration : 0, weight, special, now);
        };
        // A full-art creature first shows itself big, over its own stage; then its card lands (a special summon's own
        // light after that). The board waits for it all
        const moment = this.animations.still() ? null : creatureMomentOf(this.catalogCard(c.cardId));
        if (moment) {
          sprite.style.visibility = 'hidden';
          const release = this.animations.begin();
          void this.creatures.play(moment).then(() => {
            sprite.style.visibility = '';
            land(true);
            this.animations.hold(duration + 200);
            release();
          });
        } else land(false);
        summoned = true;
      }
    }
    return summoned;
  }

  /**
   * A hand that changed (a card came in or left, or its order did): the cards that stay slide from where they were to
   * their new places, so the hand opens room for a card coming in and closes the gap of one leaving. Only when it
   * changed: a hand turned sideways by its player keeps still.
   */
  private handSlides(state: GameState): void {
    // The table turned round (a test room shows the side whose turn it is): the hands changed sides, nothing slides
    const me = this.me();
    const turned = this.slidFor !== me;
    this.slidFor = me;
    if (this.animations.still() || !this.previous || turned) return;
    const turnDraw = this.turnDrawStarts(state);
    const half = (this.document.defaultView?.innerHeight ?? 0) / 2;
    for (const p of Object.values(state.players ?? {})) {
      const was = this.previous.players?.[p.userId]?.hand.map((c) => c.instanceId).join(',');
      // Your turn's draw waits for you to take it: your hand stays as it is until then (takeIn)
      if (turnDraw && p.userId === me) continue;
      if (was === undefined || was === p.hand.map((c) => c.instanceId).join(',')) continue;
      for (const c of p.hand) {
        this.slideFrom(c.instanceId, this.handSeen.get(c.instanceId), half);
      }
    }
  }

  /** A card of a hand slides from where it was drawn (`from`) to its place. */
  private slideFrom(id: string, from: Seen | undefined, half: number): void {
    const place = handPlace(this.document, id);
    const card = place?.querySelector('eras-game-card');
    if (!from || !place || !card) return;
    const r = card.getBoundingClientRect();
    const dx = from.x - (r.left + r.width / 2);
    const dy = from.y - (r.top + r.height / 2);
    // A card that was on the other side of the table (it changed sides) just appears there
    if ((Math.abs(dx) < 1 && Math.abs(dy) < 1) || Math.abs(dy) > half) return;
    place.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: TIMING.slide, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' });
  }

  /** Whose side of the table the hands were seen from last time (a test room turns it round with the turn). */
  private slidFor: string | undefined;

  /**
   * You took your turn's draw: your hand shows its cards now, the others sliding to make room for them. The place of
   * each card taken (null when it is no longer in the hand).
   */
  private takeIn(ids: string[]): (HTMLElement | null)[] {
    const state = this.game.state();
    const before = state ? this.measure.hands(state) : new Map<string, Seen>();
    this.animations.toTake.set(new Set());
    // Drawn at once: their places are where they fly to
    this.app.tick();
    const half = (this.document.defaultView?.innerHeight ?? 0) / 2;
    const me = this.me();
    const hand = me ? (state?.players?.[me]?.hand ?? []) : [];
    if (!this.animations.still()) hand.forEach((c) => this.slideFrom(c.instanceId, before.get(c.instanceId), half));
    if (state) this.handSeen = this.measure.hands(state);
    return ids.map((id) => handCard(this.document, id));
  }

  /** This update starts your turn and its draw will wait for you to take it (TurnDraw). */
  private turnDrawStarts(state: GameState): boolean {
    const me = this.me();
    return !!me && state.currentTurnUserId === me && this.previous?.currentTurnUserId !== me && !this.game.sideByBot() && !this.animations.still();
  }

  /** A revealed life just played (the last choice was to play it): from the top of its owner's lives, face up. */
  private lifePlayed(card: CardSlot, owner: string): Seen | null {
    const asked = this.previous?.prompt;
    if (asked?.purpose !== 'LIFE_PLAY' || asked.subjectId !== card.instanceId) return null;
    const top = this.measure.pile(`${owner}:lifeStack`);
    return top ? { ...top, imageUrl: card.imageUrl ?? top.imageUrl } : null;
  }

  /**
   * Where a card left a pile from: the pile's top, with the card's face when it lay face up there (the Tributos, the
   * Descarte), so it does not turn over on its way; a face-down card (the deck's, a life's) leaves showing its back.
   */
  private fromPile(card: CardSlot, key: string | undefined): Seen | null {
    const from = this.measure.pile(key);
    if (!from || !key) return from;
    const [owner, zone] = key.split(':') as [string, ZoneName];
    const was = (this.previous?.players?.[owner]?.[zone] as CardSlot[] | undefined)?.find((x) => x.instanceId === card.instanceId);
    return was && !was.faceDown ? { ...from, imageUrl: card.imageUrl } : from;
  }

  /**
   * A copy of a field card flies from where it was to its place (`card`, its sprite `sprite` hidden until it lands);
   * summoned (`hang`: how long it hangs over it), it slams onto it.
   */
  private catalogCard(cardId: string) {
    return this.cards.cards().find((x) => x.id === cardId);
  }

  /** The creatures of the cards in the hands (any may be summoned next) are fetched ahead. */
  private preloadCreatures(state: GameState): void {
    if (this.animations.still()) return;
    const ids = new Set(Object.values(state.players ?? {}).flatMap((p) => p.hand.map((c) => c.cardId)));
    const urls: string[] = [];
    for (const id of ids) {
      const url = id ? cardCreatureUrl(this.catalogCard(id)?.meta) : null;
      if (url) urls.push(url);
    }
    this.creatures.preload(urls);
  }

  private glide(sprite: HTMLElement, card: HTMLElement, slot: CardSlot, from: Seen, duration: number, hang?: number, now = false): void {
    if (this.animations.still()) return;
    const to = card.getBoundingClientRect();
    if (Math.abs(from.x - (to.left + to.width / 2)) < 2 && Math.abs(from.y - (to.top + to.height / 2)) < 2) return;
    // A face-down card in a hand (the rival's) turns over as it flies, when it lands face up
    const imageUrl = slot.faceDown ? null : (slot.imageUrl ?? from.imageUrl);
    this.flyer.fly({ ...from, imageUrl }, card, !!slot.faceDown, {
      fromBack: !from.imageUrl && !!imageUrl,
      duration,
      hide: sprite,
      slam: hang === undefined ? undefined : { hang },
      now,
    });
  }

  /**
   * A card destroyed, before its update is shown: it breaks where it lies (the field, a hand or the top of its pile)
   * and its broken copy stays there, in its place, until the update flies it to its zone; done when the blow is over.
   */
  private shatterNow(id: string): Promise<void> {
    const from = this.seen.get(id) ?? this.handSeen.get(id) ?? (this.pileOf.has(id) ? this.measure.pile(this.pileOf.get(id)) : null);
    if (!from || this.animations.still()) return Promise.resolve();
    // The sprite of a field card (its place, its Enlace band and marks, stay as they are), else its place in the hand
    const real = fieldSprite(this.document, id) ?? handPlace(this.document, id);
    // As drawn now: a blocker exhausted with its block breaks turned
    const tapped = from.tapped || !!real?.querySelector('eras-game-card.tapped');
    this.motions.shatter({ ...from, tapped, imageUrl: from.imageUrl ?? findSlot(this.game.state(), id)?.imageUrl ?? null }, id);
    // It flies to its zone from how it lies now (turned, if exhausted with its block)
    const drawn = real?.querySelector<HTMLElement>('eras-game-card');
    if (drawn && this.seen.has(id)) this.seen.set(id, { ...from, tapped, pose: poseOf(drawn) });
    if (real) real.style.visibility = 'hidden';
    return new Promise((done) => setTimeout(done, TIMING.shatter));
  }
}

/** Every card of the state: on a field (with its Materiales and Recursos), in a hand or a pile. */
function cardIds(state: GameState): Set<string> {
  const ids = new Set<string>();
  for (const p of Object.values(state.players ?? {})) {
    for (const c of p.field) [c, ...c.materials, ...c.resources].forEach((a) => ids.add(a.instanceId));
    for (const z of PILES) (p[z] as CardSlot[]).forEach((c) => ids.add(c.instanceId));
  }
  return ids;
}
