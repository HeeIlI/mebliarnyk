import {
  BoxGeometry,
  TextureLoader,
  SRGBColorSpace,
  RepeatWrapping,
  type Texture,
  type MeshStandardMaterial,
} from 'three';
import { mmToMeters } from '@/domain';
import { textures } from '../../../public/assets/manifest.json';
import { colors, materialFor } from './materials';
import { disposeAll } from './resources';

const aliases = new Map([
  ['wood-oak', 'white-oak-veneer'],
  ['wood-ash', 'ash-veneer'],
  ['wood-walnut', 'walnut-veneer'],
  ['fabric-linen', 'rough-linen'],
  ['fabric-boucle', 'wool-boucle'],
  ['fabric-velvet', 'velour-velvet'],
  ['floor', 'wood-floor'],
]);
const warned = new Set<string>();
export function createAssets(
  load: (url: string) => Promise<Texture> = (url) => new TextureLoader().loadAsync(url),
) {
  const cube = new BoxGeometry();
  const cache = new Map<string, MeshStandardMaterial>();
  const maps = new Map<string, Promise<Texture>>();
  const pending = new Set<string>();
  let generation = 0;
  function finish(id: string) {
    const previous = cache.get(id);
    if (previous) return previous;
    const material = materialFor(id);
    cache.set(id, material);
    pending.add(id);
    return material;
  }
  function prepare(max: number, notify: (message: string) => void) {
    const jobs = [...pending];
    pending.clear();
    if (!jobs.length) return;
    const version = generation;
    return Promise.all(
      jobs.map(async (key) => {
        const id = key.replace(/^ceiling:/, '');
        const item = textures.find((t) => t.id === (aliases.get(id) ?? id));
        function warn() {
          if (warned.has(id) || version !== generation) return;
          warned.add(id);
          notify('Недоступний матеріал «' + id + '». Використано базовий колір.');
        }
        if (!item) {
          if (!Object.hasOwn(colors, id) && id !== 'glass-high') warn();
          return;
        }
        const material = cache.get(key);
        if (!material) return;
        const get = (map: keyof typeof item.files) => {
          const path = item.files[map];
          const previous = maps.get(path);
          if (previous) return previous;
          const texture = load(import.meta.env.BASE_URL + 'assets/' + path).then((t) => {
            t.wrapS = t.wrapT = RepeatWrapping;
            if (map === 'base') t.colorSpace = SRGBColorSpace;
            t.anisotropy = Math.max(1, Math.floor(max / 2));
            t.repeat.set(1 / mmToMeters(item.tileMm.w), 1 / mmToMeters(item.tileMm.h));
            t.needsUpdate = true;
            return t;
          });
          maps.set(path, texture);
          return texture;
        };
        try {
          const [base, normal, orm] = await Promise.all([get('base'), get('normal'), get('orm')]);
          if (version !== generation) return;
          material.color.set(0xffffff);
          material.map = base;
          material.normalMap = normal;
          material.aoMap = material.roughnessMap = material.metalnessMap = orm;
          material.roughness = material.metalness = 1;
          material.needsUpdate = true;
        } catch {
          warn();
        }
      }),
    );
  }
  function dispose() {
    generation++;
    disposeAll([cube, ...cache.values()]);
    for (const value of maps.values())
      void value.then(
        (t) => t.dispose(),
        () => undefined,
      );
    maps.clear();
    for (const key of cache.keys()) pending.add(key);
  }
  return { cube, finish, prepare, dispose };
}
export type Assets = ReturnType<typeof createAssets>;
