# ADR-002: Validate project documents at every entry point

- Status: Accepted (pending team review)
- Rectangular room contours: Superseded by ADR-015 ([document v1](ADR-015-document-v1.md))
- Owner: A, Domain
- Date: 2026-12-16

## Context

An exported project must survive a reload, a catalog change and later application versions.
TypeScript cannot check the contents of a file or an IndexedDB row at runtime.

## Decision

Use strict Zod schemas in [the domain](../../src/domain/schema.ts) and derive the TypeScript
types with `z.infer`. A v0 document contains five records keyed by entity ID. Walls reference
nodes, rooms list nodes in contour order, openings reference walls and furniture owns its
dimensions and optional product snapshot. Keys match entity IDs. IDs are unique across the
five records. The document validator checks references and requires rectangular room contours
with a wall along each edge. Build 1 can edit only these contours.

[ADR-001](ADR-001-coordinates-and-units.md) defines units, pivots and wall axes for the
normalized document, covering the units decision listed as ADR-003 in the plan.
Persist integer millimetres and integer price minor units. Limit a project to 500 rooms,
2,000 pieces of furniture and coordinates within ±1,000,000 mm. See
[limits](../../src/domain/limits.ts) for the other bounds.

Both recovery and import run the migration pipeline and validate the resulting document.
A file also requires a strict, versioned envelope and must fit within 10 MiB before reading.

## Consequences

New fields require an explicit compatibility decision. Keep
[the golden examples](../../fixtures/v0/) unchanged. Before changing the format, add a pure
migration for the previous version and test it on these files. A newer version prompts
an error. Imported documents replace the active project only after confirmation.

## Alternatives considered

- Separate TypeScript interfaces and handwritten file checks can drift apart.
- Saving renderer objects would make future migrations depend on Konva or three.js internals.
