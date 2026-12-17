import { sides, repeat, type Generator } from './parts';

export const decor: Generator = (id, p, w, h, d, add) => {
  if (id === 'plant') {
    add('pot', 0, 0, 0, w * 0.55, h * 0.34, d * 0.55, 'foot');
    add('pot', 0, h * 0.31, 0, w * 0.6, h * 0.05, d * 0.6, 'round');
    add('leaves', 0, h * 0.34, 0, w * 0.12, h * 0.66, d * 0.12, 'leaf');
    for (const s of sides) {
      add('leaves', s * w * 0.31, h * 0.53, 0, w * 0.38, h * 0.24, d * 0.27, 'leaf');
      add('leaves', 0, h * 0.44, s * d * 0.31, w * 0.26, h * 0.27, d * 0.38, 'leaf');
    }
    repeat(Number(p.stems), (f, i) => {
      const x = Math.sin(f * 6.28) * w * 0.28,
        z = Math.cos(f * 6.28) * d * 0.28;
      const y = h * (0.4 + (i % 4) * 0.08);
      add('leaves', x * 0.75, h * 0.34, z * 0.75, w * 0.024, y - h * 0.25, d * 0.024);
      add(
        'leaves',
        x,
        y,
        z,
        w * 0.32,
        h * 0.31,
        d * 0.31,
        'leaf',
        i % 2 ? 'leaf-sage' : 'leaf-green',
      );
    });
  } else if (id === 'rug') {
    add('pile', 0, 0, 0, w, h, d, p.round ? 'round' : 5);
    if (p.fringe)
      for (const s of sides)
        repeat(30, (f) => add('pile', f * w, 0, s * d * 0.48, w * 0.02, h * 0.5, d * 0.04));
  } else if (id === 'curtain') {
    add('rail', 0, h * 0.97, 0, w, h * 0.03, d * 0.4, 3);
    const n = Number(p.panels),
      folds = Number(p.folds);
    repeat(n, (x) =>
      repeat(folds, (f, i) =>
        add(
          'fabric',
          x * w + (f * w) / n,
          0,
          folds === 1 ? 0 : ((i % 2) - 0.5) * d * 0.3,
          w / n / folds,
          h * 0.97,
          folds === 1 ? d : d * 0.7,
        ),
      ),
    );
  } else {
    const shape = p.round ? 'ball' : 4;
    if (p.framed) add('frame', 0, 0, -d * 0.04, w, h, d * 0.92, shape);
    const k = p.framed ? 0.91 : 1;
    add(
      id === 'mirror' ? 'mirror' : 'artwork',
      0,
      ((1 - k) * h) / 2,
      id === 'wall-art' ? (p.framed ? d * 0.42 : -d * 0.04) : p.framed ? d * 0.45 : 0,
      w * k,
      h * k,
      id === 'wall-art' ? (p.framed ? d * 0.05 : d * 0.92) : p.framed ? d * 0.1 : d,
      shape,
    );
    if (id === 'wall-art')
      add('artwork', 0, h * 0.25, d * 0.46, w * 0.48, h * 0.56, d * 0.08, 'ball', 'leaf-sage');
  }
};
