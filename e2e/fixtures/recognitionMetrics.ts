import type { Point } from '../../src/domain';
import type { ReferencePlan } from './recognitionPlans';

type Wall = { a: Point; b: Point };
type Room = ReferencePlan['rooms'][number];
export type MeasuredProposal = {
  mmPerPx: number;
  scaleSource: 'given' | 'estimated-door' | 'estimated-wall' | 'unknown';
  walls: Wall[];
  openings: {
    wall: number;
    kind: string;
    offsetMm: number;
    widthMm: number;
  }[];
  rooms: { polygon: Point[] }[];
};

function sameWall(expected: Wall, actual: Wall) {
  const dx = expected.b.x - expected.a.x;
  const dy = expected.b.y - expected.a.y;
  const length = Math.hypot(dx, dy);
  const project = (p: Point) => {
    const x = p.x - expected.a.x;
    const y = p.y - expected.a.y;
    return { along: (dx * x + dy * y) / length, across: (dx * y - dy * x) / length };
  };
  const a = project(actual.a);
  const b = project(actual.b);
  const span = Math.abs(a.along - b.along);
  const overlap =
    Math.min(length, Math.max(a.along, b.along)) - Math.max(0, Math.min(a.along, b.along));
  return (
    Math.atan2(Math.abs(a.across - b.across), span) <= (3 * Math.PI) / 180 &&
    Math.max(Math.abs(a.across), Math.abs(b.across)) <= 50 &&
    overlap >= 0.7 * Math.max(length, span)
  );
}

// Each prediction and each reference can contribute at most one true positive.
function match(edges: number[][], size: number) {
  const owners = Array<number>(size).fill(-1);
  function visit(i: number, seen: Set<number>): boolean {
    for (const j of edges[i] ?? []) {
      if (seen.has(j)) continue;
      seen.add(j);
      const owner = owners[j] ?? -1;
      if (owner < 0 || visit(owner, seen)) {
        owners[j] = i;
        return true;
      }
    }
    return false;
  }
  for (let i = 0; i < edges.length; i++) visit(i, new Set());
  return owners;
}

// The dataset and current engine produce orthogonal contours. Between consecutive vertex
// coordinates, membership is constant, so midpoint classification yields exact cell areas.
export function roomIoU(rect: Room, polygon: Point[]) {
  if (polygon.length < 3) return 0;
  if (
    polygon.some((p, i) => {
      const q = polygon[(i + 1) % polygon.length]!;
      return p.x !== q.x && p.y !== q.y;
    })
  ) {
    throw Error('This IoU evaluator requires an orthogonal contour');
  }
  const xs = [...new Set([rect.left, rect.right, ...polygon.map((p) => p.x)])].sort(
    (a, b) => a - b,
  );
  const ys = [...new Set([rect.top, rect.bottom, ...polygon.map((p) => p.y)])].sort(
    (a, b) => a - b,
  );
  let union = 0;
  let intersection = 0;
  for (let i = 1; i < xs.length; i++) {
    for (let j = 1; j < ys.length; j++) {
      const x = (xs[i]! + xs[i - 1]!) / 2;
      const y = (ys[j]! + ys[j - 1]!) / 2;
      const area = (xs[i]! - xs[i - 1]!) * (ys[j]! - ys[j - 1]!);
      const expected = x > rect.left && x < rect.right && y > rect.top && y < rect.bottom;
      const crossings = polygon.filter((p, k) => {
        const q = polygon[(k + 1) % polygon.length]!;
        return p.y > y !== q.y > y && x < p.x + ((y - p.y) * (q.x - p.x)) / (q.y - p.y);
      }).length;
      const actual = crossings % 2 === 1;
      if (actual || expected) union += area;
      if (actual && expected) intersection += area;
    }
  }
  return intersection / union;
}

function counts(edges: number[][], predicted: number) {
  return {
    tp: match(edges, predicted).filter((i) => i >= 0).length,
    expected: edges.length,
    predicted,
  };
}

export function evaluate(
  reference: ReferencePlan,
  plan: MeasuredProposal,
  estimate: MeasuredProposal,
) {
  const mm = (value: number) => value * reference.mmPerPx;
  const point = (p: Point) => ({ x: mm(p.x), y: mm(p.y) });
  const walls = counts(
    reference.walls.map((w) =>
      plan.walls.flatMap((p, i) => (sameWall({ a: point(w.a), b: point(w.b) }, p) ? [i] : [])),
    ),
    plan.walls.length,
  );
  const openings = counts(
    reference.openings.map(({ kind, center }) =>
      plan.openings.flatMap((o, i) => {
        const wall = plan.walls[o.wall];
        if (!wall || o.kind !== kind) return [];
        const t =
          (o.offsetMm + o.widthMm / 2) / Math.hypot(wall.b.x - wall.a.x, wall.b.y - wall.a.y);
        const x = wall.a.x + t * (wall.b.x - wall.a.x);
        const y = wall.a.y + t * (wall.b.y - wall.a.y);
        return Math.hypot(x - mm(center.x), y - mm(center.y)) <= 100 ? [i] : [];
      }),
    ),
    plan.openings.length,
  );
  const overlaps = reference.rooms.map((r) =>
    plan.rooms.map(({ polygon }) =>
      roomIoU(
        { left: mm(r.left), right: mm(r.right), top: mm(r.top), bottom: mm(r.bottom) },
        polygon,
      ),
    ),
  );
  const edges = overlaps.map((row) =>
    row
      .map((iou, i) => ({ iou, i }))
      .filter(({ iou }) => iou >= 0.8)
      .sort((a, b) => b.iou - a.iou)
      .map(({ i }) => i),
  );
  const owners = match(edges, plan.rooms.length);
  return {
    id: reference.id,
    walls,
    openings,
    rooms: {
      expected: reference.rooms.length,
      predicted: plan.rooms.length,
      matched: owners.filter((i) => i >= 0).length,
      matchedIoU: owners.flatMap((i, j) => (i >= 0 ? [overlaps[i]![j]!] : [])),
    },
    calibratedErrorPct: 100 * Math.abs(plan.mmPerPx / reference.mmPerPx - 1),
    scaleSource: estimate.scaleSource,
    scaleErrorPct:
      estimate.scaleSource === 'unknown' ? null : 100 * (estimate.mmPerPx / reference.mmPerPx - 1),
  };
}
