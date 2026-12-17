import type { CommandResult } from '@/state';
import { commandMessages, useTransientStore } from '@/state';
import type { Point } from '@/domain';
import type Konva from 'konva';

export type CanvasPointer = {
  point: Point;
  screen: Point;
  event: PointerEvent;
  target?: Konva.Node;
};

export function report(result: CommandResult) {
  useTransientStore.getState().notify(result.ok ? '' : commandMessages[result.reason]);
  return result.ok;
}
