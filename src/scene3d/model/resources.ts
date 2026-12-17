import type { Furniture } from '@/domain';

export const fabric = {
  bed: '#9eb6cf',
  sofa: '#61a797',
  table: '#c99261',
  chair: '#d4866d',
  wardrobe: '#b4a38c',
  custom: '#908aa7',
} satisfies Record<Furniture['categoryId'], string>;
export const palette = {
  floor: '#e3c398',
  wall: '#d7d4ce',
  selected: '#199d82',
  glow: '#073d34',
  grid: '#c1cdc4',
  sky: '#fffaf0',
  ground: '#e3dcd5',
};

function probe() {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return gl;
}
export function canCreateWebGLContext(factory: () => unknown = probe) {
  try {
    return Boolean(factory());
  } catch {
    return false;
  }
}
export function disposeAll(resources: { dispose: () => void }[]) {
  for (const resource of new Set(resources)) resource.dispose();
}
export function isClick(from: [number, number], to: [number, number]) {
  return Math.hypot(from[0] - to[0], from[1] - to[1]) < 4;
}
