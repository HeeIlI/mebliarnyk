import { Opening } from '@/domain';
export const door = Opening.parse({
  id: 'door',
  wallId: 'back',
  kind: 'door',
  offsetMm: 900,
  widthMm: 900,
  heightMm: 2100,
  sillMm: 0,
});
export const windowOpening = Opening.parse({
  id: 'window',
  wallId: 'left',
  kind: 'window',
  offsetMm: 1200,
  widthMm: 1400,
  heightMm: 1200,
  sillMm: 850,
});

// Wall-local coordinates. The opening offset is measured from the start axis to the first jamb.
export function boxes(length: number, height: number, input: Opening) {
  const { offsetMm: left, widthMm: width, sillMm: bottom, heightMm: gap } = Opening.parse(input);
  const right = left + width,
    top = bottom + gap;
  if (right > length || top > height) throw new RangeError('Opening is outside the wall');
  return [
    { x: 0, y: 0, width: left, height },
    { x: right, y: 0, width: length - right, height },
    { x: left, y: 0, width, height: bottom },
    { x: left, y: top, width, height: height - top },
  ].filter((p) => p.width > 0 && p.height > 0);
}
