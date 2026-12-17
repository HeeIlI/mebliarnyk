import { MeshStandardMaterial, MeshPhysicalMaterial, BackSide } from 'three';
import { fabric, palette } from './resources';
import { configureShadowFilter } from './lighting';

export const colors: Record<string, string> = {
  ...fabric,
  slab: '#c8bca9',
  ghost: '#8f9ba8',
  ...palette,
  'fabric-neutral': '#88a69b',
  'fabric-white': '#faf2e4',
  'wood-oak': '#c99765',
  'metal-black': '#423f39',
  'metal-white': '#f3f1ea',
  'glass-clear': '#9bbfc9',
  'ceramic-white': '#f8f6ef',
  'ceramic-shadow': '#a7c3cb',
  'plastic-white': '#fffaf3',
  'stone-light': '#dfd8ce',
  'leaf-green': '#45704c',
  'leaf-sage': '#92aa78',
  'light-warm': '#fff2dd',
};
export function materialFor(id: string): MeshStandardMaterial {
  if (id.startsWith('ceiling:')) {
    const result = materialFor(id.slice(8));
    result.side = BackSide;
    return result;
  }
  if (id === 'glass-high')
    return new MeshPhysicalMaterial({ transmission: 0.94, roughness: 0.06, thickness: 0.006 });
  if (id === 'ghost')
    return new MeshStandardMaterial({
      color: colors.ghost,
      transparent: true,
      depthWrite: false,
      opacity: 0.28,
    });
  const metal = id.startsWith('metal-'),
    glass = id === 'glass-clear';
  return configureShadowFilter(
    new MeshStandardMaterial({
      color: Object.hasOwn(colors, id) ? colors[id] : '#ababab',
      roughness: glass ? 0.15 : metal ? 0.3 : 0.78,
      metalness: metal ? 0.78 : 0,
      transparent: glass,
      opacity: glass ? 0.36 : 1,
      depthWrite: !glass,
      emissive: id === 'light-warm' ? '#ffc87a' : id === 'selected' ? palette.glow : 0,
    }),
  );
}
