import { ready } from './model/ready';
import type { Camera, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
export type StillOptions = {
  width: number;
  height: number;
  preset?: 'day' | 'evening';
  quality?: 'draft' | 'high';
  camera?: PerspectiveCamera;
  signal?: AbortSignal;
  onProgress?: (ratio: number) => void;
};
export type CaptureSettings = Pick<StillOptions, 'preset' | 'quality'>;
let active:
  | {
      lightPreset: 'day' | 'evening';
      configure: (settings: CaptureSettings | null) => void;
      gl: WebGLRenderer;
      scene: Scene;
      camera: Camera;
      invalidate: () => void;
    }
  | undefined;
export function bindRenderer(context: NonNullable<typeof active>) {
  active = context;
  return () => {
    if (active === context) active = undefined;
  };
}
let running = false;
export async function renderStill(options: StillOptions) {
  const { width, height, signal } = options;
  signal?.throwIfAborted();
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    width > 3840 ||
    height < 1 ||
    height > 2160
  )
    throw new RangeError('Неприпустимий розмір знімка');
  const context = active;
  if (!context || running) throw Error('Відкрийте 3D та дочекайтеся завершення рендера.');
  running = true;
  try {
    const { capture } = await import('./scene3d-render');
    signal?.throwIfAborted();
    const settings: CaptureSettings = {
      quality: options.quality ?? 'high',
      preset: options.preset ?? context.lightPreset,
    };
    context.configure(settings);
    do {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      signal?.throwIfAborted();
    } while (
      active === context &&
      (context.scene.userData.captureReady !== settings || !ready(context.scene))
    );
    if (context !== active) throw Error('Вікно 3D закрито');
    return await capture(context.gl, context.scene, options.camera ?? context.camera, {
      ...options,
      ...settings,
    });
  } finally {
    running = false;
    context.configure(null);
    context.invalidate();
  }
}
