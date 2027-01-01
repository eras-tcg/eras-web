import { Injectable, computed, signal } from '@angular/core';
import { persistedFlag } from '@core/storage/persisted-flag';
import { persistedNumber } from '@core/storage/persisted-number';

/** A phone in landscape (as the board's styles ask for it). */
const PHONE = '(orientation: landscape) and (max-height: 30rem)';

/** "Mesa en perspectiva" at the end of its slider: how far the table leans back, in degrees. */
const TABLE_TILT_MAX = 24;

/**
 * The table's preferences, remembered on the device and with the account (PreferenceSync), and the sidebar's own state.
 * One for the whole app: the game's preferences dialog and the profile set the same ones.
 */
@Injectable({ providedIn: 'root' })
export class BoardPreferences {
  /** "Animaciones" off: the table changes at once (BoardAnimations reads it). */
  readonly animationsOff = persistedFlag('eras-sim-animations-off');
  /** "Velocidad de las animaciones": a step of ANIMATION_SPEEDS (timing.ts), ×0,5 (0) to ×2 (4); normal ×1 (2). */
  readonly animationSpeed = persistedNumber('eras-sim-animation-speed', 2, 0, 4);
  /** "Brillo de las cartas" off: the table's cards without their still glossy coat and gold metal (lighter). */
  readonly shineOff = persistedFlag('eras-sim-shine-off');
  /** "Zonas espejadas": the rival's lives and gems swap with their piles. */
  readonly mirrored = persistedFlag('eras-sim-mirrored');
  /** How much the table's zones show: 0 all (filled and outlined), 1 only their outlines, 2 only the line between the field's lines. */
  readonly zoneLook = persistedNumber('eras-sim-zones', 0, 0, 2);
  readonly zoneLookNames = ['total', 'suave', 'nula'];
  /** "Estilo de la mesa": 0 limpio (plain surfaces), 1 arcano (dark stone, engraved zones, gold, cut gems). */
  readonly tableStyle = persistedNumber('eras-sim-style', 1, 0, 1);
  readonly tableStyleNames = ['limpio', 'arcano'];
  readonly arcane = computed(() => this.tableStyle() === 1);
  /** "Mano recta": the hands in a row instead of a fan. */
  readonly straightHand = persistedFlag('eras-sim-straight-hand');
  /** "Ordenar la mano": your hand always creatures, then structures, then utilities (hand-order). */
  readonly sortedHand = persistedFlag('eras-sim-sorted-hand', true);
  /** "Altura de la mano": how much higher your hand stands over the table's edge, from low (0) to high (1). */
  readonly handLift = persistedNumber('eras-sim-hand-lift', 0.4, 0, 1);
  /**
   * "Mesa en perspectiva": leaning back as seen from your seat (not on phones) at TABLE_TILT_MAX, or flat. Stored as 1 or
   * 0 (a value between, kept from the old slider, counts as leaning).
   */
  readonly tilt = persistedNumber('eras-sim-tilt', 0, 0, 1);
  readonly tilted = computed(() => this.tilt() > 0);
  readonly tiltAngle = computed(() => `${this.tilted() ? TABLE_TILT_MAX : 0}deg`);
  /** The latest actions shown as notices over the table (top left). */
  // Hidden by default (a new key: the old one was stored as shown for everyone who had played)
  readonly noticesOff = persistedFlag('eras-sim-notices-hidden', true);

  /** The options sidebar: expanded (names beside the icons), or dynamic (it expands while the pointer is on it). */
  readonly sidebarExpanded = persistedFlag('eras-sim-sidebar-expanded');
  readonly sidebarDynamic = persistedFlag('eras-sim-sidebar-dynamic');
  readonly sidebarHover = signal(false);
  /** On a phone it only opens with its button (there is no pointer to rest on it). */
  private readonly phone = signal(false);
  readonly sidebarByHover = computed(() => this.sidebarDynamic() && !this.phone());
  readonly sidebarOpen = computed(() => (this.sidebarByHover() ? this.sidebarHover() : this.sidebarExpanded()));

  constructor() {
    const phone = typeof window === 'undefined' ? null : window.matchMedia?.(PHONE);
    if (!phone) return;
    this.phone.set(phone.matches);
    phone.addEventListener?.('change', (e) => this.phone.set(e.matches));
  }

  toggleSidebar(): void {
    this.sidebarExpanded.update((on) => !on);
    // Collapsing it by hand leaves it collapsed until hovered again
    if (!this.sidebarExpanded()) this.sidebarHover.set(false);
  }
}
