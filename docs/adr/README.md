# Architecture Decision Records

One file per decision: `ADR-NNN-short-name.md` from [the template](0000-template.md).
Status: `Proposed` → `Accepted` (merged after review by the owner + one teammate) → `Superseded by ADR-NNN`.

Decisions from the build-1/2 plan. Each becomes a file when its owner writes it up.

| ADR | Decision                                                                           | Owner | Status                                              |
| --- | ---------------------------------------------------------------------------------- | ----- | --------------------------------------------------- |
| 001 | Coordinates and units: integer mm, axes, angles, pivots                            | A     | Proposed ([file](ADR-001-coordinates-and-units.md)) |
| 1   | Module boundaries; domain and geometry are pure TS, enforced by ESLint             | A     | Proposed                                            |
| 2   | Types are Zod schemas, TS types via `z.infer`; same schema validates import        | A     | Proposed                                            |
| 3   | Normalized document: `Record<id, Entity>`, integer mm, kopecks, schemaVersion      | A + D | Proposed                                            |
| 4   | Store: Zustand + Immer `produceWithPatches`; undo/redo = patch stack               | D     | Proposed                                            |
| 5   | Transient state (drag, hover, selection, camera) outside the document              | A + D | Proposed                                            |
| 6   | Derived data via memoized selectors keyed by id + version                          | A     | Proposed                                            |
| 7   | Collisions: rbush broad phase, OBB/SAT narrow phase, 1 mm touch tolerance          | A     | Proposed                                            |
| 8   | Konva layers: grid/underlay cached, walls, furniture, overlay                      | A     | Proposed                                            |
| 9   | R3F `frameloop="demand"`, shared geometry/materials, walls without CSG, lazy chunk | B     | Proposed                                            |
| 10  | 3D models: parametric primitives first; compressed glTF lazily, primitive fallback | B     | Proposed                                            |
| 11  | Dexie: `projects` + `blobs`, autosave debounce 800 ms, pure migrations             | D     | Proposed                                            |
| 12  | Catalog: static JSON shards; furniture keeps a product snapshot                    | D     | Proposed                                            |
| 13  | Vite, TS strict, pnpm, GitHub Actions → Pages; PWA in build 2                      | C     | Accepted (this scaffold)                            |
| 14  | Vitest, Playwright, size-limit, all in CI                                          | C     | Accepted (this scaffold)                            |
| 17  | [Compact editor design system](ADR-017-design-system.md)                           | C     | Accepted                                            |
