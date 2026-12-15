# Білд 1 — задачі (vertical slice)

Кожен файл тут — готовий промпт для Codex і тіло GitHub issue. Створити їх у репозиторії: `node scripts/github/bootstrap.mjs issues` (див. `docs/SETUP-GITHUB.md`).

Тип: `codex` — віддати Codex як є; `spike` — розвідка на одну сесію, draft PR; `human` — роблять люди. Reasoning — рівень, який ставити в Codex.

| Сесія | Задача                                                                                             | Тип   | Reasoning | Залежить від                                       |
| ----- | -------------------------------------------------------------------------------------------------- | ----- | --------- | -------------------------------------------------- |
| 1     | [[A-01] Document schemas v0 (Zod) + demo-room fixture](A-01.md)                                    | codex | high      | none                                               |
| 1     | [[B-01] Spike: walls as boxes from JSON in R3F with orbit camera](B-01.md)                         | spike | medium    | none                                               |
| 1     | [[C-01] Set up GitHub: org, repo, Pages, branch protection, Codex access](C-01.md)                 | human | —         | none                                               |
| 1     | [[D-01] Spike: Dexie save/load of a project document](D-01.md)                                     | spike | medium    | none                                               |
| 2     | [[A-02] Geometry: rectangular room → nodes and walls, lengths, area](A-02.md)                      | codex | high      | A-01                                               |
| 2     | [[B-02] 3D: pure scene model from the document (walls, floor)](B-02.md)                            | codex | high      | A-01, A-02                                         |
| 2     | [[B-03] 3D: R3F viewport component, lazy chunk, WebGL fallback](B-03.md)                           | codex | medium    | B-02                                               |
| 2     | [[C-02] Editor shell: toolbar, 2D/3D split, properties panel slot, design tokens](C-02.md)         | codex | medium    | none (uses placeholders for 2D/3D until A-03/B-03) |
| 2     | [[D-02] Store: Zustand + Immer patches, command infrastructure, undo/redo](D-02.md)                | codex | high      | A-01                                               |
| 2     | [[D-03] Commands: addRoom, addFurniture, moveFurniture, updateFurniture, deleteFurniture](D-03.md) | codex | medium    | D-02, A-02                                         |
| 2     | [[D-04] Transient store: selection, hover, active tool, drag preview](D-04.md)                     | codex | medium    | D-02                                               |
| 3     | [[A-03] 2D: render the document with Konva (stage, layers, world↔screen)](A-03.md)                 | codex | medium    | A-01, A-02; D-02 for live data                     |
| 3     | [[A-04] 2D: pan/zoom, grid and snap-to-grid](A-04.md)                                              | codex | medium    | A-03                                               |
| 3     | [[A-05] 2D tool: draw a rectangular room](A-05.md)                                                 | codex | medium    | A-02, A-04, D-03                                   |
| 3     | [[B-04] 3D: subscribe to the store, furniture boxes with real sizes, incremental updates](B-04.md) | codex | high      | B-03, D-02                                         |
| 3     | [[B-05] 3D: camera presets (top, perspective) and fit to room](B-05.md)                            | codex | medium    | B-03                                               |
| 3     | [[C-03] Properties panel bound to selection (width, depth, height, rotation)](C-03.md)             | codex | medium    | C-02, D-03, D-04                                   |
| 3     | [[C-04] Hotkeys: Delete, Ctrl+Z / Ctrl+Shift+Z (Cmd on macOS), Esc](C-04.md)                       | codex | medium    | C-02, D-03                                         |
| 3     | [[D-05] Persistence: Dexie repository, autosave, restore on start](D-05.md)                        | codex | high      | D-02, D-01                                         |
| 3     | [[D-06] Import/export JSON with schemaVersion and validation](D-06.md)                             | codex | medium    | A-01                                               |
| 4     | [[A-06] 2D: drag and rotate furniture (transient, one commit)](A-06.md)                            | codex | high      | A-03, D-03, D-04                                   |
| 4     | [[A-07] Basic collisions (AABB of rotated footprints) + red highlight](A-07.md)                    | codex | high      | A-02, A-03                                         |
| 4     | [[B-06] 3D: selection synced with 2D, simple materials](B-06.md)                                   | codex | medium    | B-04, D-04                                         |
| 4     | [[B-07] Spike: wall with an opening as segments (for build 2)](B-07.md)                            | spike | high      | B-02                                               |
| 4     | [[C-05] Furniture library panel: 5 primitives](C-05.md)                                            | codex | medium    | C-02, D-03                                         |
| 4     | [[C-06] Integration day: merge all branches before lunch, wire the shell](C-06.md)                 | human | —         | all day 2–3 issues                                 |
| 4     | [[D-07] Budget: per-item price, total in kopecks, unknown prices](D-07.md)                         | codex | medium    | D-02                                               |
| 4     | [[D-08] Catalog v0: product schema, catalog.json with 3–5 products, add as snapshot](D-08.md)      | codex | medium    | A-01, D-03                                         |
| 5     | [[A-08] Geometry edge-case tests](A-08.md)                                                         | codex | high      | A-02, A-07                                         |
| 5     | [[B-08] 3D: performance pass on 20+ items, dispose audit](B-08.md)                                 | codex | medium    | B-04, B-06                                         |
| 5     | [[C-07] Playwright e2e: full build-1 slice](C-07.md)                                               | codex | medium    | C-06                                               |
| 5     | [[D-09] README architecture, ADRs 3/4/11/12, persistence tests](D-09.md)                           | codex | medium    | C-06                                               |

Дедлайн злиття — сесія 4 до обіду. Що не встигло, переходить у білд 2.
