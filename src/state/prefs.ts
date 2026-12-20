import { z } from 'zod';
import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import { PositiveMm } from '@/domain';
import { DEFAULT_SNAP_MM, DEFAULT_WALL_THICKNESS_MM } from '@/geometry';

const key = 'mebliarnyk.prefs.v1';
const snap = z.strictObject({
  grid: z.boolean().default(true),
  walls: z.boolean().default(true),
  objects: z.boolean().default(true),
  angles: z.boolean().default(true),
  guides: z.boolean().default(true),
});
const schema = z.strictObject({
  units: z.enum(['cm', 'm', 'mm']).default('cm'),
  gridMm: PositiveMm.default(DEFAULT_SNAP_MM),
  snap: snap.prefault({}),
  angleStep: z.literal([15, 45, 90]).default(15),
  theme: z.enum(['light', 'dark']).default('light'),
  renderQuality: z.enum(['draft', 'high']).default('draft'),
  inspectorWidth: z.int().min(240).max(420).default(280),
  wallThicknessMm: PositiveMm.default(DEFAULT_WALL_THICKNESS_MM),
  doorWidthMm: PositiveMm.default(800),
  entryDoorWidthMm: PositiveMm.default(900),
  doorHeightMm: PositiveMm.default(2100),
  passageWidthMm: PositiveMm.default(900),
  passageHeightMm: PositiveMm.default(2100),
  windowWidthMm: PositiveMm.default(1200),
  windowHeightMm: PositiveMm.default(1400),
  windowSillMm: z.int().nonnegative().default(850),
});
export type Preferences = z.output<typeof schema>;

function load() {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return schema.parse(JSON.parse(raw));
  } catch {
    // Storage can be disabled, or a saved value may be corrupt.
  }
  return schema.parse({});
}

export function createPreferences() {
  const store = createStore<Preferences>(() => load());
  function update(patch: z.input<typeof schema>) {
    const current = store.getState();
    const parsed = schema.safeParse({
      ...current,
      ...patch,
      snap: { ...current.snap, ...patch.snap },
    });
    if (!parsed.success) return false;
    try {
      localStorage.setItem(key, JSON.stringify(parsed.data));
    } catch {
      // Keep the validated choice in memory even when the browser refuses writes.
    }
    store.setState(parsed.data, true);
    return true;
  }
  return {
    getState: store.getState,
    getInitialState: store.getInitialState,
    subscribe: store.subscribe,
    update,
  };
}
export const preferences = createPreferences();
export function usePreferences<T>(selector: (prefs: Preferences) => T) {
  return useStore(preferences, selector);
}
