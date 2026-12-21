import type { Point } from '../../src/domain';

type Stroke = [x: number, y: number, width: number, height: number, color: string];
type Opening = { kind: 'door' | 'window' | 'passage'; center: Point };
export type ReferencePlan = ReturnType<typeof referencePlan>;

// Geometry is specified first in image coordinates. The drawing is derived from it.
export function referencePlan(index: number) {
  const count = 1 + (index % 4);
  const variant = Math.floor(index / 4);
  const mmPerPx = [16, 18, 20, 22, 24][variant] ?? 20;
  const top = 32;
  const bottom = top + 128 + variant * 17;
  const xs = Array.from({ length: count + 1 }, (_, i) => 32 + i * (145 + variant * 11) + i * i);
  const left = xs[0]!;
  const right = xs[count]!;
  const width = right + 50;
  const height = bottom + 50;
  const walls = [
    ...[top, bottom].map((y) => ({ a: { x: left, y }, b: { x: right, y } })),
    ...xs.map((x) => ({ a: { x, y: top }, b: { x, y: bottom } })),
  ];
  const rooms = xs.slice(0, -1).map((x, i) => ({
    left: x,
    right: xs[i + 1]!,
    top,
    bottom,
  }));
  const ink = '#252525';
  const paper = '#ffffff';
  const strokes: Stroke[] = [];
  const openings: Opening[] = [];
  const labels = rooms.map((room, i) => ({
    x: room.left + 52,
    y: bottom - 23,
    text: 'Кімната ' + (i + 1),
  }));
  for (const room of rooms) {
    if (variant >= 2) {
      strokes.push([
        room.left + 1,
        top + 1,
        room.right - room.left - 1,
        bottom - top - 1,
        '#e8c8a0',
      ]);
    }
  }
  for (const y of [top, bottom]) strokes.push([left - 4, y - 4, right - left + 8, 8, ink]);
  for (const x of xs) strokes.push([x - 3, top, 6, bottom - top, ink]);
  const windowX = left + 28;
  const windowWidth = Math.round(1040 / mmPerPx);
  strokes.push([windowX, top - 4, windowWidth, 8, paper]);
  for (const dy of [-2, 2]) strokes.push([windowX, top + dy, windowWidth, 1, ink]);
  openings.push({ kind: 'window', center: { x: windowX + windowWidth / 2, y: top } });
  for (const x of xs.slice(1, -1)) {
    const y = top + 30;
    const span = Math.round((variant >= 3 ? 900 : 800) / mmPerPx);
    strokes.push([x - 3, y, 6, span, paper], [x, y, span, 1, ink]);
    for (let step = 0; step <= 90; step++) {
      const angle = (step * Math.PI) / 180;
      strokes.push([
        x + Math.round(span * Math.cos(angle)),
        y + Math.round(span * Math.sin(angle)),
        1,
        1,
        ink,
      ]);
    }
    openings.push({ kind: 'door', center: { x, y: y + span / 2 } });
  }
  if (variant >= 3) {
    const x = right - 92;
    const span = Math.round(1000 / mmPerPx);
    strokes.push([x, bottom - 4, span, 8, paper]);
    openings.push({ kind: 'passage', center: { x: x + span / 2, y: bottom } });
  }
  return {
    id: 'd6-' + String(index + 1).padStart(2, '0'),
    width,
    height,
    mmPerPx,
    walls,
    rooms,
    openings,
    strokes,
    labels,
  };
}
