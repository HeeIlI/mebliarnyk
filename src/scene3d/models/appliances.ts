import { repeat, sides, type Generator } from './parts';

export const appliances: Generator = (id, p, w, h, d, add) => {
  const body = 'body',
    metal = 'fittings';
  if (id === 'radiator') {
    const n = Number(p.sections);
    repeat(n, (f) => add(body, f * w, 0, 0, (w * 0.9) / n, h, d, 10));
    for (const s of sides)
      add(body, 0, s < 0 ? h * 0.1 : h * 0.8, 0, w, h * 0.09, d * 0.7, 'round');
    return;
  }
  if (id === 'shower') {
    const t = p.tray ? h * 0.08 : 0;
    if (t) add(body, 0, 0, 0, w, t, d, 12);
    const n = Number(p.panels);
    repeat(n, (f) => add('glass', f * w, t, d * 0.48, (w * 0.99) / n, h - t, d * 0.04));
    for (const s of sides) {
      add('glass', s * w * 0.49, t, 0, w * 0.02, h - t, d);
      for (const q of sides) add(metal, s * w * 0.49, t, q * d * 0.49, w * 0.02, h - t, d * 0.02);
    }
    add(metal, 0, h * 0.43, d * 0.44, w * 0.04, h * 0.17, d * 0.06);
    return;
  }
  if (id === 'bathtub' || id === 'sink-vanity' || id === 'toilet') {
    const toilet = id === 'toilet',
      sink = id === 'sink-vanity';
    const height = toilet && p.tank ? h * 0.55 : h * 0.91;
    const shape = p.freestanding || toilet ? 'round' : Number(p.edge ?? 16);
    if (toilet && p.tank) add(body, 0, height, -d * 0.38, w, h - height, d * 0.24, 24);
    const n = Number(p.bowls ?? 1);
    add(body, 0, 0, sink ? -d * 0.05 : 0, w, height * 0.78, sink ? d * 0.9 : d, shape);
    if (sink) {
      const drawers = Number(p.drawers);
      repeat(drawers, (_, i) => {
        const rise = (height * 0.78) / drawers;
        add('fronts', 0, rise * i, d * 0.47, w * 0.98, rise * 0.96, d * 0.04, 5);
        add('handles', 0, rise * (i + 0.65), d * 0.495, w * 0.28, rise * 0.08, d * 0.01);
      });
    }
    const rim = toilet ? 'seat' : sink ? 'sink' : body;
    repeat(n, (f) => {
      const width = w / n;
      add(rim, f * w, height * 0.78, 0, width, height * 0.22, d, shape);
      add(rim, f * w, height, 0, width * 0.78, h * 0.005, d * 0.65, 'round', 'ceramic-shadow');
      add(metal, f * w, height, -d * 0.4, width * 0.08, h - height, d * 0.09, 'round');
    });
    return;
  }
  add(body, 0, 0, -d * 0.05, w, p.burners ? h * 0.985 : h, d * 0.9, 8);
  const doors = Number(p.doors ?? 1);
  repeat(doors, (_, i) => {
    const y = (h * i) / doors;
    const pane = id === 'oven' || id === 'stove' || id === 'washer';
    add(p.integrated ? 'front' : body, 0, y, d * 0.435, w * 0.992, (h * 0.99) / doors, d * 0.07, 6);
    if (pane) {
      add(
        'door',
        0,
        h * 0.14,
        d * 0.476,
        w * 0.82,
        h * 0.62,
        d * 0.012,
        id === 'washer' ? 'ball' : 6,
      );
      const racks = Number(p.racks ?? 0);
      repeat(racks, (f) =>
        add('trim', 0, h * (0.45 + 0.48 * f), d * 0.485, w * 0.77, h * 0.01, d * 0.01),
      );
    }
    add('trim', 0, y + (h * 0.8) / doors, d * 0.485, w * 0.7, (h * 0.024) / doors, d * 0.03, 4);
  });
  if (p.burners) {
    const n = Number(p.burners);
    repeat(n, (_, i) =>
      add(
        'trim',
        ((i % 2) - 0.5) * w * 0.46,
        h * 0.985,
        ((Math.floor(i / 2) + 0.5) * d) / Math.ceil(n / 2) - d / 2,
        w * 0.31,
        h * 0.015,
        d * 0.25,
        'round',
      ),
    );
  }
  if (p.controls)
    add(
      'trim',
      0,
      p.controls === 'top' ? h * 0.97 : h * 0.86,
      d * 0.47,
      w * 0.96,
      h * 0.03,
      d * 0.04,
    );
};
