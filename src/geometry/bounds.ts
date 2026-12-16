import type { Furniture, Point, ProjectDocument } from '@/domain';
import { roomPolygon, wallAxis } from './room';
import { TOUCH_TOLERANCE_MM } from './snap';

export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };
export function pointBounds(points: Point[]): Bounds {
  const x = points.map((p) => p.x),
    y = points.map((p) => p.y);
  return { minX: Math.min(...x), minY: Math.min(...y), maxX: Math.max(...x), maxY: Math.max(...y) };
}
export function roomBounds(doc: ProjectDocument, id: string) {
  return pointBounds(roomPolygon(doc, id));
}
export function rectsOverlap(a: Bounds, b: Bounds, tolerance = TOUCH_TOLERANCE_MM) {
  return (
    Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > tolerance &&
    Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > tolerance
  );
}

export function footprintAabb(f: Furniture): Bounds {
  const angle = (f.rotationDeg * Math.PI) / 180;
  const cos = f.rotationDeg % 180 === 90 ? 0 : Math.abs(Math.cos(angle));
  const sin = f.rotationDeg % 180 === 0 ? 0 : Math.abs(Math.sin(angle));
  const dx = (f.widthMm * cos + f.depthMm * sin) / 2,
    dy = (f.widthMm * sin + f.depthMm * cos) / 2;
  const { x, y } = f.position;
  return { minX: x - dx, maxX: x + dx, minY: y - dy, maxY: y + dy };
}

export function wallBounds(doc: ProjectDocument, id: string): Bounds {
  const { minX, maxX, minY, maxY } = pointBounds(wallAxis(doc, id));
  const half = (doc.walls[id]?.thicknessMm ?? 0) / 2;
  return { minX: minX - half, minY: minY - half, maxX: maxX + half, maxY: maxY + half };
}

export function documentBounds(doc: ProjectDocument): Bounds | null {
  const boxes = [
    ...Object.keys(doc.walls).map((id) => wallBounds(doc, id)),
    ...Object.values(doc.furniture).map(footprintAabb),
  ];
  if (!boxes.length) return null;
  return boxes.reduce((a, b) => ({
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  }));
}
