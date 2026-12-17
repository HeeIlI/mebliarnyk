import type { Scene } from 'three';

const pending = new WeakMap<Scene, Set<Promise<unknown>>>();
export function ready(scene: Scene) {
  return !pending.get(scene)?.size;
}
export function track(scene: Scene, job: Promise<unknown>) {
  const jobs = pending.get(scene) ?? new Set<Promise<unknown>>();
  jobs.add(job);
  pending.set(scene, jobs);
  const done = () => jobs.delete(job);
  void job.then(done, done);
}
