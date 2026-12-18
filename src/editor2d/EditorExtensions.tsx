import { useTransientStore } from '@/state';
import { useArrangement, type CanvasPointer } from './useArrangement';
import { useUnderlay } from './useUnderlay';
import { useCeiling } from './useCeiling';
import type { Viewport, Size } from './viewport';
import './extensions.css';

export function useEditorExtensions({
  v,
  levelId,
}: {
  v: Viewport;
  levelId: string;
  size: Size;
  host: HTMLElement;
}) {
  const arrange = useArrangement(v, levelId);
  const ceiling = useCeiling(v, levelId);
  const plan = useUnderlay(v, levelId);
  const building = useTransientStore((s) => s.mode === 'build');
  return {
    chooseImage: plan.chooseImage,
    key: (event: KeyboardEvent) => {
      const mode = useTransientStore.getState().mode;
      if (event.code === 'KeyU' && mode === 'build') plan.toggle();
      else if (event.code === 'KeyL' && mode === 'ceiling') ceiling.focusLight();
      else return false;
      return true;
    },
    down: (p: CanvasPointer) => plan.down(p) || ceiling.down(p) || arrange.down(p),
    move: (p: CanvasPointer) => ceiling.move(p) || arrange.move(p),
    up: (p: CanvasPointer) => ceiling.up(p) || arrange.up(p),
    cancel: () => {
      plan.cancel();
      ceiling.cancel();
      arrange.cancel();
    },
    underlay: plan.underlay,
    overlays: (
      <>
        {ceiling.overlays}
        {plan.overlays}
        {arrange.overlays}
      </>
    ),
    controls: (
      <div className="plan-extra">
        {ceiling.controls}
        {building && plan.controls}
        {arrange.controls}
      </div>
    ),
  };
}
