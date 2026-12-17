import { repeat, type Generator } from './parts';

export const lamps: Generator = (id, p, w, h, d, add) => {
  const body = 'body',
    light = 'diffuser';
  if (id === 'lamp-spot' || id === 'lamp-track') {
    const count = Number(p.spots ?? 1);
    const width = w / count;
    add(body, 0, h * 0.86, 0, w, h * 0.14, d * 0.36, 3);
    repeat(count, (x) => {
      add(body, x * w, h * 0.05, 0, width * 0.88, h * 0.81, d, 'round');
      add(
        light,
        x * w,
        0,
        0,
        width * (0.4 + Number(p['beam-angle'] ?? 40) / 200),
        h * 0.06,
        d * 0.8,
        'round',
      );
    });
    return;
  }
  const shape = p.shade === 'globe' ? 'ball' : p.shade === 'dome' ? 'dome' : 'round';
  const hanging = id === 'lamp-pendant' || id === 'lamp-chandelier';
  const wall = id === 'lamp-wall';
  const size = Math.min(w, d);
  const rise = hanging
    ? Math.max(h * 0.24, h - Math.min(h, Number(p['drop-mm'])))
    : Math.min(h * 0.6, size * 0.82);
  const y = hanging || (wall && !p.uplight) ? 0 : h - rise;
  const stem = Math.min(24, size * 0.09);
  const count = id === 'lamp-chandelier' ? 3 : 1;
  if (wall) add(body, 0, 0, -d * 0.42, w * 0.46, h, d * 0.16, 6);
  else {
    add(body, 0, hanging ? h * 0.96 : 0, 0, w * 0.45, h * 0.04, d * 0.45, 'round');
    add(body, 0, hanging ? rise * 0.5 : 0, 0, stem, h - rise * 0.5, stem, 'round');
  }
  if (count > 1) add(body, 0, rise * 0.6, 0, w * 0.75, Math.min(stem, rise * 0.3), d * 0.09);
  repeat(count, (f) => add(light, f * w, y, 0, w / count, rise, d, shape));
};
