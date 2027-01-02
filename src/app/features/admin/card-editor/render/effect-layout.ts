import { CardEffect, KeywordEffect, KeywordEffectRef } from '@data/cards/card.model';
import { BuiltCard, EffectSlot, Measure } from './card-build';
import { Bevel, PieceStyle, PieceTable } from './spec.model';
import { SvgRenderer, svgEl } from './svg-render';
import { betweenCopiesMark } from '../effect-text';

/**
 * Effect text sizes tried in order until the text fits its box (points at 300 dpi). The last ones are a last resort for
 * a long text: smaller still, rather than over the box's edge.
 */
export const EFFECT_SIZES = [7, 6.5, 6, 5.5, 5, 4.6, 4.2, 3.8];
export const ptToPx = (pt: number) => (pt * 300) / 72;
const FONT = '"ERAS Arial"';
export const effectFont = (px: number, italic = false) =>
  `${italic ? 'italic ' : ''}700 ${px}px ${FONT}`;

export type PieceKind = 'timing' | 'condition' | 'keyword';
export type Token =
  | { t: 'word'; text: string; italic: boolean; glue?: boolean }
  | { t: 'space' }
  | { t: 'break' }
  | { t: 'ultimate' }
  | { t: 'ultimateEnd' }
  | { t: 'piece'; kind: PieceKind; label: string; style?: string };

const USAGE: Record<string, { piece?: string; style?: string; after?: string; ultimate?: boolean }> = {
  'once per turn': { piece: 'una vez por turno' },
  // Between copies the piece is the yellow one (SIMBOLOS' EXTRAS), the plain one is white
  'once per turn between copies': { piece: 'una vez por turno', style: 'una vez por turno entre copias', after: 'entre copias' },
  'twice per turn': { piece: 'dos veces por turno' },
  'twice per turn between copies': { piece: 'dos veces por turno', style: 'dos veces por turno entre copias', after: 'entre copias' },
  'ultimate effect': { ultimate: true },
};

/** Lowercase ASCII key of a label ("En Invocación" → "en invocacion"). */
export const pieceKey = (s: string) =>
  (s || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const fill = (text: string, value: string | number | null | undefined) =>
  value == null || value === ''
    ? // Without a value the bound goes away: "elige 1 enemigo nivel {nivel} o menor" reads "elige 1 enemigo"
      text.replace(/\s+\S+\s+\{[^}]+\}\s+o\s+(menor|mayor)/g, '')
    : // "{n} veces" with 1 reads "1 vez"
      text.replace(/\{[^}]+\}/g, String(value)).replace(/\b1 veces\b/g, '1 vez');

/** Reminder text of a keyword: the reference's display text, or its effect written out. */
export function keywordReminder(
  keyword: string,
  value: string | number | null | undefined,
  ref: Record<string, KeywordEffectRef | undefined>,
): string | null {
  const entry = ref[keyword] ?? ref[keyword.replace(/\{[^}]+\}/, '').trim()];
  if (!entry) return null;
  let text = entry.displayText || entry.description || '';
  if (!text && entry.effect) {
    text = (entry.effect.effectBlocks ?? [])
      .map((b) =>
        `${b.activationCondition ? `${b.activationCondition}: ` : ''}${b.cost ? `${b.cost}; ` : ''}${b.resolution ?? ''}`.trim(),
      )
      .join(' ');
  }
  // The reference text carries the keyword's own heading ("<Todos Los Turnos> [una vez por turno]"): reminders print without it.
  text = text
    .replace(/<[^>]+>\s*/g, '')
    .replace(/\[(una vez por turno|dos veces por turno|efecto definitivo)\]\s*/gi, '')
    .trim();
  return text ? fill(text, value) : null;
}

export class EffectTokens {
  /**
   * The keywords already explained on this card (keyword and value): a keyword explained in an upper box (its own
   * effects) is not explained again in a lower one (its inherited effects). One instance per card.
   */
  private readonly explained = new Set<string>();

  constructor(
    private readonly pieces: PieceTable,
    private readonly ref: Record<string, KeywordEffectRef | undefined>,
  ) {}

  /** The reminder of a keyword the first time the card shows it; null when it has none or it was given already. */
  private reminder(keyword: string, value: string | number | null | undefined): string | null {
    const key = `${keyword.trim().toLowerCase()}|${value ?? ''}`;
    if (this.explained.has(key)) return null;
    const note = keywordReminder(keyword, value, this.ref);
    if (note) this.explained.add(key);
    return note;
  }

  /** The momentos of the symbol sheet as printed ("En Destrucción"), longest first. */
  private get momentos(): string[] {
    return Object.values(this.pieces.timings)
      .map((p) => p.label)
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);
  }

  /** One box: own keywords first, then the effects, one paragraph each. */
  slot(
    effects: readonly CardEffect[] | null | undefined,
    keywords: readonly KeywordEffect[] | null | undefined,
  ): Token[] {
    const paragraphs: Token[][] = [];
    for (const k of keywords ?? []) paragraphs.push(this.keyword(k));
    for (const e of effects ?? []) paragraphs.push(this.effect(e));
    const out: Token[] = [];
    for (const p of paragraphs.filter((p) => p.length)) {
      if (out.length) out.push({ t: 'break' });
      out.push(...p);
    }
    return out;
  }

  keyword(k: KeywordEffect): Token[] {
    const out: Token[] = [];
    if (!k.keyword) return out;
    out.push({ t: 'piece', kind: 'keyword', label: fill(k.keyword, k.number) });
    const note = this.reminder(k.keyword, k.number);
    if (note) {
      out.push({ t: 'space' });
      words(`(${note})`, true, out);
    }
    return out;
  }

  effect(e: CardEffect): Token[] {
    const out: Token[] = [];
    const usage = USAGE[e.ussageLimit ?? ''];
    if (usage?.ultimate) out.push({ t: 'ultimate' });
    // `A>B` are chained momentos, drawn touching (Turno Aliado + En Mano, as in the printed cards); `A><B` are two
    // separate momentos (En Mano, En Tributos), drawn side by side with a space between them.
    const head: Token[] = [];
    const separate = new Set<number>();
    for (const group of (e.instance ?? '').split('><')) {
      const labels = group
        .split('>')
        .map((s) => s.trim())
        .filter(Boolean);
      if (labels.length && head.length) separate.add(head.length);
      for (const label of labels) head.push({ t: 'piece', kind: 'timing', label } as Token);
    }
    if (usage?.piece) head.push({ t: 'piece', kind: 'condition', label: usage.piece, style: usage.style });
    head.forEach((p, i) => {
      const joined = p.t === 'piece' && p.kind === 'timing' && i > 0 && !separate.has(i);
      if (i && !joined) out.push({ t: 'space' });
      out.push(p);
    });
    if (usage?.after) {
      out.push({ t: 'space' });
      // A colon closes the conditions; a comma when another condition follows.
      words(`${usage.after}${betweenCopiesMark(e)}`, false, out);
    }
    for (const b of e.effectBlocks ?? []) {
      const found: { keyword: string; value: string | null; label: string }[] = [];
      const cond = (b.activationCondition ?? '').trim();
      if (cond) {
        if (out.length) out.push({ t: 'space' });
        // A condition from the symbol sheet ("por efecto") is a piece and takes no colon.
        if (this.pieces.conditions[pieceKey(cond)])
          out.push({ t: 'piece', kind: 'condition', label: cond });
        else {
          found.push(...rich(cond, out, this.momentos));
          // "Luego:" already carries its colon
          if (!/[:;,]$/.test(cond)) append(out, ':');
        }
      }
      if (b.cost) {
        out.push({ t: 'space' });
        found.push(...rich(b.cost, out, this.momentos));
        if (!/[:;,]$/.test(b.cost.trim())) append(out, ';');
      }
      if (b.resolution) {
        out.push({ t: 'space' });
        found.push(...rich(b.resolution, out, this.momentos));
      }
      for (const f of found) {
        const note = this.reminder(f.keyword, f.value);
        if (note) {
          out.push({ t: 'space' });
          words(`(${f.label}: ${note})`, true, out);
        }
      }
    }
    return out;
  }
}

function words(text: string, italic: boolean, out: Token[]): void {
  for (const w of text.split(/(\s+)/)) {
    if (!w) continue;
    out.push(/^\s+$/.test(w) ? { t: 'space' } : { t: 'word', text: w, italic });
  }
}

/**
 * Words, with a momento quoted in the text («En Destrucción puedes…», an effect a card gives) drawn as its piece,
 * as the printed cards do.
 */
function quoted(text: string, momentos: readonly string[], out: Token[]): void {
  const fold = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  let last = 0;
  for (let i = text.indexOf('«'); i >= 0; i = text.indexOf('«', i + 1)) {
    const at = i + 1;
    const label = momentos.find((m) => fold(text.slice(at, at + m.length)) === fold(m) && !/[\p{L}\p{N}]/u.test(text[at + m.length] ?? ''));
    if (!label) continue;
    words(text.slice(last, at), false, out);
    out.push({ t: 'piece', kind: 'timing', label });
    last = at + label.length;
  }
  if (last < text.length) words(text.slice(last), false, out);
}

/** "text [[Keyword:3]] more" → words and keyword pieces; returns the keywords found. */
function rich(
  text: string,
  out: Token[],
  momentos: readonly string[] = [],
): { keyword: string; value: string | null; label: string }[] {
  const found: { keyword: string; value: string | null; label: string }[] = [];
  let last = 0;
  for (const m of text.matchAll(/\[\[([^\]:]+)(?::((?:\[[^\]]*\]|[^\]])*))?\]\]/g)) {
    if (m.index > last) quoted(text.slice(last, m.index), momentos, out);
    const label = fill(m[1], m[2]);
    out.push({ t: 'piece', kind: 'keyword', label });
    found.push({ keyword: m[1], value: m[2] ?? null, label });
    last = m.index + m[0].length;
  }
  if (last < text.length) quoted(text.slice(last), momentos, out);
  return found;
}

function append(out: Token[], punct: string): void {
  const last = out[out.length - 1];
  if (last?.t === 'word') last.text += punct;
  else out.push({ t: 'word', text: punct, italic: false, glue: true });
}

// ── Layout ──────────────────────────────────────────────────────────────────

export interface PlacedToken {
  tok: Token;
  x: number;
  w: number;
  /** Drawn under the piece before it (interlocked momentos). */
  under?: boolean;
}

export interface EffectLayout {
  lines: PlacedToken[][];
  lineHeights: number[];
  height: number;
  pt: number;
  px: number;
  fits: boolean;
}

export function pieceMetrics(
  kind: PieceKind,
  label: string,
  px: number,
  measure: Measure,
): { w: number; h: number } {
  const h = kind === 'timing' ? px * 1.2 : px * 1.07;
  const pad = kind === 'timing' ? h * 0.5 : px * 0.22;
  return { w: measure(label, effectFont(px)) + pad * 2, h };
}

/** Greedy line breaking at one size; pieces never break. */
/** Extra left body of an interlocked momento, in em, less one space: its text sits a space closer to the tip. */
const TUCK = 0.44;
const tuckOf = (px: number, measure: Measure) => px * TUCK - measure(' ', effectFont(px));
/** How far, in em, an interlocked momento starts before the end of the previous one's tip. */
const JOIN = 0.74;
/** Photoshop's first baseline below the top of a text box, and Arial's descent, in em. */
const BASELINE = 0.715;
const DESCENT = 0.212;

export function layoutAt(
  tokens: Token[],
  width: number,
  height: number,
  pt: number,
  measure: Measure,
): EffectLayout {
  const px = ptToPx(pt);
  const lineH = px * 1.2;
  const space = measure(' ', effectFont(px));
  const lines: PlacedToken[][] = [[]];
  let x = 0;
  let pendingSpace = false;
  // The ultimate effect sits between two bars: its heading and, where the effect ends, a closing one.
  let inUltimate = false;
  const closeUltimate = () => {
    if (!inUltimate) return;
    if (lines[lines.length - 1].length) lines.push([]);
    lines[lines.length - 1].push({ tok: { t: 'ultimateEnd' }, x: 0, w: width });
    lines.push([]);
    inUltimate = false;
  };
  for (const tok of [...tokens, { t: 'break' } as Token]) {
    if (tok.t === 'space') {
      pendingSpace = true;
      continue;
    }
    if (tok.t === 'break' || tok.t === 'ultimate') {
      closeUltimate();
      if (lines[lines.length - 1].length) lines.push([]);
      if (tok.t === 'ultimate') {
        lines[lines.length - 1].push({ tok, x: 0, w: width });
        lines.push([]);
        inUltimate = true;
      }
      x = 0;
      pendingSpace = false;
      continue;
    }
    if (tok.t === 'ultimateEnd') continue;
    // A momento right after another (no space) interlocks with it: it starts under the other's tip, with extra
    // body on the left so its text clears the tip.
    const prev = lines[lines.length - 1].at(-1);
    const under =
      !pendingSpace &&
      tok.t === 'piece' &&
      tok.kind === 'timing' &&
      prev?.tok.t === 'piece' &&
      prev.tok.kind === 'timing';
    const w =
      tok.t === 'piece'
        ? pieceMetrics(tok.kind, tok.label, px, measure).w + (under ? tuckOf(px, measure) : 0)
        : measure(tok.text, effectFont(px, tok.italic));
    const gap = under ? -px * JOIN : pendingSpace && x > 0 ? space : 0;
    // Half a pixel of slack: a line that fits but for rounding stays whole.
    if (x > 0 && x + gap + w > width + 0.5 && !(tok.t === 'word' && tok.glue)) {
      lines.push([]);
      x = 0;
    } else x += gap;
    lines[lines.length - 1].push({ tok, x, w, ...(under && x > 0 ? { under: true } : {}) });
    x += w;
    pendingSpace = false;
  }
  while (lines.length && !lines[lines.length - 1].length) lines.pop();
  const lineHeights = lines.map((l) =>
    l.some((i) => i.tok.t === 'ultimate')
      ? lineH * 1.15
      : l.some((i) => i.tok.t === 'ultimateEnd')
        ? lineH * 0.6
        : lineH,
  );
  const total = lineHeights.reduce((a, b) => a + b, 0);
  // As in Photoshop, the text fits when the last line's letters are inside the box (its baseline and Arial's
  // descent), not its whole leading.
  const inked = total - (lineHeights.at(-1) ?? 0) + px * (BASELINE + DESCENT);
  return { lines, lineHeights, height: total, pt, px, fits: inked <= height };
}

/** The largest size that fits, or the smallest one. */
export function layoutFit(
  tokens: Token[],
  width: number,
  height: number,
  measure: Measure,
  maxPt = EFFECT_SIZES[0],
): EffectLayout {
  const sizes = EFFECT_SIZES.filter((pt) => pt <= maxPt);
  let lay = layoutAt(tokens, width, height, sizes[0] ?? EFFECT_SIZES.at(-1)!, measure);
  for (const pt of sizes.slice(1)) {
    if (lay.fits) break;
    lay = layoutAt(tokens, width, height, pt, measure);
  }
  return lay;
}

// ── Drawing ─────────────────────────────────────────────────────────────────

/** Writes every effect box of a built card into its SVG. Returns the size used in each box. */
export function drawEffects(
  r: SvgRenderer,
  card: BuiltCard,
  pieces: PieceTable,
  ref: Record<string, KeywordEffectRef | undefined>,
  measure: Measure,
): EffectLayout[] {
  const tokens = new EffectTokens(pieces, ref);
  const draft = card.card;
  const color = card.style === 'standard' ? '#000000' : '#ffffff';
  const slots = [...card.effectSlots].sort((a, b) => a.box.y - b.box.y);
  const inherit = slots.find((s) => s.name === 'INHERIT EFFECT');
  const content: [CardEffect[] | null | undefined, KeywordEffect[] | null | undefined][] = [];
  // A Criatura Enlace prints its link effect in the upper box.
  if (draft.enlace) content.push([draft.formationEffects, draft.formationKeywordEffects]);
  content.push([draft.effects, draft.keywordEffects]);
  const out: EffectLayout[] = [];
  slots
    .filter((s) => s !== inherit)
    .forEach((slot, i) => {
      const [e, k] = content[i] ?? [];
      out.push(drawSlot(r, slot, tokens.slot(e, k), color, pieces, measure));
    });
  if (inherit)
    out.push(
      drawSlot(
        r,
        inherit,
        tokens.slot(draft.inheritEffects, draft.inheritKeywordEffects),
        color,
        pieces,
        measure,
      ),
    );
  return out;
}

function drawSlot(
  r: SvgRenderer,
  slot: EffectSlot,
  tokens: Token[],
  color: string,
  pieces: PieceTable,
  measure: Measure,
  maxPt = EFFECT_SIZES[0],
): EffectLayout {
  const g = svgEl('g', { 'data-name': `effect:${slot.name}` }, r.svg);
  // A box with an ultimate effect ends with its reminder, at the bottom right: the effects fit above it
  const ultimate = tokens.some((t) => t.t === 'ultimate');
  const lay = layoutFit(tokens, slot.box.w, slot.box.h - (ultimate ? ULTIMATE_NOTE_ROOM : 0), measure, maxPt);
  const px = lay.px;
  let y = slot.box.y;
  // Inside an ultimate effect (between its heading and its closing bar) its momento is the ultimate's own, in purple
  let inUltimate = false;
  lay.lines.forEach((line, i) => {
    // Photoshop's first baseline in a text box sits about 0.715 em below the box top (Arial).
    const baseline = y + px * BASELINE;
    let lastPiece: SVGElement | null = null;
    for (const { tok, x, under } of line) {
      const X = slot.box.x + x;
      if (tok.t === 'piece') {
        const pg = svgEl('g', {});
        if (under && lastPiece) g.insertBefore(pg, lastPiece);
        else g.appendChild(pg);
        drawPiece(
          r,
          pg,
          tok,
          X,
          baseline,
          px,
          pieces,
          measure,
          under ? tuckOf(px, measure) : 0,
          inUltimate && tok.kind === 'timing' ? ultimateTiming(tok.label) : null,
        );
        lastPiece = pg;
      } else if (tok.t === 'ultimate') {
        drawUltimate(r, g, slot.box, y, px, measure);
        inUltimate = true;
      } else if (tok.t === 'ultimateEnd') {
        drawUltimateBar(r, g, slot.box, y + px * 0.3, px);
        inUltimate = false;
      }
      else if (tok.t === 'word') {
        svgEl(
          'text',
          {
            x: X,
            y: baseline,
            fill: color,
            'font-family': FONT,
            'font-weight': 700,
            'font-style': tok.italic ? 'italic' : 'normal',
            'font-size': px,
          },
          g,
        ).textContent = tok.text;
      }
    }
    y += lay.lineHeights[i];
  });
  if (ultimate) drawUltimateNote(g, slot.box, color);
  return lay;
}

/** A keyword's look is its name's: its value ("3", "[caballero]") has no say. */
export function pieceStyle(pieces: PieceTable, kind: PieceKind, label: string, style?: string): PieceStyle | null {
  const table = { timing: pieces.timings, condition: pieces.conditions, keyword: pieces.keywords }[
    kind
  ];
  return (
    (style ? table[pieceKey(style)] : undefined) ??
    table[pieceKey(label)] ??
    table[pieceKey(label.replace(/\s*(?:\d+|\[[^\]]*\])$/, ''))] ??
    null
  );
}

function drawPiece(
  r: SvgRenderer,
  g: Element,
  tok: Extract<Token, { t: 'piece' }>,
  x: number,
  baseline: number,
  px: number,
  pieces: PieceTable,
  measure: Measure,
  tuck = 0,
  style: PieceStyle | null = null,
): void {
  const m = pieceMetrics(tok.kind, tok.label, px, measure);
  const h = m.h;
  const w = m.w + tuck;
  const st: PieceStyle = style ?? pieceStyle(pieces, tok.kind, tok.label, tok.style) ?? {
    label: tok.label,
    fill: [
      [0, '#555555'],
      [1, '#777777'],
    ],
    text: '#ffffff',
    textStroke: null,
    textStrokeSize: null,
  };
  const y = baseline - px * 0.78 - (h - px) / 2 + px * 0.04;
  const grad = r.id('pg');
  const lg = svgEl(
    'linearGradient',
    { id: grad, gradientUnits: 'userSpaceOnUse', x1: x, y1: y + h, x2: x, y2: y },
    r.defs,
  );
  for (const [at, c] of cmykStops(st.fill)) svgEl('stop', { offset: at, 'stop-color': c }, lg);
  const paint = `url(#${grad})`;
  if (tok.kind === 'timing' && tuck) {
    // Interlocked: a flat left side from the base of the previous momento's tip, its body running under that tip.
    const left = x + px * JOIN - h / 2;
    const d = `M${left} ${y}L${x + w - h / 2} ${y}L${x + w} ${y + h / 2}L${x + w - h / 2} ${y + h}L${left} ${y + h}Z`;
    svgEl('path', { d, fill: paint }, g);
  } else if (tok.kind === 'timing') {
    const d = `M${x} ${y + h / 2}L${x + h / 2} ${y}L${x + w - h / 2} ${y}L${x + w} ${y + h / 2}L${x + w - h / 2} ${y + h}L${x + h / 2} ${y + h}Z`;
    svgEl('path', { d, fill: paint }, g);
  } else if (tok.kind === 'condition') {
    const b = px * 0.07;
    svgEl(
      'rect',
      {
        x: x - b,
        y: y - b,
        width: w + 2 * b,
        height: h + 2 * b,
        rx: px * 0.17,
        fill: st.border || '#ffffff',
      },
      g,
    );
    svgEl('rect', { x, y, width: w, height: h, rx: px * 0.15, fill: paint }, g);
  } else {
    svgEl('rect', { x, y, width: w, height: h, rx: px * 0.17, fill: paint }, g);
  }
  svgEl(
    'text',
    {
      x: x + tuck + m.w / 2,
      y: baseline,
      'text-anchor': 'middle',
      fill: st.text || '#ffffff',
      'font-family': FONT,
      'font-weight': 700,
      'font-size': px,
      filter: st.textStroke ? `url(#${r.outline(st.textStrokeSize || 1, st.textStroke)})` : null,
    },
    g,
  ).textContent = tok.label;
}

// The ultimate effect as SIMBOLOS.psd draws it (EXTRAS / EFECTO DEFINITIVO), in the colors of the printed cards: the
// editor draws in design colors and the whole card goes to screen colors at the end ("Guardar para Web"), so these are
// the design colors that come out as E1.1-W04 shows them (#5a3c6e purple, #ebc868 gold).
const ULTIMATE_PURPLE = '#3d2fad';
const ULTIMATE_GOLD = '#efc053';
/** Its bevels: inner bevel, chisel hard, the light at 120° and 30° (the bar 20, its diamonds 10, the label 2). */
const ultimateBevel = (size: number): Bevel => ({
  size,
  depth: 100,
  angle: 120,
  altitude: 30,
  hi: '#ffffff',
  hiOpacity: 0.75,
  sh: '#000000',
  shOpacity: 0.75,
});
/** "(Solo puedes activar 1 Efecto Definitivo por turno.)": Arial Bold Italic 5 pt, right aligned at the box's foot. */
const ULTIMATE_NOTE = '(Solo puedes activar 1 Efecto Definitivo por turno.)';
const ULTIMATE_NOTE_PX = 20.83;
/** The room the note takes at the bottom of the box (its line and a gap above it). */
const ULTIMATE_NOTE_ROOM = 26;

/** The momento of an ultimate effect (EXTRAS / EN JUEGO): flat in its purple, white letters outlined in black. */
function ultimateTiming(label: string): PieceStyle {
  return {
    label,
    fill: [
      [0, ULTIMATE_PURPLE],
      [1, ULTIMATE_PURPLE],
    ],
    text: '#ffffff',
    textStroke: '#000000',
    textStrokeSize: 1,
  };
}

/** A beveled shape of the ultimate effect, in its own layer (each one is beveled alone, as in the PSD). */
function ultimateShape(r: SvgRenderer, g: Element, d: string, bbox: number[], bevel: number): void {
  const layer = svgEl('g', {}, g) as SVGElement;
  svgEl('path', { d, fill: ULTIMATE_PURPLE }, layer);
  r.addBevel(layer, ultimateBevel(bevel), bbox);
}

/** The ultimate effect's bar across the box, with a diamond at each end, centered on `mid`. */
function drawUltimateBar(r: SvgRenderer, g: Element, box: EffectSlot['box'], mid: number, px: number): void {
  const x0 = box.x + px * 0.3;
  const x1 = box.x + box.w - px * 0.3;
  const half = px * 0.09;
  // A rounded bar, as the PSD's rounded rectangle
  ultimateShape(
    r,
    g,
    `M${x0 + half} ${mid - half}H${x1 - half}A${half} ${half} 0 0 1 ${x1 - half} ${mid + half}` +
      `H${x0 + half}A${half} ${half} 0 0 1 ${x0 + half} ${mid - half}Z`,
    [x0, mid - half, x1, mid + half],
    20,
  );
  const d = px * 0.35;
  for (const ex of [x0, x1]) {
    ultimateShape(r, g, `M${ex - d} ${mid}L${ex} ${mid - d}L${ex + d} ${mid}L${ex} ${mid + d}Z`, [ex - d, mid - d, ex + d, mid + d], 10);
  }
}

function drawUltimate(
  r: SvgRenderer,
  g: Element,
  box: EffectSlot['box'],
  y: number,
  px: number,
  measure: Measure,
): void {
  const mid = y + px * 0.6;
  const label = 'Efecto Definitivo';
  const tw = measure(label, effectFont(px, true)) + px * 1.4;
  const cx = box.x + box.w / 2;
  const h = px * 1.2;
  drawUltimateBar(r, g, box, mid, px);
  const l = cx - tw / 2;
  const rr = cx + tw / 2;
  ultimateShape(
    r,
    g,
    `M${l} ${mid}L${l + h / 2} ${mid - h / 2}L${rr - h / 2} ${mid - h / 2}L${rr} ${mid}L${rr - h / 2} ${mid + h / 2}L${l + h / 2} ${mid + h / 2}Z`,
    [l, mid - h / 2, rr, mid + h / 2],
    2,
  );
  svgEl(
    'text',
    {
      x: cx,
      y: mid + px * 0.35,
      'text-anchor': 'middle',
      fill: ULTIMATE_GOLD,
      'font-family': FONT,
      'font-weight': 700,
      'font-style': 'italic',
      'font-size': px,
    },
    g,
  ).textContent = label;
}

/** The ultimate effect's reminder at the bottom right of its box, in the effects' color. */
function drawUltimateNote(g: Element, box: EffectSlot['box'], color: string): void {
  svgEl(
    'text',
    {
      x: box.x + box.w,
      y: box.y + box.h - ULTIMATE_NOTE_PX * 0.3,
      'text-anchor': 'end',
      fill: color,
      'font-family': FONT,
      'font-weight': 700,
      'font-style': 'italic',
      'font-size': ULTIMATE_NOTE_PX,
    },
    g,
  ).textContent = ULTIMATE_NOTE;
}

/**
 * Gradient stops blended as Photoshop does in a CMYK file: when every stop carries its CMYK, the run between two
 * stops is sampled in CMYK (a black-to-green momento darkens sooner than an RGB blend would).
 */
export function cmykStops(fill: PieceStyle['fill'], steps = 8): [number, string][] {
  if (!fill.every((f) => f.length > 2)) return fill.map(([at, c]) => [at, c]);
  const naive = (k: number[]) => {
    const [c, m, y, b] = k.map((v) => v / 100);
    const ch = (v: number) =>
      Math.round(255 * (1 - v) * (1 - b))
        .toString(16)
        .padStart(2, '0');
    return `#${ch(c)}${ch(m)}${ch(y)}`;
  };
  const out: [number, string][] = [];
  for (let i = 0; i < fill.length; i++) {
    const [at, , k] = fill[i] as [number, string, number[]];
    if (i === 0 || at === fill[i - 1][0]) {
      out.push([at, naive(k)]);
      continue;
    }
    const [at0, , k0] = fill[i - 1] as [number, string, number[]];
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push([at0 + (at - at0) * t, naive(k0.map((v, j) => v + (k[j] - v) * t))]);
    }
  }
  return out;
}
