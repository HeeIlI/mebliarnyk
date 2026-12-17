import { useState } from 'react';
import type { RenderQuality } from './model/lighting';
import type { WallDisplay } from './model/wallDisplay';

export function useSceneControls() {
  const [wallDisplay, setWallDisplay] = useState<WallDisplay>('cutaway');
  const [renderQuality, setRenderQuality] = useState<RenderQuality>('draft');
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [lightPreset, setLightPreset] = useState<'day' | 'evening'>('day');
  return {
    doorsOpen,
    setDoorsOpen,
    lightPreset,
    setLightPreset,
    wallDisplay,
    setWallDisplay,
    renderQuality,
    setRenderQuality,
  };
}
