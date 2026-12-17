import { Vector3 } from 'three';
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
export type CaptureSettings = Pick<StillOptions, 'preset' | 'quality'> & { eye?: Vector3 };

export function viewPosition(scene: Scene, camera: Camera): Vector3 {
  const capture = scene.userData.captureReady as CaptureSettings | undefined;
  return capture?.eye ?? camera.position;
}
type RendererContext = {
  lightPreset: 'day' | 'evening';
  configure: (settings: CaptureSettings | null) => void;
  gl: WebGLRenderer;
  scene: Scene;
  camera: Camera;
  invalidate: () => void;
};
let active: (RendererContext & { lifetime: AbortController }) | undefined;
let running = false;

export function bindRenderer(context: RendererContext) {
  const binding = { ...context, lifetime: new AbortController() };
  const close = (controller: AbortController) => controller.abort(Error('Вікно 3D закрито'));
  if (active) close(active.lifetime);
  active = binding;
  return () => {
    if (active === binding) active = undefined;
    close(binding.lifetime);
  };
}

export function nextFrameOrAbort(signal?: AbortSignal) {
  signal?.throwIfAborted();
  return new Promise<void>((resolve) => {
    const frame = requestAnimationFrame(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    });
    function abort() {
      cancelAnimationFrame(frame);
      resolve();
    }
    signal?.addEventListener('abort', abort, { once: true });
  });
}

export async function renderStill(options: StillOptions) {
  const { width, height } = options;
  options.signal?.throwIfAborted();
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
  const signal = options.signal
    ? AbortSignal.any([options.signal, context.lifetime.signal])
    : context.lifetime.signal;
  running = true;
  let configured = false;
  try {
    const { capture } = await import('./scene3d-render');
    signal?.throwIfAborted();
    const settings: CaptureSettings = {
      quality: options.quality ?? 'high',
      eye: options.camera?.getWorldPosition(new Vector3()),
      preset: options.preset ?? context.lightPreset,
    };
    configured = true;
    context.configure(settings);
    do {
      await nextFrameOrAbort(signal);
      signal.throwIfAborted();
    } while (context.scene.userData.captureReady !== settings || !ready(context.scene));
    return await capture(context.gl, context.scene, options.camera ?? context.camera, {
      ...options,
      ...settings,
      signal,
    });
  } finally {
    running = false;
    if (configured) {
      context.configure(null);
      context.invalidate();
    }
  }
}
