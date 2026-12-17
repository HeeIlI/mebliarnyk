import { afterEach, expect, it, vi, type MockInstance } from 'vitest';
import {
  Color,
  GridHelper,
  Group,
  Line,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { capture } from './scene3d-render';

afterEach(() => vi.unstubAllGlobals());

it('restores the editor renderer and scene when ambient occlusion throws', async () => {
  vi.stubGlobal('Image', class {});
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
    setTimeout(() => callback(0), 0),
  );
  const scene = new Scene();
  const background = new Color('white');
  scene.background = background;
  const grid = new GridHelper();
  const line = new Line();
  scene.add(grid, line);
  const parent = new Group();
  parent.position.x = 2;
  const camera = new PerspectiveCamera(50, 2);
  camera.position.set(1, 2, 3);
  camera.setViewOffset(8, 4, 2, 1, 4, 2);
  parent.add(camera);
  const previous = new WebGLRenderTarget();
  let target: WebGLRenderTarget | null = previous;
  let clear = new Color('red');
  let alpha = 0.4;
  const offscreen = new Map<WebGLRenderTarget, MockInstance>();
  const beauty = vi.fn();
  const error = new Error('AO render failed');
  const fake = {
    autoClear: false,
    getPixelRatio: () => 2,
    getRenderTarget: () => target,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget: (next: WebGLRenderTarget | null) => {
      target = next;
      if (next && next !== previous && !offscreen.has(next)) {
        offscreen.set(next, vi.spyOn(next, 'dispose'));
      }
    },
    getClearColor: (output: Color) => output.copy(clear),
    getClearAlpha: () => alpha,
    setClearColor: (value: Color | number, opacity = 1) => {
      clear = new Color(value);
      alpha = opacity;
    },
    setClearAlpha: (opacity: number) => {
      alpha = opacity;
    },
    clear: () => {},
    render: (drawn: Scene, view: PerspectiveCamera) => {
      if (drawn !== scene) return;
      if (scene.overrideMaterial) throw error;
      beauty(view.position.clone(), { ...view.view }, scene.background, grid.visible);
    },
  };
  await expect(
    capture(fake as unknown as WebGLRenderer, scene, camera, {
      width: 4,
      height: 2,
      quality: 'draft',
      preset: 'evening',
    }),
  ).rejects.toBe(error);
  expect(beauty).toHaveBeenCalledExactlyOnceWith(
    new Vector3(3, 2, 3),
    expect.objectContaining({ enabled: true, offsetX: 2, offsetY: 1 }),
    new Color('#554e52'),
    false,
  );
  expect(scene.background).toBe(background);
  expect(scene.overrideMaterial).toBeNull();
  expect(grid.visible).toBe(true);
  expect(line.visible).toBe(true);
  expect(target).toBe(previous);
  expect(fake.autoClear).toBe(false);
  expect(clear).toEqual(new Color('red'));
  expect(alpha).toBe(0.4);
  expect(offscreen.size).toBe(3);
  for (const dispose of offscreen.values()) expect(dispose).toHaveBeenCalledOnce();
});
