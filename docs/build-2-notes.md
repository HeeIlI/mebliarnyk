# Білд 2

## Відкладені виправлення 3D

- **B-1, швидкодія SwiftShader.** У повному Chromium орбіта з 200 предметами дала 24,0 FPS
  на сцені v0 і 18,7 FPS на двоповерховій сцені v1. Playwright Headless Shell на тому ж
  SwiftShader дав 45,2 і 32,4 FPS відповідно. Профілювати орбіту в повному Chromium.
  Критерій закриття — щонайменше 30 FPS у `draft` на обох сценах. Умови замірів та
  команди збережено в [ADR-016](adr/ADR-016-rendering.md#verification).
- **B-3, контур підлоги.** Підлога Г-подібної кімнати першого поверху
  `fixtures/v1/apartment-2-levels.json` виходить за стіни. Побудувати її за
  `roomFloorPolygon` і перевірити в 3D згори, що підлога повторює внутрішній контур.

## Заплановано

- Граф стін зі спільними вузлами, довільні контури, Т-стики, редагування стін, двері й вікна після B-07. Розглянути `Opening.swing`.
- Підкладка, калібрування, точні OBB/SAT, rbush, перенесення геометрії у Worker після профілювання.
- glTF і текстури, `categoryId`, `assetId`, `materialId`, Furniture Match, фільтр розмірів, поділ каталогу, редагування цін.
- Кілька проєктів, варіанти плану, конфлікти вкладок, PWA, мультивибір, ручки зміни розміру, мобільне креслення.

## Build 2A handoff · 2026-12-17

Use branch `a/build-2-geometry` until integrated into main. The baseline is e380189.
Document v1 and migration are described in ADR-015. Exercise the two-level fixture in
`fixtures/v1`. Older files migrate through the same path on import and recovery.

- **B** — consume `wallSolids(doc, levelId)` from `@/geometry`. Each opening gives axial
  from/to and floor-relative sill/head in mm. Use roomFloorPolygon, roomCeilingHeightMm,
  ceilingZonePolygon and levelElevationMm. The existing 3D view still uses rectangular
  floor proxies and uncut walls. Implement 3D level filtering and fixture meshes there.
- **C** — reuse ToolHints, useCanvasCommands, pickAt, clientToWorld, renderPlanThumbnail
  and ProposalLayer from `@/editor2d`. Consolidate the in-canvas controls into the shell.
  W starts walls, D/N/P place openings, F swaps hinges and Shift+F swaps sides.
  Double-click a wall dimension or furniture clearance to edit it in cm. Alt bypasses snaps.
- **D** — reuse the active level, mode, selection and display fields in transient.
  The plan commits positions and rotations together via placeSelection. Consolidate with
  group commands and preferences. Dexie blobs use {id,projectId,blob} in the existing store.
  The JSON file currently carries image references only. Add portable assets and blob
  lifecycle management. Use PlanProposal and Accepted with applyPlanProposal. The recognition
  engine and wizard are pending D and C. Undo restores content and refreshes updatedAt
  according to the original history tests.

### Verification and follow-up

The first migration tests failed on v0, the first graph test lost a face at a dangling
branch and a nonfinite coordinate reproduced a spurious origin node. Regression tests
cover all three. Browser tests generate a synthetic PNG and exercise calibration and reload.
Run pnpm check, pnpm bench, pnpm e2e, then pnpm build and pnpm size before publishing.
Playwright enables test hooks for its own build. Always rebuild for production afterwards.
Publish via dotnet publish desktop -c Release -o dist-win with the .NET 10 SDK on Windows.
Run desktop/verify.ps1 against the single executable.

Open measurements include 60 FPS during a full drag on target hardware, 4000-wall editing
and the 256-node stress case. Snapping currently scans active candidates. The benchmark
uses 300 walls and 200 items. Furniture collision warnings use conservative bounding boxes.
A single ceiling zone must remain connected after clipping. Extreme insets can produce
zero usable area. Do a joint domain review before merging.
