import { mmToMeters as m, type Opening } from '@/domain';
import { leaves } from './model/openings';
import type { Assets } from './model/assets';

export function OpeningMesh({
  o,
  thickness,
  assets,
  open,
  high,
}: {
  o: Opening;
  thickness: number;
  assets: Assets;
  open: boolean;
  high: boolean;
}) {
  if (o.kind === 'passage') return null;
  const w = o.widthMm,
    h = o.heightMm,
    t = thickness;
  const frame = o.frameMaterialId ?? (o.door ? 'wood-oak' : 'plastic-white');
  const jamb = Math.min(o.door ? 40 : 55, w * 0.1, h * 0.1);
  const depth = Math.min(85, t);
  function box(
    key: string,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    d: number,
    mat = frame,
  ) {
    return (
      <mesh
        key={key}
        geometry={assets.cube}
        material={assets.finish(mat)}
        position={[m(x), m(y), m(z)]}
        scale={[m(width), m(height), m(d)]}
        castShadow={!mat.startsWith('glass') && Math.min(width, height, d) >= 30}
        receiveShadow
        userData={{ entityId: o.id }}
      />
    );
  }
  const sections = o.window?.sections ?? 1;
  const paneWidth = (w - 2 * jamb) / sections;
  const balcony = o.window?.type === 'balcony';
  return (
    <group dispose={null} position={[m(o.offsetMm + w / 2), m(o.sillMm), 0]}>
      {[-1, 1].map((s) =>
        box('side' + s, (s * (w - jamb)) / 2, h / 2, 0, jamb, h, o.door ? t : depth),
      )}
      {box('head', 0, h - jamb / 2, 0, w - 2 * jamb, jamb, o.door ? t : depth)}
      {o.door &&
        [-1, 1].flatMap((s) => [
          box('trim' + s, 0, h + jamb / 2, s * (t / 2 + 6), w + 2 * jamb, jamb, 12),
          ...[-1, 1].map((a) =>
            box('trim' + s + a, (a * (w + jamb)) / 2, h / 2, s * (t / 2 + 6), jamb, h, 12),
          ),
        ])}
      {leaves(o, open).map(({ hinge, center, width, side, angle, slide }) => {
        const z =
          o.door?.leaf === 'sliding'
            ? side * (t / 2 + 36)
            : o.door?.leaf === 'pocket'
              ? 0
              : side * (t / 2 - 18);
        const handle = center * 1.72;
        return (
          <group
            key={hinge}
            name={'hinge:' + o.id}
            position={[m(hinge + slide), 0, m(z)]}
            rotation={[0, angle, 0]}
          >
            {box('leaf', center, (h - jamb) / 2, 0, width * 0.993, h - jamb, Math.min(36, t))}
            {[-1, 1].map((s) =>
              box(
                'handle' + s,
                handle,
                Math.min(1000, h * 0.48),
                s * 29,
                Math.min(116, width * 0.24),
                18,
                26,
                'metal-black',
              ),
            )}
          </group>
        );
      })}
      {o.window && (
        <>
          {box('base', 0, jamb / 2, 0, w - 2 * jamb, jamb, depth)}
          {!balcony &&
            [-1, 1].map((s) =>
              box(
                'sill' + s,
                0,
                -12,
                s * (t / 2 + 35),
                w + 60,
                24,
                100,
                s === 1 ? 'stone-light' : 'metal-white',
              ),
            )}
          {Array.from({ length: sections }, (_, i) => {
            const x = (i + 0.5 - sections / 2) * paneWidth;
            const offset = o.window?.type === 'sliding' ? ((i % 2) - 0.5) * depth * 0.44 : 0;
            return (
              <group key={i}>
                {i > 0 &&
                  box(
                    'post',
                    x - paneWidth / 2,
                    h / 2,
                    0,
                    Math.min(jamb, paneWidth * 0.2),
                    h - 2 * jamb,
                    depth,
                  )}
                {box(
                  'glass',
                  x,
                  h / 2,
                  offset,
                  paneWidth,
                  h - 2 * jamb,
                  6,
                  high ? 'glass-high' : 'glass-clear',
                )}
                {o.window?.type !== 'fixed' &&
                  box(
                    'latch',
                    x + paneWidth * 0.42,
                    h * 0.48,
                    depth / 2,
                    14,
                    Math.min(120, h * 0.18),
                    24,
                    'metal-black',
                  )}
                {o.window?.type === 'tilt-turn' &&
                  box('rail', x, h * 0.75, 0, paneWidth, jamb * 0.65, depth)}
              </group>
            );
          })}
        </>
      )}
    </group>
  );
}
