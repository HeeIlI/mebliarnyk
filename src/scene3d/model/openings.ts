import type { Opening } from '@/domain';

export function leaves({ door, widthMm }: Opening, open: boolean) {
  if (!door) return [];
  const count = door.leaf === 'double' ? 2 : 1;
  const sliding = door.leaf === 'sliding' || door.leaf === 'pocket';
  const side = door.opensTo === 'pos' ? 1 : -1;
  const clear = widthMm - Math.min(80, widthMm * 0.2);
  return Array.from({ length: count }, (_, i) => {
    const sign = (door.hinge === 'start' ? -1 : 1) * (i ? -1 : 1);
    const width = clear / count;
    return {
      hinge: (sign * clear) / 2,
      center: (-sign * width) / 2,
      width,
      side,
      angle: open && !sliding ? (side * sign * Math.PI) / 2 : 0,
      slide: open && sliding ? sign * width : 0,
    };
  });
}
