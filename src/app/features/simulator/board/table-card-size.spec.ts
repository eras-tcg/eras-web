import { lowestLine, watchTableCard } from './table-card-size';

describe('lowestLine', () => {
  it('is the lowest of the lines drawn', () => {
    expect(lowestLine([103, 87, 0, 95])).toBe(87);
    expect(lowestLine([0])).toBe(0);
    expect(lowestLine([])).toBe(0);
  });
});

describe('watchTableCard', () => {
  it('leaves on the plane the lowest line of both halves and the width of the table', () => {
    const plane = document.createElement('div');
    const size = (e: HTMLElement, width: number, height: number) => {
      Object.defineProperty(e, 'clientWidth', { value: width });
      Object.defineProperty(e, 'clientHeight', { value: height });
    };
    size(plane, 760, 340);
    for (const height of [103, 87]) {
      const line = document.createElement('div');
      line.className = 'line';
      size(line, 480, height);
      plane.append(line);
    }
    watchTableCard(plane)();
    expect(plane.style.getPropertyValue('--line-block')).toBe('87px');
    expect(plane.style.getPropertyValue('--table-inline')).toBe('760px');
  });
});
