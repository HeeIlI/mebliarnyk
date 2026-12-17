import { expect, it } from 'vitest';
import { Scene } from 'three';
import { ready, track } from './ready';

it('waits for all outstanding batches, including a model falling back after failure', async () => {
  const scene = new Scene();
  let finish = () => {};
  const maps = new Promise<void>((resolve) => {
    finish = resolve;
  });
  track(scene, maps);
  track(scene, Promise.reject(Error('Missing model')));
  await Promise.resolve();
  expect(ready(scene)).toBe(false);
  expect(ready(new Scene())).toBe(true);
  finish();
  await maps;
  expect(ready(scene)).toBe(true);
});
