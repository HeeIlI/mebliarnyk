import { sides, repeat, type Generator } from './parts';

export const comfort: Generator = (id, p, w, h, d, add) => {
  const fabric = 'upholstery';
  if (id === 'pouf') {
    const edge = Number(p.edge);
    const shape = p.round ? 'round' : edge;
    add(fabric, 0, 0, 0, w * 0.97, h * 0.74, d * 0.97, shape);
    add(fabric, 0, h * 0.74, 0, w, h * 0.26, d, shape);
    return;
  }
  if (id.includes('bed') || id === 'crib') {
    const crib = id === 'crib',
      bunk = id === 'bunk-bed';
    const rail = Math.min(45, w * 0.045, d * 0.045);
    const layers = bunk ? 2 : 1;
    const panel = p.headboard ? Math.min(90, d * 0.09) : rail;
    const width = w - 2 * rail;
    const depth = d - panel - rail;
    const center = (panel - rail) / 2;
    for (const s of sides) {
      for (const t of sides)
        add(
          'frame',
          (s * (w - rail)) / 2,
          0,
          (t * (d - rail)) / 2,
          rail,
          bunk || crib ? h : h * 0.3,
          rail,
          4,
        );
      if (crib) {
        add('frame', (s * (w - rail)) / 2, h * 0.94, 0, rail, h * 0.06, d, 4);
        const count = Number(p.slats);
        repeat(count, (f) =>
          add(
            'frame',
            (s * (w - rail)) / 2,
            h * 0.24,
            f * depth,
            rail * 0.65,
            h * 0.7,
            Math.min(26, (depth / count) * 0.55),
          ),
        );
        add('frame', 0, h * 0.24, (s * (d - rail)) / 2, width, h * 0.76, rail, 4);
      }
    }
    if (p.headboard) add('frame', 0, h * 0.12, (panel - d) / 2, w, h * 0.88, panel, 20);
    if (p.guard) add('frame', -w / 2 + rail / 2, h * 0.32, -d * 0.2, rail, h * 0.68, d * 0.6, 6);
    for (let i = 0; i < layers; i++) {
      const y = bunk ? h * (0.05 + i * 0.56) : h * 0.12;
      const t = bunk ? h * 0.09 : crib ? h * 0.14 : p.headboard || p.guard ? h * 0.2 : h * 0.32;
      add('frame', 0, y, 0, w, t, d, 5);
      add('mattress', 0, y + t, center, width, t, depth, 40);
      const top = y + 2 * t;
      const blanket = !bunk && !crib && !p.headboard && !p.guard ? h - top : t * 0.5;
      add('bedding', 0, top, center + depth * 0.15, width, blanket, depth * 0.7, 36);
      const pillows = Number(p.pillows ?? 1);
      repeat(pillows, (f) =>
        add(
          'bedding',
          f * width,
          top,
          center - depth * 0.34,
          (width * 0.92) / pillows,
          blanket,
          depth * 0.25,
          60,
          'fabric-white',
        ),
      );
    }
    if (bunk) {
      const x = (p.ladder === 'left' ? -1 : 1) * w * 0.32;
      for (const side of sides)
        add('frame', x + side * w * 0.12, 0, (d - rail) / 2, rail, h * 0.86, rail, 3);
      repeat(5, (f) =>
        add('frame', x, (f + 0.5) * h * 0.8, (d - rail) / 2, w * 0.24, h * 0.02, rail),
      );
    }
    return;
  }
  const corner = id === 'sofa-corner';
  const n = Number(p.seats ?? 1);
  const depth = corner ? d * 0.59 : d;
  const foot = p.legs === 'none' ? 0 : Math.min(110, h * 0.14);
  const seat = Math.min(440, h * 0.55);
  const arm = Math.min(150, w * 0.13);
  const left = p.arms === 'left' || p.arms === 'both' ? arm : 0;
  const right = p.arms === 'right' || p.arms === 'both' ? arm : 0;
  const width = (w - left - right) / n;
  const back = Math.min(220, depth * 0.26);
  const pad = p.cushions ? seat * 0.31 : 0;
  const base = seat - pad;
  function platform(x: number, breadth: number, length: number) {
    const z = (length - d) / 2;
    add(fabric, x, foot, z, breadth, base - foot, length, 36);
    if (foot) {
      const leg = Math.min(p.legs === 'metal' ? 26 : 58, breadth * 0.14, length * 0.14);
      for (const s of sides)
        for (const t of sides)
          add(
            'legs',
            x + s * (breadth / 2 - leg),
            0,
            z + t * (length / 2 - leg),
            leg,
            foot,
            leg,
            p.legs === 'wood' ? 'foot' : 'round',
            p.legs === 'metal' ? 'metal-black' : undefined,
          );
    }
  }
  platform(0, w, depth);
  if (left)
    add(
      fabric,
      (left - w) / 2,
      base,
      (depth + back - d) / 2,
      left,
      h * 0.74 - base,
      depth - back,
      45,
    );
  if (right)
    add(
      fabric,
      (w - right) / 2,
      base,
      (depth + back - d) / 2,
      right,
      h * 0.74 - base,
      depth - back,
      45,
    );
  add(fabric, 0, base, (back - d) / 2, w, (p.cushions ? 0.86 : 1) * h - base, back, 40);
  repeat(n, (f, i) => {
    const x = f * width * n + (left - right) / 2;
    const chaise = corner && i === (p.chaise === 'right' ? n - 1 : 0);
    const end = chaise ? d : depth;
    if (chaise) platformExtension(x, width);
    if (pad) {
      add(fabric, x, base, (end + back - d) / 2, width * 0.99, pad, end - back, 52);
      add(fabric, x, seat, -d / 2 + back * 1.29, width * 0.99, h - seat, back * 0.65, 65);
    }
  });
  function platformExtension(x: number, breadth: number) {
    const length = d - depth;
    add(fabric, x, foot, depth / 2, breadth, base - foot, length, 36);
    if (foot)
      for (const s of sides)
        add(
          'legs',
          x + s * breadth * 0.32,
          0,
          d * 0.41,
          breadth * 0.09,
          foot,
          length * 0.1,
          p.legs === 'wood' ? 'foot' : 'round',
          p.legs === 'metal' ? 'metal-black' : undefined,
        );
  }
};
