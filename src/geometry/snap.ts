import type { Point } from '@/domain';

export const DEFAULT_SNAP_MM = 50;
export const MIN_ROOM_SIZE_MM = 500;
export { TOUCH_TOLERANCE_MM } from './tolerances';
export function normalizeDeg(deg: number) {
  const value = deg % 360;
  return value < 0 ? (value + 360) % 360 : value === 0 ? 0 : value;
}
export function snapAngle(deg: number, step = 15) {
  if (!(step > 0)) throw new RangeError('Expected a positive angle step');
  return normalizeDeg(Math.round(deg / step) * step);
}
/** Ties round toward +Infinity (Math.round): -75 mm at step 50 becomes -50 mm. */
export function snapToGrid({ x, y }: Point, stepMm = DEFAULT_SNAP_MM): Point {
  if (!Number.isSafeInteger(stepMm) || stepMm < 1)
    throw new RangeError('Expected an integer grid step');
  return { x: Math.round(x / stepMm) * stepMm || 0, y: Math.round(y / stepMm) * stepMm || 0 };
}
