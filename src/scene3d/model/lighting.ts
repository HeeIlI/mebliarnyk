import { ShaderChunk, type MeshStandardMaterial } from 'three';
import { mmToMeters } from '@/domain';
import type { Bounds } from '@/geometry';
import type { Triple } from './scene';

export const renderPresets = {
  draft: { maxDpr: 1.5, shadowSize: 2048, exposure: 1.1, environment: 0.65 },
  high: { maxDpr: 2, shadowSize: 4096, exposure: 1.1, environment: 0.65 },
};
export type RenderQuality = keyof typeof renderPresets;

export function configureShadowFilter(material: MeshStandardMaterial) {
  const filter = ShaderChunk.shadowmap_pars_fragment.replace(
    '// Hardware PCF with LinearFilter gives us 4-tap filtering per sample',
    `if ( shadowRadius == 0.0 ) {
      return mix( 1.0, texture( shadowMap, shadowCoord.xyz ), shadowIntensity );
    }`,
  );
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <shadowmap_pars_fragment>',
      filter,
    );
  };
  return material;
}

export function fitSunShadow(bounds: Bounds, heightMm: number) {
  const { minX, minY, maxX, maxY } = bounds;
  const target: Triple = [
    mmToMeters(maxX + minX) / 2,
    mmToMeters(heightMm) / 2,
    mmToMeters(maxY + minY) / 2,
  ];
  // A padded bounding sphere fits the plan regardless of the light's direction.
  const radius =
    Math.hypot(mmToMeters(maxX - minX) / 2, target[1], mmToMeters(maxY - minY) / 2) + 0.5;
  const position: Triple = [target[0] - radius, target[1] + radius * 2, target[2] + radius];
  return { target, position, radius };
}
