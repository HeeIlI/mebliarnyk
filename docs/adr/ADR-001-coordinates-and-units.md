# ADR-001: Coordinates and units

- Status: Accepted (2026-12-16, accepted by Astra for build 1, review by A)
- Owner: A
- Date: 2026-12-15

## Context

2D (Konva), 3D (three.js), collisions, catalog fit and budget all read the same document.
If they disagree about units, axes or pivots, bugs show up only at integration on day 4.

## Decision

- Lengths in the document are integer millimetres. UI shows cm/m; 3D uses metres (1 unit = 1 m).
- Money is integer minor units (kopecks for UAH) plus an ISO 4217 currency code.
- Plan space: origin top-left, +X right, +Y down, same as Konva.
- Angles: degrees, clockwise as seen on the plan (Konva `rotation`), 0° = +X, normalized to [0, 360).
- Furniture `position` is the centre of its footprint; `widthMm` along local X, `depthMm` along local Y,
  `heightMm` up from the floor.
- 3D mapping: plan X → world X, plan Y → world Z, height → world Y; `rotation.y = -rotationDeg · π/180`.
- Wall length is measured along its axis (centre line) between node positions; thickness is symmetric
  around the axis.
- Room nodes sit on wall axes. Clear width = `widthMm - thicknessMm` for equal opposing walls, likewise for depth.
- Room area uses the inner contour (wall faces), via shoelace on a valid simple polygon.
- Tolerances: touch/overlap 1 mm; snapping and contour closing tolerances are named constants in
  `src/geometry`.
- All conversions go through helpers in `src/domain/units.ts`.

## Consequences

- No float drift in stored sizes; equality checks on lengths are exact.
- Every adapter (Konva stage transform, three mapping) is one function, tested once.
- Clockwise-on-screen angles match Konva directly; three.js needs the sign flip above, covered by a test in `src/scene3d`.

## Alternatives considered

- Metres as floats — float noise in stored sizes and in fit checks (1800 vs 1799.9999).
- Centimetres — not precise enough for joinery and catalog sizes.
- Y up in plan space — every Konva interaction would need a flip.
