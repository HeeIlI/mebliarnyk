import { Box3, Mesh, Texture, Vector3, type Group } from 'three';
import type { Triple } from '../model/scene';
import { models } from '../../../public/assets/manifest.json';

const paths = new Map(models.map((m) => [m.id, m.file]));
export function resolveModel(id: string) {
  const file = paths.get(id);
  return file ? import.meta.env.BASE_URL + 'assets/' + file : undefined;
}
export function modelFit(source: Triple, target: Triple) {
  const scale: Triple = [target[0] / source[0], target[1] / source[1], target[2] / source[2]];
  const min = Math.min(...scale);
  const approximate = Math.max(...scale) > 1.15 * min;
  if (approximate) scale.fill(min);
  return { scale, approximate };
}
export function modelWarning(id: string, size: Triple) {
  const bbox = models.find((m) => m.id === id)?.bboxMm;
  if (!bbox) return 'Модель недоступна, використано модель категорії';
  return modelFit([bbox.w, bbox.h, bbox.d], size).approximate
    ? 'Умовна модель, пропорції не збігаються'
    : undefined;
}
function dispose(group: Group) {
  const resources = new Set<{ dispose: () => void }>();
  const bitmaps = new Set<ImageBitmap>();
  group.traverse((node) => {
    if (node instanceof Mesh) {
      const mesh = node as Mesh;
      resources.add(mesh.geometry);
      for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        resources.add(mat);
        for (const value of Object.values(mat)) {
          if (!(value instanceof Texture)) continue;
          resources.add(value);
          const image: unknown = value.source.data;
          if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap)
            bitmaps.add(image);
        }
      }
    }
  });
  for (const r of resources) r.dispose();
  for (const bitmap of bitmaps) bitmap.close();
}
async function load(url: string) {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const bounds = new Box3().setFromObject(scene, true);
  const size = bounds.getSize(new Vector3()).toArray();
  if (size.some((length) => !Number.isFinite(length) || length <= 0)) {
    dispose(scene);
    throw new Error('Invalid model bounds');
  }
  const center = bounds.getCenter(new Vector3());
  scene.position.sub(center.setY(bounds.min.y));
  return { scene, size };
}
const cache = new Map<string, { pending: ReturnType<typeof load>; users: number }>();
function cacheModel(url: string) {
  const entry = { pending: load(url), users: 0 };
  cache.set(url, entry);
  void entry.pending.catch(() => cache.delete(url));
  return entry;
}

export function acquireModel(url: string) {
  const entry = cache.get(url) ?? cacheModel(url);
  entry.users++;
  let released = false;
  return {
    pending: entry.pending,
    release() {
      if (released) return;
      released = true;
      if (--entry.users === 0) {
        void entry.pending.then(
          ({ scene }) => {
            if (entry.users === 0 && cache.get(url) === entry) {
              cache.delete(url);
              dispose(scene);
            }
          },
          () => undefined,
        );
      }
    },
  };
}
