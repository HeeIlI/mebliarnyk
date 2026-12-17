import { useState } from 'react';
import type { RenderQuality } from './model/lighting';
import type { WallDisplay } from './model/wallDisplay';

export function useSceneControls() {
  const [wallDisplay, setWallDisplay] = useState<WallDisplay>('cutaway');
  const [renderQuality, setRenderQuality] = useState<RenderQuality>('draft');
  return { wallDisplay, setWallDisplay, renderQuality, setRenderQuality };
}
