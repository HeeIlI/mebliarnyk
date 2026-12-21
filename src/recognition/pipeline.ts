import type { Point } from '@/domain';
import { findFaces } from '@/geometry';
import { scan, join } from './segments';

function median(values: number[]) {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}
export function detectPlan(
  mask: Uint8Array,
  width: number,
  height: number,
  given?: number,
  onRooms?: () => void,
) {
  if (
    mask.length !== width * height ||
    width > 2048 ||
    height > 2048 ||
    (given !== undefined && (!Number.isFinite(given) || given <= 0))
  )
    throw Error('Некоректне зображення або масштаб.');
  const lines = join([
    ...scan(mask, width, height, false, given),
    ...scan(mask, width, height, true, given),
  ]);
  const door = median(
    lines.flatMap((l) => l.gaps.filter((g) => g.kind === 'door').map((g) => g.end - g.start)),
  );
  const thickness = median(lines.map((l) => l.thickness));
  const scaleSource = given
    ? ('given' as const)
    : door
      ? ('estimated-door' as const)
      : thickness
        ? ('estimated-wall' as const)
        : ('unknown' as const);
  const mmPerPx = given ?? (door ? 800 / door : thickness ? 100 / thickness : 1);
  const mm = (n: number) => Math.round(n * mmPerPx);
  const nodes: Point[] = [],
    edges: [number, number][] = [];
  const ids = new Map<string, number>();
  function index(p: Point) {
    const key = p.x + ':' + p.y;
    const found = ids.get(key);
    if (found !== undefined) return found;
    ids.set(key, nodes.length);
    return nodes.push(p) - 1;
  }
  const walls = lines.map((line) => {
    const point = (at: number) =>
      line.vertical ? { x: mm(line.axis), y: mm(at) } : { x: mm(at), y: mm(line.axis) };
    const cuts = new Set([line.start, line.end]);
    for (const other of lines)
      if (
        other.vertical !== line.vertical &&
        other.axis > line.start &&
        other.axis < line.end &&
        other.start <= line.axis &&
        other.end >= line.axis
      )
        cuts.add(other.axis);
    let last: number | undefined;
    for (const at of [...cuts].sort((a, b) => a - b)) {
      const id = index(point(at));
      if (last !== undefined) edges.push([last, id]);
      last = id;
    }
    return {
      a: point(line.start),
      b: point(line.end),
      thicknessMm: Math.max(1, mm(line.thickness)),
      confidence: Math.min(0.95, (line.end - line.start) / (line.thickness * 10)),
    };
  });
  const openings = lines.flatMap((line, wall) =>
    line.gaps.map((g) => ({
      wall,
      kind: g.kind,
      door: g.door,
      offsetMm: mm(g.start - line.start),
      widthMm: mm(g.end - g.start),
      confidence: g.kind === 'passage' ? 0.45 : 0.85,
    })),
  );
  onRooms?.();
  const rooms = findFaces({ nodes, edges }).flatMap((face) => {
    const polygon = face.flatMap((id) => nodes[id] ?? []);
    const twice = polygon.reduce((sum, p, i) => {
      const q = polygon[(i + 1) % polygon.length];
      return q ? sum + p.x * q.y - q.x * p.y : sum;
    }, 0);
    return Math.abs(twice) >= 2000000 ? [{ polygon, confidence: 0.8 }] : [];
  });
  const confidence = walls.reduce((sum, w) => sum + w.confidence, 0) / Math.max(1, walls.length);
  return {
    mmPerPx,
    scaleSource,
    confidence,
    walls,
    openings,
    rooms,
    warnings: given ? [] : ['Перевірте масштаб за відомим розміром.'],
  };
}
