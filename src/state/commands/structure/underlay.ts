import { produce } from 'immer';
import {
  MAX_UNDERLAYS,
  Underlay,
  newId,
  distanceMm,
  type Opening,
  type Point,
  type ProjectDocument,
} from '@/domain';
import { openingAt, wallAxis, roomPolygon, insidePolygon, ON_WALL_MM } from '@/geometry';
import { execute, fail, getDocument, type CommandResult } from '../../store';
import { drawWallsRecipe } from './walls';
import { addOpeningRecipe } from './openings';

export type PlanProposal = {
  mmPerPx: number;
  scaleSource: 'given' | 'estimated-door' | 'estimated-wall' | 'unknown';
  confidence: number;
  walls: { a: Point; b: Point; thicknessMm: number; confidence: number }[];
  openings: {
    wall: number;
    kind: Opening['kind'];
    offsetMm: number;
    widthMm: number;
    confidence: number;
    door?: Opening['door'];
  }[];
  rooms: { polygon: Point[]; confidence: number }[];
  warnings: string[];
};
export type Accepted = { walls: number[]; openings: number[]; rooms: number[] };
export function addUnderlay(input: Omit<Underlay, 'id'>): CommandResult {
  const doc = getDocument(),
    id = newId();
  if (Object.keys(doc.underlays).length >= MAX_UNDERLAYS) return fail('limit');
  const parsed = Underlay.safeParse({ ...input, id });
  if (!parsed.success || !Object.hasOwn(doc.levels, input.levelId)) return fail('invalid');
  execute('addUnderlay', (d) => {
    d.underlays[id] = parsed.data;
  });
  return { ok: true, id };
}
export function updateUnderlay(id: string, patch: Partial<Omit<Underlay, 'id' | 'levelId'>>) {
  const old = getDocument().underlays[id];
  if (!old) return fail('missing');
  const parsed = Underlay.safeParse({ ...old, ...patch, id, levelId: old.levelId });
  if (!parsed.success) return fail('invalid');
  return execute('updateUnderlay', (d) => {
    if (JSON.stringify(old) !== JSON.stringify(parsed.data)) d.underlays[id] = parsed.data;
  });
}
export function deleteUnderlay(id: string) {
  if (!Object.hasOwn(getDocument().underlays, id)) return fail('missing');
  return execute('deleteUnderlay', (d) => {
    delete d.underlays[id];
  });
}
export function calibrateUnderlay(u: Underlay, a: Point, b: Point, lengthMm: number) {
  const ratio = lengthMm / distanceMm(a, b);
  if (!Number.isFinite(ratio) || ratio <= 0) return;
  return {
    mmPerPx: u.mmPerPx * ratio,
    origin: {
      x: Math.round(a.x + (u.origin.x - a.x) * ratio),
      y: Math.round(a.y + (u.origin.y - a.y) * ratio),
    },
  };
}
export function proposalPoint(u: Underlay, scale: number, p: Point) {
  const r = (u.rotationDeg * Math.PI) / 180,
    k = u.mmPerPx / scale;
  return {
    x: Math.round(u.origin.x + k * (p.x * Math.cos(r) - p.y * Math.sin(r))),
    y: Math.round(u.origin.y + k * (p.x * Math.sin(r) + p.y * Math.cos(r))),
  };
}
function insertProposal(
  doc: ProjectDocument,
  u: Underlay,
  p: PlanProposal,
  accepted: Accepted,
): CommandResult {
  const levelId = u.levelId,
    k = u.mmPerPx / p.mmPerPx;
  const convert = (pt: Point) => proposalPoint(u, p.mmPerPx, pt);
  const previous = new Set(Object.keys(doc.rooms));
  for (const i of new Set(accepted.walls)) {
    const w = p.walls[i];
    if (!w) return fail('invalid');
    const result = drawWallsRecipe(doc, {
      levelId,
      points: [convert(w.a), convert(w.b)],
      closed: false,
      thicknessMm: Math.round(w.thicknessMm * k),
    });
    if (!result.ok) return result;
  }
  for (const i of new Set(accepted.openings)) {
    const o = p.openings[i];
    if (!o) return fail('invalid');
    if (!accepted.walls.includes(o.wall)) continue;
    const segment = p.walls[o.wall];
    if (!segment) return fail('invalid');
    const a = convert(segment.a),
      b = convert(segment.b);
    const length = distanceMm(a, b),
      widthMm = Math.round(o.widthMm * k);
    const t = ((o.offsetMm + o.widthMm / 2) * k) / length;
    const center = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    let placed = false;
    for (const wall of Object.values(doc.walls)) {
      if (wall.levelId !== levelId) continue;
      const [start, end] = wallAxis(doc, wall.id),
        span = distanceMm(start, end);
      const offsetMm = Math.round(openingAt(doc, wall.id, center) - widthMm / 2);
      if (offsetMm < 0 || offsetMm + widthMm > span) continue;
      if (
        Math.abs((end.x - start.x) * (b.y - a.y) - (end.y - start.y) * (b.x - a.x)) >
        ON_WALL_MM * (span + length)
      )
        continue;
      const cross =
        (center.x - start.x) * (end.y - start.y) - (center.y - start.y) * (end.x - start.x);
      if (Math.abs(cross) > ON_WALL_MM * span) continue;
      const reverse = (end.x - start.x) * (b.x - a.x) + (end.y - start.y) * (b.y - a.y) < 0;
      const door = o.door ?? { leaf: 'single', hinge: 'start', opensTo: 'pos' };
      const result = addOpeningRecipe(doc, {
        wallId: wall.id,
        offsetMm,
        widthMm,
        kind: o.kind,
        heightMm: o.kind === 'window' ? 1400 : 2100,
        sillMm: o.kind === 'window' ? 850 : 0,
        ...(o.kind === 'door'
          ? {
              door: reverse
                ? {
                    leaf: door.leaf,
                    hinge: door.hinge === 'start' ? 'end' : 'start',
                    opensTo: door.opensTo === 'pos' ? 'neg' : 'pos',
                  }
                : door,
            }
          : o.kind === 'window'
            ? { window: { type: 'casement', sections: 1 } }
            : {}),
      });
      if (!result.ok) return result;
      placed = true;
      break;
    }
    if (!placed) return fail('openingFit');
  }
  if (p.rooms.length) {
    p.rooms.forEach((room, i) => {
      if (accepted.rooms.includes(i) || !room.polygon.length) return;
      const points = room.polygon.map(convert);
      for (const room of Object.values(doc.rooms)) {
        if (room.levelId !== levelId || previous.has(room.id)) continue;
        const contour = roomPolygon(doc, room.id);
        const matches = contour.every(
          (pt) => insidePolygon(points, pt) || points.some((p) => distanceMm(p, pt) <= ON_WALL_MM),
        );
        if (matches) delete doc.rooms[room.id];
      }
    });
  }
  return { ok: true, id: levelId };
}
export function applyPlanProposal(
  levelId: string,
  underlayId: string,
  p: PlanProposal,
  accepted: Accepted,
): CommandResult {
  const doc = getDocument(),
    u = doc.underlays[underlayId];
  if (!u || u.levelId !== levelId || !Number.isFinite(p.mmPerPx) || p.mmPerPx <= 0)
    return fail('invalid');
  const outcome: { result: CommandResult } = { result: fail('invalid') };
  const next = produce(doc, (d) => {
    outcome.result = insertProposal(d, u, p, accepted);
  });
  if (!outcome.result.ok) return outcome.result;
  return execute('applyPlanProposal', (d) => {
    for (const key of ['walls', 'nodes', 'rooms', 'openings', 'ceilingZones'] as const)
      Object.assign(d, { [key]: next[key] });
  });
}
