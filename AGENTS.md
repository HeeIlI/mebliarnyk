# AGENTS.md — rules for Codex and every other agent

Mebliarnyk is a local-first web app for planning an apartment: 2D plan → furniture → 3D → budget.
No backend. Read this file fully before every task. Module owners may add a short `AGENTS.md`
inside their folder; it adds rules for that folder and never contradicts this file.

## Stack (fixed, ADR-13)

TypeScript (strict) · React 19 · Vite · Konva + react-konva (2D) · three + @react-three/fiber (3D) ·
Zustand + Immer (state) · Zod (schemas) · Dexie (IndexedDB) · rbush (spatial index) ·
Vitest (unit, bench) · Playwright (e2e) · size-limit · pnpm.

- Do NOT add, remove or upgrade dependencies. If a task seems to need one, stop and say so in the report.
- Use only the scripts in `package.json`. Do not edit configs (`eslint.config.js`, `tsconfig*.json`,
  `vite.config.ts`, `.github/`) unless the task explicitly allows it.

## Modules and owners

| Folder                              | Owner | What lives there                                  | May import                                       |
| ----------------------------------- | ----- | ------------------------------------------------- | ------------------------------------------------ |
| `src/domain`                        | A     | Zod schemas of the project document, units        | `zod` only                                       |
| `src/geometry`                      | A     | Pure geometry: walls, areas, snapping, collisions | domain, rbush                                    |
| `src/editor2d`                      | A     | Konva 2D editor: layers, tools, pan/zoom          | domain, geometry, state, ui                      |
| `src/state/commands/structure`      | A     | Structural commands within state                  | domain, geometry                                 |
| `src/scene3d`                       | B     | R3F scene, rendering and models                   | domain, geometry, state, ui, limited catalog API |
| `public/assets`, `scripts/assets`   | B     | Models, textures and asset checks                 | —                                                |
| `src/app`                           | C     | Shell, layout, hotkeys, lazy 3D and catalog UI    | any module                                       |
| `desktop`, `.github`, root configs  | C     | Windows host, CI and tooling                      | —                                                |
| `e2e/build.spec.ts`                 | C     | Shared end-to-end flow                            | —                                                |
| `src/ui`                            | C     | Reusable components, design tokens                | react only                                       |
| `src/state`                         | D     | Store and commands except `commands/structure`    | domain, geometry                                 |
| `src/persistence`                   | D     | Dexie, autosave, migrations                       | domain, io                                       |
| `src/io`                            | D     | JSON import/export, validation                    | domain, geometry                                 |
| `src/catalog`                       | D     | Catalog data, filters and snapshots               | domain, geometry, state                          |
| `public/catalog`, `scripts/catalog` | D     | Catalog files and tooling                         | —                                                |
| `src/recognition`                   | D     | Plan recognition worker                           | domain, geometry                                 |
| `src/budget`                        | D     | Estimate totals, unknown prices                   | domain                                           |

- ESLint enforces these boundaries. A lint error about `no-restricted-imports` means the design is
  wrong, not the rule. Never disable it.
- Import other modules only via their public entry: `import { x } from '@/geometry'`.
  Never `@/geometry/internal/x`, never `../geometry`. Inside a module use relative imports.
- Each module's `index.ts` is its public API. Export only what other modules need.
- `Wall`, `Room`, `Opening`, `Furniture`, `Project` types exist ONLY in `src/domain`. Never declare
  your own copy, partial interface or "temporary" type for them anywhere else.
- `src/domain` changes need approval from A plus one more teammate.
- B writes `src/domain/parametric.ts` with A's approval under the same domain review rule.
- `src/scene3d` may use only types, `loadMaterials` and `resolveModel` from `@/catalog`.
- Use `e2e/<role>-<topic>.spec.ts` for each role's own tests.

## Units and coordinates (ADR-3)

- Document lengths: integer millimetres. Money: integer minor units (kopecks) + currency code.
- 2D plan: origin top-left, +X right, +Y down (same as Konva).
- Angles: degrees, clockwise as seen on the plan (same as Konva `rotation`), 0° = +X.
- Furniture `position` is the centre of its footprint; `widthMm` along local X, `depthMm` along local Y.
- 3D: 1 unit = 1 metre; plan X → world X, plan Y → world Z, height → world Y;
  `rotation.y = -degToRad(rotationDeg)`.
- These defaults are fixed in `docs/adr/ADR-001-coordinates-and-units.md`; change them only there.
- Convert only at the edges with helpers from `@/domain` (`metersToMm`, `mmToMeters`, `mm2ToM2`).
  No ad-hoc `* 1000` or `/ 100` in UI or scene code. Canvas pixels are never physical sizes.
- Unknown values stay `undefined` (price, wall role, product size). Never invent a default.
- Areas, meshes, collisions and screen coordinates are derived data. Never store them in the document.

## State and data flow (ADR-4, ADR-5, ADR-6)

UI action → command → store (Immer patches) → subscribers (2D, 3D, derived) → autosave.

- The document changes ONLY through commands in `src/state`. Components never mutate it.
- One user action = one command = one undo step.
- Drag, hover, selection and camera live in the transient store, not in the document. During drag,
  move the Konva node imperatively; commit to the document once, on pointer up.
- Subscribe with narrow selectors (by id). Never subscribe a component to the whole document.
- Derived data goes through memoized selectors keyed by entity id + version.

## Rendering

- 2D (ADR-8): separate Konva layers: grid/underlay (cached, `listening(false)`), walls, furniture,
  overlay. `perfectDrawEnabled(false)` on shapes.
- 3D (ADR-9): `frameloop="demand"`; share geometries and materials; `dispose()` on removal;
  rebuild only changed entities; `src/scene3d` is loaded with `React.lazy`.
- If WebGL fails, show a message in the 3D area; the 2D editor must keep working.

## Code style

- No `any`, no `@ts-ignore`, no `eslint-disable`, no `!` non-null assertions in app code.
- No `.skip`, `.only` or deleted tests to make CI green.
- Named exports only. Files: `camelCase.ts`, components `PascalCase.tsx`, tests `*.test.ts(x)` next
  to the code, benchmarks `*.bench.ts`.
- No `console.log`. Handle errors explicitly; show user-facing errors in the UI.
- User-facing text is Ukrainian. Code, comments and identifiers are English.
- Never use `innerHTML`/`dangerouslySetInnerHTML`. Validate every import with Zod. Check URLs.

## Workflow for every task

1. Read the issue: goal, allowed files, acceptance criteria. Touch only the allowed files.
2. Write tests for the acceptance criteria first, then the code.
3. Keep the diff ≤ ~200 lines (tests excluded). If it will be bigger, stop and propose a split.
4. Run and make green:
   ```sh
   pnpm typecheck && pnpm lint && pnpm format:check && pnpm test
   ```
   UI or flow changes also run `pnpm build && pnpm e2e`. The task is not done until all are green.
5. Branch `<role>/<issue-number>-<short-name>`, e.g. `a/12-room-geometry`. PR title
   `[A] Room geometry from rectangle (#12)`, body uses the PR template, `Closes #12`.

## Report format (end of every task)

```
Changed: <files and one line each>
Checks: typecheck ✅/❌ · lint ✅/❌ · format ✅/❌ · test ✅/❌ (N passed) · e2e ✅/❌/not run
Not done / open questions: <list or "none">
Trade-offs I made: <list or "none">
```
