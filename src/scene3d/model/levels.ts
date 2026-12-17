import { mmToMeters, type ProjectDocument } from '@/domain';
import type { Preset } from './camera';
export function visibleLevels(
  doc: ProjectDocument,
  id: string | null,
  mode: 'all' | 'active' | 'ghost-below',
) {
  const levels = Object.values(doc.levels).sort((a, b) => a.order - b.order);
  const index = Math.max(
    0,
    levels.findIndex((level) => level.id === id),
  );
  return levels.flatMap((level, i) => {
    const ghost = mode === 'ghost-below' && i === index - 1;
    return mode === 'all' || index === i || ghost ? [{ level, ghost, upper: i > index }] : [];
  });
}
export function showCeiling(y: number, elevation: number, heightMm: number, preset: Preset) {
  return preset !== 'top' && y < elevation + mmToMeters(heightMm);
}
