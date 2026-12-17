import { Point, type Furniture } from '@/domain';
import { alignTargets, equalSpacing, normalizeDeg, type Alignment } from '@/geometry';
import { execute, fail, getDocument } from '../../store';
import { useTransientStore } from '../../transient';

export function placeSelection(
  positions: Record<string, Point>,
  rotations: Record<string, number> = {},
) {
  const ids = Object.keys(positions);
  const doc = getDocument();
  if (
    ids.some(
      (id) =>
        !doc.furniture[id] ||
        doc.furniture[id]?.locked ||
        !Point.safeParse(positions[id]).success ||
        !Number.isFinite(rotations[id] ?? 0),
    )
  )
    return fail('invalid');
  return execute('placeSelection', (draft) => {
    for (const id of ids) {
      const item = draft.furniture[id],
        p = positions[id],
        angle = rotations[id];
      if (!item || !p) continue;
      item.position.x = p.x;
      item.position.y = p.y;
      if (angle !== undefined) item.rotationDeg = normalizeDeg(angle);
    }
  });
}
export function alignSelection(mode: Alignment) {
  return placeSelection(alignTargets(getDocument(), useTransientStore.getState().selection, mode));
}
export function distributeSelection(axis: 'x' | 'y') {
  return placeSelection(equalSpacing(getDocument(), useTransientStore.getState().selection, axis));
}
export function rotateSelection(angle: number) {
  const doc = getDocument();
  const items = useTransientStore
    .getState()
    .selection.map((id) => doc.furniture[id])
    .filter((f): f is Furniture => !!f && !f.locked);
  if (!items.length) return fail('missing');
  const cx = items.reduce((s, f) => s + f.position.x, 0) / items.length,
    cy = items.reduce((s, f) => s + f.position.y, 0) / items.length;
  const r = (angle * Math.PI) / 180,
    cos = Math.cos(r),
    sin = Math.sin(r);
  const positions: Record<string, Point> = {},
    rotations: Record<string, number> = {};
  for (const f of items) {
    const x = f.position.x - cx,
      y = f.position.y - cy;
    positions[f.id] = {
      x: Math.round(cx + x * cos - y * sin),
      y: Math.round(cy + x * sin + y * cos),
    };
    rotations[f.id] = f.rotationDeg + angle;
  }
  return placeSelection(positions, rotations);
}
