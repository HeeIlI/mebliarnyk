import { repeat, sides, type Generator } from './parts';

export const dining: Generator = (id, p, w, h, d, add) => {
  const chair = id === 'chair',
    office = id === 'office-chair',
    stool = id === 'bar-stool';
  const table = !chair && !office && !stool;
  const back = !stool || p.backrest;
  const y = table ? h : back ? Math.min(Number(p['seat-height-mm']), h * 0.75) : h;
  const t = table ? Math.min(Number(p['top-thickness-mm']), h * 0.2) : Math.min(64, y * 0.2);
  const metal = p.legs === 'metal';
  const leg = Math.min(metal ? 28 : 56, w * 0.085, d * 0.085);
  const shape = p.round ? 'round' : chair ? 0 : 8;
  if (office || (p.round && table) || stool) {
    const slot = office ? 'base' : 'legs';
    const foot = (y - t) * 0.14;
    const diameter = Math.min(w, d) * 0.16;
    add(slot, 0, 0, 0, w * 0.72, foot, d * 0.72, 'round');
    add(slot, 0, foot, 0, diameter, y - t - foot, diameter, 'round');
    if (stool) add(slot, 0, y * 0.28, 0, w * 0.6, y * 0.035, d * 0.6, 'round');
  } else if (p.legs === 'none' && table) {
    add('legs', 0, 0, 0, w * 0.6, y - t, d * 0.6, shape);
  } else if (p.legs !== 'none') {
    for (const s of sides)
      for (const a of sides)
        add(
          'legs',
          s * w * 0.39,
          0,
          a * d * 0.39,
          leg,
          y - t,
          leg,
          chair ? 0 : metal ? 'round' : 'foot',
          metal ? 'metal-black' : undefined,
        );
  }
  add(table ? 'top' : 'upholstery', 0, y - t, 0, w, t, d, shape);
  if (table) {
    if (p.shelf) add('top', 0, y * 0.24, 0, w * 0.9, t, d * 0.9, shape);
    const drawers = Number(p.drawers ?? 0);
    repeat(drawers, (f) =>
      add(
        'fronts',
        f * w * 0.66,
        h * 0.62,
        d * 0.07,
        (w * 0.64) / drawers,
        h * 0.38 - t,
        d * 0.86,
        4,
      ),
    );
    return;
  }
  if (back) add('upholstery', 0, y, -d * 0.43, w * 0.96, h - y, d * 0.14, chair ? 0 : 40);
  if (p.arms)
    for (const side of sides) {
      if (p.arms === true || p.arms === 'both' || p.arms === (side < 0 ? 'left' : 'right')) {
        add('upholstery', side * w * 0.44, y, -d * 0.04, w * 0.11, (h - y) * 0.48, d * 0.72, 14);
      }
    }
};
