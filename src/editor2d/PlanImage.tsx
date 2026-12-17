import { useEffect, useState } from 'react';
import type { Underlay } from '@/domain';
import { useTransientStore } from '@/state';
import { Shape } from './konva';
import { worldToScreen, type Viewport } from './viewport';
import type { ImageStore } from './useUnderlay';
const ui = useTransientStore.getState;
export function PlanImage({ u, v, images }: { u: Underlay; v: Viewport; images?: ImageStore }) {
  const [image, setImage] = useState<HTMLImageElement>();
  useEffect(() => {
    let disposed = false,
      url: string | undefined;
    async function load() {
      const src = await images?.getBlobUrl(u.blobId);
      if (!src) throw Error();
      if (disposed) {
        URL.revokeObjectURL(src);
        return;
      }
      url = src;
      const img = new Image();
      img.src = src;
      await img.decode();
      if (!disposed) setImage(img);
    }
    void load().catch(() => {
      if (!disposed) ui().notify('Зображення підкладки недоступне на цьому пристрої.');
    });
    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [u.blobId, images]);
  if (!image || !u.visible) return null;
  return (
    <Shape
      {...worldToScreen(v, u.origin)}
      rotation={u.rotationDeg}
      opacity={u.opacity}
      perfectDrawEnabled={false}
      listening={false}
      sceneFunc={(ctx) =>
        ctx.drawImage(
          image,
          0,
          0,
          u.widthPx * u.mmPerPx * v.scale,
          u.heightPx * u.mmPerPx * v.scale,
        )
      }
    />
  );
}
