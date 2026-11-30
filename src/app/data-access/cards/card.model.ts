export const CARD_COLORS = ['B', 'G', 'P', 'R', 'W'] as const;
export type CardColor = (typeof CARD_COLORS)[number];

export const CARD_RARITIES = ['C', 'UC', 'R', 'SR', 'SEC'] as const;

/** Card image record, GET /api/drive/cards/db (snake_case comes from the backend). */
export interface DriveCard {
  id: string;
  name: string | null;
  edition: string;
  sub_edition: string | null;
  number: number | null;
  color_identity: string | null;
  image_url: string | null;
  time_stamp: string | null;
  file_name?: string;
}

export interface EffectBlock {
  activationCondition?: string | null;
  cost?: string | null;
  resolution?: string | null;
}

export interface CardEffect {
  instance?: string | null;
  ussageLimit?: string | null;
  effectBlocks?: EffectBlock[] | null;
  kind?: string | null;
  tags?: string[] | null;
}

export interface KeywordEffect {
  keyword: string | null;
  number?: string | number | null;
}

/** Card metadata, GET /api/cards/search */
export interface CardMeta {
  id: string;
  cardName?: string | null;
  cardType?: string | null;
  strength?: number | null;
  cost?: number | null;
  level?: number | null;
  starter?: boolean | null;
  cardClasses?: string[] | null;
  edition?: string | null;
  subEdition?: string | null;
  colorIdentity?: string | null;
  cardNumber?: number | null;
  regulation?: string | null;
  effects?: CardEffect[] | null;
  inheritEffects?: CardEffect[] | null;
  keywordEffects?: KeywordEffect[] | null;
  inheritKeywordEffects?: KeywordEffect[] | null;
  /** Criatura Enlace: the link effect it gives the neighbours it points to. */
  formationEffects?: CardEffect[] | null;
  formationKeywordEffects?: KeywordEffect[] | null;
  /** Criatura Enlace: the category and its printed arrows ("left", "right"). */
  enlace?: boolean | null;
  arrows?: string[] | null;
  specialCost?: number | null;
  specialSummonKind?: string | null;
  requirement?: string | null;
  rarity?: string | null;
  colors?: string[] | null;
  /**
   * The card's alternative arts, very rare versions of it a pack may give (in any finish). Only pictures of the same
   * card: they have no image record of their own, so no list or search shows them as other cards.
   */
  altArts?: AltArt[] | null;
  /** How the card editor draws it (frame, gold border, inherit frame, art framing); null before the editor. */
  design?: Record<string, unknown> | null;
  /** Its illustration alone, served by the cards' API (`/api/cards/{id}/art`); null without one. */
  artKey?: string | null;
  artType?: string | null;
  /** The finished card drawn by the editor (a cache): its key in R2; null until saved there. */
  renderKey?: string | null;
  /** Where the card shines, drawn with its render (gloss on top, gold below): its key in R2. */
  shineKey?: string | null;
  /** Its creature cut out of the illustration (a PNG), shown big when it is summoned: its key in R2. */
  creatureKey?: string | null;
  /** The public addresses of those three (straight from R2, composed by the backend; read-only). */
  renderUrl?: string | null;
  shineUrl?: string | null;
  creatureUrl?: string | null;
  /** In a structure deck (ST…): how many copies of this card the deck brings. */
  deckCopies?: number | null;
}

/**
 * One alternative art of a card: its picture, its name as a custom rarity (null: "Alternativo N") and its own odds
 * per pulled copy (null: the shop's, ShopOdds.alt).
 */
export interface AltArt {
  id: string;
  url: string;
  odds?: number | null;
  name?: string | null;
}

/** Reference data, GET /api/cards/ref */
export interface CardRefData {
  classes?: string[];
  instances?: string[];
  kinds?: string[];
  tags?: string[];
  /** Default effect kind for each instance (pre-fills the kind when an instance is chosen). */
  instanceKinds?: Record<string, string | null | undefined>;
  keywordEffects?: Record<string, KeywordEffectRef | undefined>;
}

/** A keyword in the reference data: its effect, and the text the backend derives from it. */
export interface KeywordEffectRef {
  keyword?: string;
  effect?: CardEffect | null;
  displayText?: string | null;
  /** Legacy keywords stored before effects existed. */
  description?: string | null;
  parameter?: string | null;
}

/** List fields of the reference data editable as plain values. */
export type RefListField = 'classes' | 'instances' | 'kinds' | 'tags';

export const USAGE_LIMITS = [
  'once per turn',
  'once per turn between copies',
  'twice per turn',
  'twice per turn between copies',
  'ultimate effect',
] as const;
export const USAGE_LIMIT_LABELS: Record<string, string> = {
  'once per turn': 'Una vez por turno',
  'once per turn between copies': 'Una vez por turno entre copias',
  'twice per turn': 'Dos veces por turno',
  'twice per turn between copies': 'Dos veces por turno entre copias',
  'ultimate effect': 'Efecto definitivo',
};

/** A card image joined with its metadata (null when it has none yet). */
export interface CatalogCard extends DriveCard {
  meta: CardMeta | null;
}

export const CARD_TYPE_LABELS: Record<string, string> = {
  creature: 'Criatura',
  utility: 'Utilidad',
  structure: 'Estructura',
};

export const SPECIAL_SUMMON_LABELS: Record<string, string> = {
  materialization: 'Materialización',
  promotion: 'Ascenso',
  ritual: 'Ritual',
  evolution: 'Evolución',
};

export const COLOR_LABELS: Record<string, string> = {
  B: 'Azul',
  G: 'Verde',
  P: 'Violeta',
  R: 'Rojo',
  W: 'Blanco',
};
