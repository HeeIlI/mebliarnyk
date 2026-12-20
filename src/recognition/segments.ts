import type { Opening } from '@/domain';

type Gap = { start: number; end: number; kind: Opening['kind']; door?: Opening['door'] };
type Segment = {
  axis: number;
  start: number;
  end: number;
  thickness: number;
  vertical: boolean;
  gaps: Gap[];
};
type Pixel = (along: number, across: number) => number;

function classify(at: Pixel, start: number, end: number, axis: number, thickness: number): Gap {
  const span = end - start;
  let lines = 0;
  let previous = false;
  for (let j = -thickness; j <= thickness; j++) {
    let ink = 0;
    for (let i = start; i < end; i++) ink += at(i, axis + j);
    const line = ink > span * 0.7;
    if (line && !previous) lines++;
    previous = line;
  }
  if (lines >= 2) return { start, end, kind: 'window' };
  for (const hinge of ['start', 'end'] as const) {
    for (const side of [-1, 1]) {
      let hits = 0;
      for (let angle = 10; angle <= 80; angle += 2) {
        const theta = (angle * Math.PI) / 180;
        for (let radius = span - 2; radius <= span + 2; radius++) {
          const x =
            (hinge === 'start' ? start : end) +
            (hinge === 'start' ? 1 : -1) * radius * Math.cos(theta);
          if (at(Math.round(x), Math.round(axis + side * radius * Math.sin(theta)))) {
            hits++;
            break;
          }
        }
      }
      if (hits >= 22)
        return {
          start,
          end,
          kind: 'door',
          door: { leaf: 'single', hinge, opensTo: side > 0 ? 'pos' : 'neg' },
        };
    }
  }
  return { start, end, kind: 'passage' };
}

// Merge consistent runs in neighbouring scanlines, then bridge openings on each axis.
export function scan(
  mask: Uint8Array,
  width: number,
  height: number,
  vertical: boolean,
  scale?: number,
) {
  const length = vertical ? height : width;
  const depth = vertical ? width : height;
  const at: Pixel = (i, j) =>
    i < 0 || j < 0 || i >= length || j >= depth
      ? 0
      : (mask[vertical ? i * width + j : j * width + i] ?? 0);
  const solidAt = (x: number, y: number) =>
    at(x, y) && (at(x, y - 1) || at(x, y + 1)) && (at(x - 1, y) || at(x + 1, y));
  const minimum = scale ? Math.max(6, Math.round(300 / scale)) : 12;
  const runs: Segment[] = [];
  let prior = new Map<number, Segment>();
  for (let j = 0; j < depth; j++) {
    const next = new Map<number, Segment>();
    for (let i = 0; i < length;) {
      if (!solidAt(i, j)) {
        i++;
        continue;
      }
      const start = i;
      while (i < length && solidAt(i, j)) i++;
      if (i - start < minimum) continue;
      const existing = prior.get(start) ?? prior.get(start - 1) ?? prior.get(start + 1);
      if (existing && Math.abs(existing.end - i) <= 1) {
        existing.thickness++;
        next.set(existing.start, existing);
      } else {
        const block = { axis: j, start, end: i, thickness: 1, vertical, gaps: [] };
        runs.push(block);
        next.set(start, block);
      }
    }
    prior = next;
  }
  const solid = runs.filter((r) => r.thickness >= 2 && r.end - r.start >= r.thickness * 2);
  if (solid.length > 1500) throw Error('Забагато деталей на зображенні.');
  for (const r of solid) r.axis += r.thickness / 2;
  const segments: Segment[] = [];
  for (const block of solid.sort((a, b) => a.start - b.start)) {
    const match = segments.find(
      (s) =>
        Math.abs(s.axis - block.axis) <= 1.5 &&
        Math.abs(s.thickness - block.thickness) <= 2 &&
        s.end <= block.start &&
        block.start - s.end <= (scale ? 2000 / scale : 12 * s.thickness),
    );
    if (!match) {
      segments.push(block);
      continue;
    }
    const distance = block.start - match.end;
    if (distance > (scale ? 499 / scale : match.thickness)) {
      const gap = classify(at, match.end, block.start, Math.round(match.axis), match.thickness);
      if (vertical && gap.door) gap.door.opensTo = gap.door.opensTo === 'pos' ? 'neg' : 'pos';
      match.gaps.push(gap);
    }
    match.end = block.end;
  }
  return segments;
}

export function join(segments: Segment[]) {
  for (const wall of segments) {
    for (const other of segments) {
      if (other.vertical === wall.vertical) continue;
      const tolerance = Math.max(wall.thickness, other.thickness) + 1;
      if (wall.axis < other.start - tolerance || wall.axis > other.end + tolerance) continue;
      if (Math.abs(other.axis - wall.start) <= tolerance) wall.start = other.axis;
      if (Math.abs(other.axis - wall.end) <= tolerance) wall.end = other.axis;
    }
  }
  return segments.filter((w) => w.end > w.start);
}
