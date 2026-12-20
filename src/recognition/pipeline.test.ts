import { it, expect } from 'vitest';
import { detectPlan } from './pipeline';

function sample(columns: number, size: number) {
  const width = columns * size + 32,
    height = size + 32;
  const mask = new Uint8Array(width * height);
  function rect(x: number, y: number, w: number, h: number, ink = 1) {
    for (let j = y; j < y + h; j++) mask.fill(ink, j * width + x, j * width + x + w);
  }
  rect(12, 12, columns * size + 8, 8);
  rect(12, 12 + size, columns * size + 8, 8);
  for (let i = 0; i <= columns; i++) {
    const x = 16 + size * i;
    rect(x - 3, 16, 6, size);
    if (i > 0 && i < columns) {
      rect(x - 3, 60, 6, 40, 0);
      rect(x, 60, 40, 1);
      for (let j = 0; j <= 90; j++) {
        const angle = (j * Math.PI) / 180;
        rect(x + Math.round(40 * Math.cos(angle)), 60 + Math.round(40 * Math.sin(angle)), 1, 1);
      }
    }
  }
  rect(56, 12, 50, 8, 0);
  rect(56, 14, 50, 1);
  rect(56, 18, 50, 1);
  return { mask, width, height };
}
it('matches axis-aligned rooms, doors and windows across 120 deterministic masks', () => {
  for (let i = 0; i < 120; i++) {
    const count = 1 + (i % 4);
    const size = 135 + Math.floor(i / 4) * 3;
    const { mask, width, height } = sample(count, size);
    const proposal = detectPlan(mask, width, height, 20);
    expect(proposal.rooms).toHaveLength(count);
    expect(proposal.walls).toHaveLength(count + 3);
    expect(proposal.openings.filter((o) => o.kind === 'door')).toHaveLength(count - 1);
    expect(proposal.openings.filter((o) => o.kind === 'window')).toHaveLength(1);
    expect(proposal.openings.find((o) => o.kind === 'window')?.widthMm).toBe(1000);
    expect(proposal.walls[0]?.a).toEqual({ x: 320, y: 320 });
  }
});
it('does not invent rooms or a scale for an empty image', () => {
  expect(detectPlan(new Uint8Array(400), 20, 20)).toMatchObject({
    scaleSource: 'unknown',
    walls: [],
    rooms: [],
  });
});
it('estimates a missing scale from the median door span', () => {
  const { mask, width, height } = sample(3, 155);
  expect(detectPlan(mask, width, height)).toMatchObject({
    scaleSource: 'estimated-door',
    mmPerPx: 20,
  });
});
