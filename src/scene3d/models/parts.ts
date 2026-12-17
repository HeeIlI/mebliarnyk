import type { Furniture } from '@/domain';
import type { Triple } from '../model/scene';

export type Shape = number | 'round' | 'foot' | 'ball' | 'dome' | 'leaf';
export type Part = { center: Triple; size: Triple; slot: string; shape: Shape; finish?: string };
export type Add = (
  slot: string,
  x: number,
  bottom: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  shape?: Shape,
  finish?: string,
) => void;
export type Generator = (
  id: string,
  params: NonNullable<Furniture['params']>,
  w: number,
  h: number,
  d: number,
  add: Add,
) => void;

export const sides = [-1, 1];
export function repeat(count: number, draw: (fraction: number, i: number) => void) {
  for (let i = 0; i < count; i++) draw((i + 0.5) / count - 0.5, i);
}
