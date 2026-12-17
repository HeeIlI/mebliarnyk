import type Konva from 'konva';
import type { Point } from '@/domain';
import { useMemo } from 'react';
import { useTransientStore } from '@/state';
import { screenToWorld, type Viewport } from './viewport';

type Canvas = { host: HTMLElement; stage: Konva.Stage; v: Viewport };
type Target = {
  type: 'wall' | 'node' | 'room' | 'furniture' | 'opening' | 'ceiling-zone';
  id: string;
};
let active: Canvas | undefined;

export function bindCanvas(canvas: Canvas) {
  active = canvas;
  return () => {
    if (active === canvas) active = undefined;
  };
}

function local(canvas: Canvas, clientX: number, clientY: number) {
  const { left, top, right, bottom } = canvas.host.getBoundingClientRect();
  if (clientX < left || clientX >= right || clientY < top || clientY >= bottom) return;
  return { x: clientX - left, y: clientY - top };
}

export function clientToWorld(clientX: number, clientY: number): Point | undefined {
  const point = active && local(active, clientX, clientY);
  return active && point && screenToWorld(active.v, point);
}

export function pickAt(clientX: number, clientY: number): Target | undefined {
  const point = active && local(active, clientX, clientY);
  const target = point && active?.stage.getIntersection(point);
  if (!target || !target.id()) return;
  const name = target.name();
  if (name === 'wall' || name === 'room' || name === 'opening' || name === 'ceiling-zone')
    return { type: name, id: target.id() };
  if (name === 'item') return { type: 'furniture', id: target.id() };
  if (name === 'wall-node') return { type: 'node', id: target.id() };
}

export function useCanvasCommands() {
  const tool = useTransientStore((s) => s.tool);
  const setTool = useTransientStore((s) => s.setTool);
  return useMemo(() => ({ tool, setTool, pickAt, clientToWorld }), [tool, setTool]);
}
