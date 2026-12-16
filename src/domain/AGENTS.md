# src/domain — the shared contract

- Every document type is a Zod schema; TS types come from `z.infer`. No hand-written duplicate interfaces.
- Normalized: `Record<EntityId, Entity>` for nodes, walls, openings, furniture. References by id only.
- Lengths: integer mm (`z.number().int()`). Money: integer minor units + ISO currency. Angles: degrees, clockwise on the plan, 0° = +X, normalized to [0, 360).
- Unknown stays unknown: optional field, never a made-up default (wall role, price, dimensions).
- Every breaking change bumps `schemaVersion` and ships a pure migration `vN → vN+1` in `src/persistence`.
- No imports except `zod`. No React, Konva, three, Dexie, store.
- Every schema has tests: a valid fixture parses, each invalid case is rejected with a clear path.
