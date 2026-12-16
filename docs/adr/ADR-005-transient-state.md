# ADR-005: Separate editing gestures from persistent changes

- Status: Accepted (pending team review)
- Owner: A and D, Editors and state
- Date: 2026-12-16

## Context

A pointer gesture can generate hundreds of updates before a user either releases the
pointer or presses Escape. Users expect one undo step and a synchronized selection.

## Decision

Use the [transient store](../../src/state/transient/) for selection, hover, active tool,
view mode, view centre, scale, drag preview, save status and UI messages. The canvas
owns the moving node and the scene owns camera and controls. Commit a completed gesture
once through [the command layer](ADR-004-command-history.md). Cancelling restores the
document pose.

Each commit removes stale selections, hover targets and previews. Replacing a project
clears active editing even if its IDs match those of the previous document.

## Consequences

Navigating the view or selecting an item does not mark the project dirty.
A session starts in 2D. User preferences that need to survive a reload would require
separate versioned storage. Test selection cleanup on deletion, undo and import.

## Alternatives considered

- Storing the camera and gestures in the project would couple portable files to a
  particular device, viewport and interaction.
- Separate selections per renderer could leave the properties panel targeting a different object.
