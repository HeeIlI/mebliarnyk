import type { Vector3 } from 'three';

type Fixture = { position: Vector3; levelId: string; roomId?: string };

export function nearestFixtures<T extends Fixture>(
  fixtures: T[],
  camera: Vector3,
  levels: ReadonlySet<string>,
) {
  return fixtures
    .filter(({ levelId }) => levels.has(levelId))
    .map((fixture) => ({ fixture, distance: camera.distanceToSquared(fixture.position) }))
    .sort((a, b) => a.distance - b.distance)
    .map(({ fixture }) => fixture);
}

export function budgetFixtureLights<T extends Fixture>(
  fixtures: T[],
  camera: Vector3,
  levels: ReadonlySet<string>,
  roomId: string | undefined,
) {
  const nearest = nearestFixtures(fixtures, camera, levels);
  const shadow = roomId ? nearest.find((light) => light.roomId === roomId) : undefined;
  return { regular: nearest.filter((light) => light !== shadow).slice(0, 8), shadow };
}
