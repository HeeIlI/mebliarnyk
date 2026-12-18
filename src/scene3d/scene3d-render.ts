import {
  AdditiveBlending,
  Color,
  GridHelper,
  HalfFloatType,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
  WebGLRenderTarget,
  type Camera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { nextFrameOrAbort, type StillOptions } from './renderStill';

const highQualityJitter = [
  [-1.5, -1.5],
  [0.5, -1.5],
  [-0.5, -0.5],
  [1.5, -0.5],
  [-1.5, 0.5],
  [0.5, 0.5],
  [-0.5, 1.5],
  [1.5, 1.5],
] as const;

export async function capture(
  gl: WebGLRenderer,
  scene: Scene,
  source: Camera,
  options: StillOptions,
) {
  const { width, height, signal, preset, onProgress } = options;
  signal?.throwIfAborted();
  if (!(source instanceof PerspectiveCamera)) throw Error('Потрібна перспективна камера');
  const camera = source.clone();
  source.updateWorldMatrix(true, false);
  source.matrixWorld.decompose(camera.position, camera.quaternion, camera.scale);
  camera.updateMatrix();
  camera.updateMatrixWorld();
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  const projection = camera.projectionMatrix.clone();
  const jitter = new Matrix4();
  const sky = new Color(preset === 'evening' ? '#554e52' : '#f5f4ef');

  function renderOffscreen(background: Scene['background'], render: () => void) {
    const previous = gl.getRenderTarget();
    const cubeFace = gl.getActiveCubeFace();
    const mipLevel = gl.getActiveMipmapLevel();
    const clear = gl.getClearColor(new Color());
    const alpha = gl.getClearAlpha();
    const auto = gl.autoClear;
    const previousBackground = scene.background;
    const overrideMaterial = scene.overrideMaterial;
    const grid = scene.children.find((child) => child instanceof GridHelper);
    const showGrid = grid?.visible;
    try {
      if (grid) grid.visible = false;
      scene.background = background;
      render();
    } finally {
      scene.background = previousBackground;
      scene.overrideMaterial = overrideMaterial;
      if (grid && showGrid !== undefined) grid.visible = showGrid;
      gl.autoClear = auto;
      gl.setClearColor(clear, alpha);
      gl.setRenderTarget(previous, cubeFace, mipLevel);
    }
  }

  const target = new WebGLRenderTarget(width, height, { type: HalfFloatType });
  const resources: { dispose: () => void }[] = [target];
  const bytes = new Uint8Array(width * height * 4);
  try {
    const composer = new EffectComposer(gl, target);
    resources[0] = composer;
    composer.setPixelRatio(1);
    composer.renderToScreen = false;
    const pass = new RenderPass(scene, camera);
    const ao = new GTAOPass(scene, camera, width, height);
    resources.push(pass, ao, ao.gtaoMaterial, ao.blendMaterial);
    ao.updateGtaoMaterial({ radius: 0.32, thickness: 0.16, samples: 8 });
    ao.blendIntensity = 0.48;
    const aa = new SMAAPass();
    resources.push(aa);
    const output = new OutputPass();
    resources.push(output);
    const result = new WebGLRenderTarget(width, height, { depthBuffer: false });
    resources.push(result);
    const offsets = options.quality === 'draft' ? ([[0, 0]] as const) : highQualityJitter;
    const samples = offsets.length;
    const sum = new MeshBasicMaterial({
      map: composer.readBuffer.texture,
      blending: AdditiveBlending,
      transparent: true,
      premultipliedAlpha: true,
      opacity: 1 / samples,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    resources.push(sum);
    const quad = new FullScreenQuad(sum);
    resources.push(quad);
    composer.addPass(pass);
    for (const [i, [x, y]] of offsets.entries()) {
      signal?.throwIfAborted();
      if (samples > 1) {
        camera.projectionMatrix
          .copy(projection)
          .premultiply(jitter.makeTranslation(x / (2 * width), y / (2 * height), 0));
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
      renderOffscreen(sky, () => {
        composer.render();
        gl.setRenderTarget(composer.writeBuffer);
        gl.autoClear = false;
        // The accumulation buffer must start at zero, even on a light canvas.
        if (!i) {
          gl.setClearColor(0, 0);
          gl.clear();
        }
        quad.render(gl);
      });
      onProgress?.((i + 1) / (samples + 1));
      await nextFrameOrAbort(signal);
    }
    signal?.throwIfAborted();
    camera.projectionMatrix.copy(projection);
    camera.projectionMatrixInverse.copy(projection).invert();
    composer.swapBuffers();
    pass.enabled = false;
    composer.addPass(ao);
    composer.addPass(aa);
    // GTAO temporarily hides lines and points without guarding its scene render.
    const visible = new Set<Scene['children'][number]>();
    scene.traverse((object) => {
      if (object.visible && ('isLine' in object || 'isLine2' in object || 'isPoints' in object))
        visible.add(object);
    });
    try {
      renderOffscreen(null, () => {
        gl.autoClear = true;
        composer.render();
        output.render(gl, result, composer.readBuffer, 0, false);
      });
    } finally {
      for (const object of visible) object.visible = true;
    }
    await gl.readRenderTargetPixelsAsync(result, 0, 0, width, height, bytes);
  } finally {
    for (const resource of resources.reverse()) resource.dispose();
  }
  signal?.throwIfAborted();
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Не вдалося створити знімок');
  const image = ctx.createImageData(width, height);
  const stride = width * 4;
  for (let y = 0; y < height; y++)
    image.data.set(bytes.subarray(y * stride, (y + 1) * stride), (height - y - 1) * stride);
  ctx.putImageData(image, 0, 0);
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  signal?.throwIfAborted();
  onProgress?.(1);
  return blob;
}
