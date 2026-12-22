import { expect, it } from 'vitest';
import { boxes, door, windowOpening } from './opening';
it('leaves a door gap and a window sill with exact remaining area', () => {
  for (const o of [door, windowOpening]) {
    const parts = boxes(3600, 2700, o);
    expect(parts).toHaveLength(o.kind === 'door' ? 3 : 4);
    expect(parts.reduce((sum, b) => sum + b.width * b.height, 0)).toBe(
      3600 * 2700 - o.widthMm * o.heightMm,
    );
    for (const b of parts)
      expect(
        b.x + b.width <= o.offsetMm ||
          b.x >= o.offsetMm + o.widthMm ||
          b.y + b.height <= o.sillMm ||
          b.y >= o.sillMm + o.heightMm,
      ).toBe(true);
  }
});
it('omits a zero-width jamb and rejects overshoot', () => {
  expect(boxes(3600, 2700, { ...door, offsetMm: 0 })).toHaveLength(2);
  expect(() => boxes(3600, 2700, { ...door, offsetMm: 3000 })).toThrow(RangeError);
});
