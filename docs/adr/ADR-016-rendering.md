# ADR-016: Lighting and rendering for the 3D editor

- Status: Accepted for Build 2B
- Owner: B
- Date: 2026-12-17

## Decision

Use sRGB output and AgX tone mapping. On the demo-room views, the sofa and wall colors
stay distinguishable in both sun and shade. The viewport uses the design-token gradient
behind the canvas. Generate the RoomEnvironment PMREM once per mounted scene and release
its render target on teardown.

Use a directional light with an orthographic shadow camera around the active scene bounds.
Three r187 removed `PCFSoftShadowMap`. Use `PCFShadowMap` with radius 2 to filter the shadow
edges. Draft caps the device pixel ratio at 1.5 and uses a 2048² shadow map. While orbit
controls are active, draft renders at 60% of the idle pixel ratio (48% with at least 100 items) and uses one bilinearly
filtered depth comparison per pixel. Release restores the idle resolution and the
five-sample PCF filter. High caps the ratio at 2 and uses a 4096² map. Regenerate the
shadow map when geometry, light settings, or displayed wall heights change.
Disable framebuffer MSAA in the interactive viewport. The still renderer will handle
antialiasing in its postprocessing pass.

Keep full, cutaway, and low wall modes over wall boxes. Cutaway uses 15° camera sectors,
the floor center, and the exterior faces of room edges. Low and cutaway limit the
affected walls to 300 mm. With the v1 schema, camera fitting, lighting, walls, furniture
and picking use the active floor. Separators define the plan without a 3D wall box.

Batch furniture parts with `InstancedMesh` by shared material and shadow casting. Dedicated
batches retain the selected material. A ray hit resolves the instance to its furniture
ID. Instance matrices are cached per immutable furniture entity. Each batch releases its
own GPU buffers and leaves the shared geometry and materials to the scene. Merging would
copy box vertices into each generated model and tie picking to face ranges.

## Verification

Use `node scripts/perf.mjs` against an instrumented production preview. Set
`SWIFTSHADER=1` for software rendering and `HEADLESS_SHELL=1` for the Playwright CI engine.
On an integration checkout with the A importer, add `--apartment-v1` to check both floors
of the canonical apartment, then profile a copy with 200 chairs on the active floor.
Integration verification used the Build 2A revision `b7af7b0`.

Chromium 160 on Windows, Intel i7-13650HX, 1440×900 viewport and 422×795 CSS pixels for
the 3D view. Draft orbit rendered at DPR 0.6.

| v1 renderer and browser              | 200-item orbit | Scene triangles | Geometries before add, after add, after undo |
| ------------------------------------ | -------------: | --------------: | -------------------------------------------- |
| RTX 4060 Laptop, Chromium            |      164.5 FPS |          14,484 | 2, 2, 2                                      |
| SwiftShader, Chromium Headless Shell |       32.4 FPS |          14,484 | 2, 2, 2                                      |
| SwiftShader, full Chromium           |       18.7 FPS |          14,484 | 2, 2, 2                                      |

On the v0 fixture, SwiftShader measured 45.2 FPS in Headless Shell and 24.0 FPS in
full Chromium. The SwiftShader target passes in Headless Shell for both fixtures.
Visual tests cover top and perspective views of the v0 demo room at rest. Windows x64
was published from the local B-1 branch and passed the
two-process WebView2 run in `desktop/verify.ps1`, including native export, restored
project contents and a live three.js view.

## Build 2 integration

The wall mesh clips the footprint from `wallSolids` into bands at the edges of
openings. Each band keeps its end mitres and closes the jambs. Groups separate both
finishes and exposed ends. Room contours provide adjoining slab sections. A room's
inset polygon supplies its floor and ceiling. The lower reference level draws the
same wall openings and procedural furniture with a translucent material, without
picking, shadows or external model loads.

Cache millimetre part layouts by dimensions and validated parameters. Instance keys
include the shape, radius, material and shadow flag. Rounded geometry also uses the
part dimensions to keep the radius independent of the instance transform. Optional
Meshopt models share a reference-counted scene. While loading, or on failure, the
procedural version remains visible. `Viewport3D` accepts the catalog's optional
`loadMaterials` callback. Texture paths must match the bundled asset manifest.

Still export clones the perspective camera, accumulates eight evenly distributed
jittered samples in a half-float target, then applies GTAO, SMAA and output color
conversion once. The 1080p SwiftShader check retains the 20-second budget and
compares the PNG against the existing day and evening reference images.
The dialog delivers a PNG blob to the shell. The editor canvas keeps its size.

Linux integration run on an i5-12450H with Chromium 160 Headless Shell and SwiftShader,
using the same viewport and orbit DPR as above, measured 48.3 FPS and 15,180 triangles
on the 200-chair apartment. The geometry count was 11 before adding 50 chairs, 11
after adding them and 11 after undo. The evening 3840×2160 export took 30.1 seconds.
These measurements cover the browser. The Windows host check above applies to B-1.

## Windows integration and handoff

The default viewport exposes wall, door, floor, light and quality controls and lazy PNG export.
When C supplies controlled viewport props, the shell owns those controls and can use
`useSceneControls`, `RenderDialog` and `renderStill`. The native host intercepts local PNG
downloads and prompts for a destination. The desktop verification profile uses a temporary file.
D can supply `loadMaterials` and regenerate previews with `scripts/assets/thumbs.mjs` when the
catalog changes. The current three-item catalog uses the existing previews.

Use the same eye point for wall cuts, room ceilings, upper floors and the visible light budget.
Each level has one slab with shared internal side faces omitted. At most eight regular lights,
one chandelier casting a shadow in the camera room and four LED area lights illuminate visible
floors in high quality. The reference floor is excluded.

On a Core Ultra 7 258V using Chromium 160 Headless Shell with SwiftShader, the 200-chair
apartment orbit measured 24.7 FPS before the draft changes and 38.3 FPS afterwards at
422 × 795 CSS pixels. Geometry counts remained 11 → 11 → 11 after 50 additions and undo.
These timings are specific to software rendering and the measured viewport.
