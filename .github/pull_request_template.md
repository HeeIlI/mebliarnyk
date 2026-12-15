## What and why

Closes #

## Role / module

- [ ] A — domain / geometry / editor2d
- [ ] B — scene3d
- [ ] C — app / ui / CI
- [ ] D — state / persistence / io / catalog / budget

## Checks (paste the Codex report or your own)

- [ ] `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test` green locally
- [ ] `pnpm e2e` run (if UI or user flow changed)
- [ ] Diff ≤ ~200 lines without tests, or the reason is below
- [ ] Only the files allowed by the issue are touched
- [ ] `src/domain` changed → A and one more teammate approve; `schemaVersion` + migration if breaking
- [ ] No new dependencies (or an ADR is linked)

## How to verify

Steps the reviewer takes in the preview or locally.

## Not done / trade-offs
