# ADR-004: Record commands with forward and inverse patches

- Status: Accepted (pending team review)
- Owner: D, State
- Date: 2026-12-16

## Context

The plan, scene, budget and persistence layer must observe the same change. Undoing a drag
on a plan with 200 objects has a 16 ms budget.

## Decision

Keep the current document in a vanilla Zustand store. UI actions call
[named commands](../../src/state/commands/) that validate input and use one Immer
`produceWithPatches` recipe per edit. A room deletion includes orphaned nodes, walls and
their openings. An empty patch set creates no history or event.

Keep up to 200 entries in memory. Append forward patches and prepend inverse patches for
adjacent changes with the same merge key less than 600 ms apart. Starting another edit
after undo clears redo. Apply `updatedAt` after patch generation and after undo or redo.
Loading a replacement retains its timestamp and clears both stacks.

Publish a commit with kind, label and monotonically increasing version for execute, undo,
redo and replacement. Increment the replacement epoch only for the last case so views
can fit the new project without resetting a user's camera on each edit.

## Consequences

The document retains references for untouched objects. Views can subscribe by ID.
Reload restores the latest saved document and starts with empty history. A future
persistent history would need migration rules for patch paths as well as document data.

## Alternatives considered

- Whole-document copies on each pointer movement increase allocation and history size.
- Per-command undo functions duplicate knowledge of graph relationships and deletion order.
