/**
 * Canonical units (ADR-3). The project document stores lengths as integer millimetres
 * and money as integer minor units (kopecks). Convert only at the edges: UI text, 3D metres.
 */

export const MM_PER_M = 1000;
export const MM2_PER_M2 = 1_000_000;

/** Metres (e.g. user input "2.2") to integer millimetres. */
export function metersToMm(meters: number): number {
  assertFinite(meters, 'meters');
  return Math.round(meters * MM_PER_M);
}

/** Millimetres to metres, for three.js (1 unit = 1 m). */
export function mmToMeters(mm: number): number {
  assertFinite(mm, 'mm');
  return mm / MM_PER_M;
}

/** Square millimetres to square metres. */
export function mm2ToM2(mm2: number): number {
  assertFinite(mm2, 'mm2');
  return mm2 / MM2_PER_M2;
}

/** True when the value is a valid document length: a safe integer number of millimetres. */
export function isMm(value: number): boolean {
  return Number.isSafeInteger(value);
}

function assertFinite(value: number, name: string): void {
  if (!Number.isFinite(value))
    throw new RangeError(`${name} must be a finite number, got ${value}`);
}

export function cmToMm(cm: number) {
  assertFinite(cm, 'cm');
  return Math.round(cm * 10);
}
export function mmToCm(mm: number) {
  assertFinite(mm, 'mm');
  return mm / 10;
}

export function minorToMajor(minor: number) {
  assertFinite(minor, 'minor');
  return minor / 100;
}
