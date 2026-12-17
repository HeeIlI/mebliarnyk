import { distanceMm, type Furniture, type Point, type ProjectDocument } from '@/domain';
import { footprintAabb } from './bounds';
import { wallAxis } from './room';
import { normalizeDeg, snapToGrid } from './snap';

type Guide = [Point, Point];
type Query = { point: Point; from?: Point; scale: number; alt?: boolean; shift?: boolean };
type Prefs = { grid?: boolean; walls?: boolean; angles?: boolean; gridMm?: number };
const round = (p: Point) => ({ x: Math.round(p.x), y: Math.round(p.y) });
export function snap(
  { point, from, scale, alt, shift }: Query,
  { doc, levelId }: { doc: ProjectDocument; levelId: string },
  prefs: Prefs = {},
) {
  const guides: Guide[] = [];
  if (alt) return { point: round(point), guides };
  const radius = 8 / scale;
  let best = Infinity,
    chosen: Point | undefined,
    guide: Guide | undefined;
  function offer(p: Point, rank: number, line?: Guide) {
    const d = distanceMm(p, point);
    if (d <= radius && rank * (radius + 1) + d < best) {
      best = rank * (radius + 1) + d;
      chosen = p;
      guide = line;
    }
  }
  if (prefs.walls !== false) {
    for (const node of Object.values(doc.nodes))
      if (node.levelId === levelId) offer(node.position, 0);
    for (const wall of Object.values(doc.walls)) {
      if (wall.levelId !== levelId) continue;
      const [a, b] = wallAxis(doc, wall.id),
        dx = b.x - a.x,
        dy = b.y - a.y;
      offer({ x: a.x + dx / 2, y: a.y + dy / 2 }, 1, [a, b]);
      const origin = from ?? point;
      const t = ((origin.x - a.x) * dx + (origin.y - a.y) * dy) / (dx * dx + dy * dy);
      if (t >= 0 && t <= 1) offer({ x: a.x + t * dx, y: a.y + t * dy }, 2, [a, b]);
      const u = ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy);
      const projection = { x: a.x + u * dx, y: a.y + u * dy };
      offer(projection, u >= 0 && u <= 1 ? 2 : 3, [a, projection]);
    }
  }
  if (from && (shift || prefs.angles !== false)) {
    const dx = point.x - from.x,
      dy = point.y - from.y;
    const step = shift ? Math.PI / 2 : Math.PI / 4;
    const angle = Math.round(Math.atan2(dy, dx) / step) * step;
    const x = Math.cos(angle),
      y = Math.sin(angle),
      length = dx * x + dy * y;
    const p = { x: from.x + x * length, y: from.y + y * length };
    if (shift) return { point: round(p), guides: [[from, p]] as Guide[] };
    offer(p, 3, [from, p]);
  }
  if (guide) guides.push(guide);
  return {
    point: round(chosen ?? (prefs.grid === false ? point : snapToGrid(point, prefs.gridMm))),
    guides,
  };
}
export function wallFaceSnap(doc: ProjectDocument, f: Furniture, radius: number) {
  let best: { position: Point; rotationDeg: number; guide: Guide } | undefined;
  for (const w of Object.values(doc.walls)) {
    if (w.levelId !== f.levelId || w.kind === 'separator') continue;
    const [a, b] = wallAxis(doc, w.id),
      length = distanceMm(a, b);
    const x = (b.x - a.x) / length,
      y = (b.y - a.y) / length;
    const dx = f.position.x - a.x,
      dy = f.position.y - a.y,
      t = dx * x + dy * y,
      d = dy * x - dx * y;
    if (t < 0 || t > length) continue;
    const rotationDeg = normalizeDeg((Math.atan2(y, x) * 180) / Math.PI + (d < 0 ? 180 : 0));
    if (Math.abs(normalizeDeg(rotationDeg - f.rotationDeg + 180) - 180) > 20) continue;
    const delta = ((d < 0 ? -1 : 1) * (w.thicknessMm + f.depthMm)) / 2 - d;
    if (Math.abs(delta) > radius) continue;
    radius = Math.abs(delta);
    best = {
      position: round({ x: f.position.x - y * delta, y: f.position.y + x * delta }),
      rotationDeg,
      guide: [a, b],
    };
  }
  return best;
}
export type Alignment = 'left' | 'right' | 'hcenter' | 'top' | 'bottom' | 'vcenter';
function spans(doc: ProjectDocument, ids: string[], axis: 'x' | 'y') {
  return ids.flatMap((id) => {
    const f = doc.furniture[id];
    if (!f || f.locked || f.hidden) return [];
    const b = footprintAabb(f);
    const [lo, hi] = axis === 'x' ? [b.minX, b.maxX] : [b.minY, b.maxY];
    return [{ id, position: f.position, lo, hi, size: hi - lo }];
  });
}
export function alignTargets(
  doc: ProjectDocument,
  ids: string[],
  mode: Alignment,
): Record<string, Point> {
  const axis = ['left', 'right', 'hcenter'].includes(mode) ? 'x' : 'y';
  const items = spans(doc, ids, axis);
  const lo = Math.min(...items.map((i) => i.lo)),
    hi = Math.max(...items.map((i) => i.hi));
  return Object.fromEntries(
    items.map((i) => {
      const value =
        mode === 'left' || mode === 'top'
          ? lo + i.size / 2
          : mode === 'right' || mode === 'bottom'
            ? hi - i.size / 2
            : (lo + hi) / 2;
      return [i.id, { ...i.position, [axis]: Math.round(value) }];
    }),
  );
}
export function equalSpacing(
  doc: ProjectDocument,
  ids: string[],
  axis: 'x' | 'y',
): Record<string, Point> {
  const items = spans(doc, ids, axis).sort((a, b) => a.lo - b.lo);
  const first = items[0],
    last = items.at(-1);
  if (!first || !last || items.length < 3) return {};
  const gap = (last.hi - first.lo - items.reduce((sum, i) => sum + i.size, 0)) / (items.length - 1);
  let cursor = first.lo;
  return Object.fromEntries(
    items.map((i) => {
      const value = Math.round(cursor + i.size / 2);
      cursor += i.size + gap;
      return [i.id, { ...i.position, [axis]: value }];
    }),
  );
}
export function objectSnap(doc: ProjectDocument, f: Furniture, radius: number) {
  const wall = wallFaceSnap(doc, f, radius);
  if (wall) return { ...wall, guides: [wall.guide] };
  const guides: Guide[] = [],
    position = { ...f.position };
  for (const axis of ['x', 'y'] as const) {
    const cross = axis === 'x' ? 'y' : 'x';
    const items = spans(
      doc,
      Object.values(doc.furniture)
        .filter((i) => i.levelId === f.levelId && i.id !== f.id)
        .map((i) => i.id),
      axis,
    );
    const box = footprintAabb(f),
      half = (axis === 'x' ? box.maxX - box.minX : box.maxY - box.minY) / 2;
    let nearest = radius,
      line: Guide | undefined;
    function match(target: number, other: Point, offset: number) {
      const delta = target - f.position[axis] - offset;
      if (Math.abs(delta) > nearest) return;
      nearest = Math.abs(delta);
      position[axis] = Math.round(target - offset);
      line = [
        { ...other, [axis]: target },
        { ...other, [axis]: target, [cross]: f.position[cross] },
      ];
    }
    for (const i of items)
      for (const edge of [i.lo, i.hi, i.position[axis]])
        for (const offset of [-half, 0, half]) match(edge, i.position, offset);
    const sorted = items.sort((a, b) => a.lo - b.lo);
    sorted.forEach((item, index) => {
      const next = sorted[index + 1];
      if (!next || next.lo < item.hi) return;
      const gap = next.lo - item.hi;
      match((item.hi + next.lo) / 2, item.position, 0);
      match(next.hi + gap, next.position, -half);
      match(item.lo - gap, item.position, half);
    });
    if (line) guides.push(line);
  }
  return { position: round(position), rotationDeg: f.rotationDeg, guides };
}
export function clearances(doc: ProjectDocument, f: Furniture) {
  const box = footprintAabb(f);
  const result: { axis: 'x' | 'y'; sign: number; from: Point; to: Point; gap: number }[] = [];
  for (const axis of ['x', 'y'] as const)
    for (const sign of [-1, 1]) {
      const cross = axis === 'x' ? 'y' : 'x';
      const edge = axis === 'x' ? (sign < 0 ? box.minX : box.maxX) : sign < 0 ? box.minY : box.maxY;
      const from = { ...f.position, [axis]: edge };
      let best = Infinity;
      for (const wall of Object.values(doc.walls)) {
        if (wall.levelId !== f.levelId || wall.kind === 'separator') continue;
        const [a, b] = wallAxis(doc, wall.id),
          span = b[cross] - a[cross];
        if (!span) continue;
        const t = (from[cross] - a[cross]) / span;
        if (t < 0 || t > 1) continue;
        const gap =
          sign * (a[axis] + t * (b[axis] - a[axis]) - edge) -
          (wall.thicknessMm * distanceMm(a, b)) / (2 * Math.abs(span));
        if (gap >= 0) best = Math.min(best, gap);
      }
      if (Number.isFinite(best))
        result.push({
          axis,
          sign,
          from,
          to: { ...from, [axis]: edge + sign * best },
          gap: Math.round(best),
        });
    }
  return result;
}
