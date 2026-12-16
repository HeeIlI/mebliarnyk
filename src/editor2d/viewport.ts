import type { Point } from '@/domain';
import type { Bounds } from '@/geometry';
export type Viewport = { scale: number; offsetX: number; offsetY: number };
export type Size = { width: number; height: number };

export const px = (v: Viewport, mm: number) => mm * v.scale;
export function worldToScreen(v: Viewport, p: Point): Point {
  return { x: px(v, p.x) + v.offsetX, y: px(v, p.y) + v.offsetY };
}
export function screenToWorld(v: Viewport, p: Point): Point {
  return { x: (p.x - v.offsetX) / v.scale, y: (p.y - v.offsetY) / v.scale };
}
export function zoomAround(v: Viewport, cursor: Point, factor: number): Viewport {
  const scale = Math.max(0.02, Math.min(2, v.scale * factor));
  return {
    scale,
    offsetX: cursor.x - ((cursor.x - v.offsetX) * scale) / v.scale,
    offsetY: cursor.y - ((cursor.y - v.offsetY) * scale) / v.scale,
  };
}
export function fitBounds(bounds: Bounds | null, { width, height }: Size): Viewport {
  const { minX, minY, maxX, maxY } = bounds ?? { minX: -300, maxX: 4500, minY: -200, maxY: 4700 };
  const scale = Math.min(
    2,
    (0.8 * width) / Math.max(1, maxX - minX),
    (0.8 * height) / Math.max(1, maxY - minY),
  );
  return {
    scale,
    offsetX: (width - (maxX + minX) * scale) / 2,
    offsetY: (height - (maxY + minY) * scale) / 2,
  };
}
export function normalizeRect(a: Point, b: Point) {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    widthMm: Math.abs(a.x - b.x),
    depthMm: Math.abs(a.y - b.y),
  };
}
