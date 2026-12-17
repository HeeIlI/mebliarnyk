import { afterEach, expect, it, vi } from 'vitest';
import { PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import { bindRenderer, renderStill, viewPosition } from './renderStill';
import { capture } from './scene3d-render';

vi.mock('./scene3d-render', () => ({ capture: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function bind(lightPreset: 'day' | 'evening' = 'day') {
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  const configure = vi.fn((settings: unknown) => {
    scene.userData.captureReady = settings;
  });
  const invalidate = vi.fn();
  const release = bindRenderer({
    lightPreset,
    configure,
    gl: {} as WebGLRenderer,
    scene,
    camera,
    invalidate,
  });
  return { scene, camera, configure, invalidate, release };
}

it('uses the requested quality and camera with the current lighting preset by default', async () => {
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
    setTimeout(() => callback(0), 0),
  );
  const { configure, invalidate, release } = bind('evening');
  const camera = new PerspectiveCamera();
  const image = new Blob();
  vi.mocked(capture).mockResolvedValue(image);
  try {
    await expect(renderStill({ width: 4, height: 2, quality: 'draft', camera })).resolves.toBe(
      image,
    );
    expect(vi.mocked(capture).mock.calls[0]?.[2]).toBe(camera);
    expect(vi.mocked(capture).mock.calls[0]?.[3]).toMatchObject({
      width: 4,
      height: 2,
      preset: 'evening',
      quality: 'draft',
    });
    expect(configure).toHaveBeenLastCalledWith(null);
    expect(invalidate).toHaveBeenCalledOnce();
  } finally {
    release();
  }
});

it('cancels and restores the scene while the browser is withholding animation frames', async () => {
  const frame = vi.fn(() => 3);
  const cancelFrame = vi.fn();
  vi.stubGlobal('requestAnimationFrame', frame);
  vi.stubGlobal('cancelAnimationFrame', cancelFrame);
  const { configure, invalidate, release } = bind();
  const controller = new AbortController();
  try {
    const result = renderStill({ width: 4, height: 2, signal: controller.signal });
    await vi.waitFor(() => expect(frame).toHaveBeenCalledOnce());
    controller.abort();
    await expect(result).rejects.toBe(controller.signal.reason);
    expect(cancelFrame).toHaveBeenCalledWith(3);
    expect(configure).toHaveBeenLastCalledWith(null);
    expect(invalidate).toHaveBeenCalledOnce();
    expect(capture).not.toHaveBeenCalled();
  } finally {
    release();
  }
});

it('cancels a pending capture when its viewport is unbound', async () => {
  const frame = vi.fn(() => 8);
  const cancelFrame = vi.fn();
  vi.stubGlobal('requestAnimationFrame', frame);
  vi.stubGlobal('cancelAnimationFrame', cancelFrame);
  const { release } = bind();
  const result = renderStill({ width: 4, height: 2 });
  try {
    await vi.waitFor(() => expect(frame).toHaveBeenCalledOnce());
  } finally {
    release();
  }
  await expect(result).rejects.toThrow('Вікно 3D закрито');
  expect(cancelFrame).toHaveBeenCalledWith(8);
  expect(capture).not.toHaveBeenCalled();
});

it('uses the capture eye only while preparing a custom viewpoint', () => {
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  const eye = new Vector3(1, 2, 3);
  scene.userData.captureReady = { eye };
  expect(viewPosition(scene, camera)).toBe(eye);
  scene.userData.captureReady = null;
  expect(viewPosition(scene, camera)).toBe(camera.position);
});
