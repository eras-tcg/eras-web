/**
 * The field rules the size of every card on the table: measures its lines (the lowest of both halves') and the table's
 * width, and leaves them on the plane (`--line-block`, `--table-inline`), from where its styles size all the cards alike
 * (`--table-card`, board.page.scss). Layout sizes: the leaning of the table does not change them. Returns what stops it.
 */
export function watchTableCard(plane: HTMLElement): () => void {
  const lines = [...plane.querySelectorAll<HTMLElement>('.line')];
  const measure = () => {
    const lowest = lowestLine(lines.map((l) => l.clientHeight));
    if (lowest) plane.style.setProperty('--line-block', `${lowest}px`);
    if (plane.clientWidth) plane.style.setProperty('--table-inline', `${plane.clientWidth}px`);
  };
  measure();
  if (typeof ResizeObserver === 'undefined') return () => undefined;
  const resize = new ResizeObserver(measure);
  [plane, ...lines].forEach((e) => resize.observe(e));
  return () => resize.disconnect();
}

/** The lowest line that is drawn (0 when none is). */
export function lowestLine(heights: readonly number[]): number {
  const drawn = heights.filter((h) => h > 0);
  return drawn.length ? Math.min(...drawn) : 0;
}
