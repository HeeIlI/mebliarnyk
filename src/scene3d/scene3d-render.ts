import {
  AdditiveBlending,
  Color,
  GridHelper,
  HalfFloatType,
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
import type { StillOptions } from './renderStill';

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
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  const target = new WebGLRenderTarget(width, height, { type: HalfFloatType });
  const composer = new EffectComposer(gl, target);
  composer.setPixelRatio(1);
  composer.setSize(width, height);
  composer.renderToScreen = false;
  const pass = new RenderPass(scene, camera);
  const ao = new GTAOPass(scene, camera, width, height);
  ao.updateGtaoMaterial({ radius: 0.32, thickness: 0.16, samples: 8 });
  ao.blendIntensity = 0.48;
  const aa = new SMAAPass();
  const output = new OutputPass();
  const result = new WebGLRenderTarget(width, height, { depthBuffer: false });
  const samples = options.quality === 'draft' ? 1 : 16;
  const sum = new MeshBasicMaterial({
    map: composer.readBuffer.texture,
    blending: AdditiveBlending,
    transparent: true,
    opacity: 1 / samples,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new FullScreenQuad(sum);
  const previous = gl.getRenderTarget();
  const background = scene.background;
  const grid = scene.children.find((child) => child instanceof GridHelper);
  const showGrid = grid?.visible;
  const auto = gl.autoClear;
  const sky = new Color(preset === 'evening' ? '#554e52' : '#f5f4ef');
  try {
    composer.addPass(pass);
    for (let i = 0; i < samples; i++) {
      signal?.throwIfAborted();
      if (samples > 1)
        camera.setViewOffset(
          width,
          height,
          ((i % 4) - 1.5) / 4,
          (Math.floor(i / 4) - 1.5) / 4,
          width,
          height,
        );
      try {
        if (grid) grid.visible = false;
        scene.background = sky;
        composer.render();
        gl.setRenderTarget(composer.writeBuffer);
        gl.autoClear = false;
        // The accumulation buffer must start at zero, even on a light canvas.
        if (!i) {
          const clear = gl.getClearColor(new Color());
          const alpha = gl.getClearAlpha();
          gl.setClearColor(0, 0);
          gl.clear();
          gl.setClearColor(clear, alpha);
        }
        quad.render(gl);
      } finally {
        gl.setRenderTarget(previous);
        gl.autoClear = auto;
        scene.background = background;
        if (grid && showGrid !== undefined) grid.visible = showGrid;
      }
      onProgress?.((i + 1) / (samples + 1));
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    signal?.throwIfAborted();
    camera.clearViewOffset();
    composer.swapBuffers();
    pass.enabled = false;
    composer.addPass(ao);
    composer.addPass(aa);
    composer.render();
    output.render(gl, result, composer.readBuffer, 0, false);
    gl.setRenderTarget(previous);
    const bytes = new Uint8Array(width * height * 4);
    await gl.readRenderTargetPixelsAsync(result, 0, 0, width, height, bytes);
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
  } finally {
    gl.setRenderTarget(previous);
    pass.dispose();
    ao.dispose();
    ao.gtaoMaterial.dispose();
    ao.blendMaterial.dispose();
    aa.dispose();
    output.dispose();
    composer.dispose();
    quad.dispose();
    sum.dispose();
    result.dispose();
  }
}
