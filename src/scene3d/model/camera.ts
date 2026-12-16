import { mmToMeters as m } from '@/domain';
import { DEFAULT_WALL_HEIGHT_MM, type Bounds } from '@/geometry';
import type { Triple } from './scene';
export type Preset = 'top' | 'perspective';

/** Project all eight corners onto the camera basis; fit both horizontal and vertical FOV. */
export function fitCamera(
  bounds: Bounds | null,
  fov: number,
  aspect: number,
  preset: Preset = 'perspective',
  heightMm = DEFAULT_WALL_HEIGHT_MM,
) {
  const { minX, minY, maxX, maxY } = bounds ?? { minX: -2500, minY: -2500, maxX: 2500, maxY: 2500 };
  const halfWidth = m(maxX - minX) / 2,
    halfDepth = m(maxY - minY) / 2,
    halfHeight = m(heightMm) / 2;
  const target: Triple = [m(minX + maxX) / 2, halfHeight, m(minY + maxY) / 2];
  const azimuth = preset === 'top' ? 0 : Math.PI / 5;
  const altitude = preset === 'top' ? Math.PI / 2 - 0.00001 : Math.PI / 3.4;
  const a = Math.cos(azimuth),
    b = Math.sin(azimuth),
    c = Math.cos(altitude),
    s = Math.sin(altitude);
  const slope = Math.tan((fov * Math.PI) / 360);
  let distance = 0.1;
  for (const x of [-halfWidth, halfWidth])
    for (const y of [-halfHeight, halfHeight])
      for (const z of [-halfDepth, halfDepth]) {
        const across = Math.abs(a * x - b * z),
          depth = b * x + a * z,
          up = Math.abs(c * y - s * depth),
          near = c * depth + s * y;
        distance = Math.max(distance, near + (Math.max(across / aspect, up) * 1.15) / slope);
      }
  const position: Triple = [
    target[0] + distance * c * b,
    target[1] + distance * s,
    target[2] + distance * c * a,
  ];
  return { position, target, distance };
}
