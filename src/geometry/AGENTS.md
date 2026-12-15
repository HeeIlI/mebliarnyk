# src/geometry — pure geometry

- Pure functions over `@/domain` types. No React, Konva, three, store. Must run in a Web Worker unchanged.
- Inputs and outputs in integer mm; compute in floats, round only when writing back to the document.
- Tolerances are named constants (`TOUCH_TOLERANCE_MM = 1`), never inline magic numbers.
- Touching is not overlapping: two shapes sharing an edge within tolerance do not collide.
- Area via shoelace on a valid simple polygon; never bounding-box area for non-rectangles.
- Every function has unit tests with edge cases: zero size, negative coordinates, 90° rotations.
- Hot paths (collisions, areas) get a `*.bench.ts` next to them; budget: collisions ≤ 4 ms for 200 objects.
