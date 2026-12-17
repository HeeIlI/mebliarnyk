import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { budgetFixtureLights } from './fixtureLights';

it('keeps eight regular lamps and the current room chandelier across visible floors', () => {
  const camera = new Vector3();
  const candidate = (x: number, levelId = 'lower', roomId?: string) => ({
    position: new Vector3(x, 0, 0),
    levelId,
    roomId,
  });
  const lamps = Array.from({ length: 9 }, (_, i) => candidate(i + 1));
  const otherFloor = candidate(0, 'upper', 'upper-room');
  const shadow = candidate(10, 'lower', 'lower-room');
  const lights = [otherFloor, ...lamps, shadow];

  expect(budgetFixtureLights(lights, camera, new Set(['lower']), 'lower-room')).toEqual({
    regular: lamps.slice(0, 8),
    shadow,
  });
  expect(budgetFixtureLights(lights, camera, new Set(['lower', 'upper']), undefined)).toEqual({
    regular: [otherFloor, ...lamps.slice(0, 7)],
    shadow: undefined,
  });
});
