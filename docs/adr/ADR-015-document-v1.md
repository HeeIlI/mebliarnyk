# ADR-015: Project document version 1

- Status: Proposed
- Owner: A, Domain
- Date: 2026-12-16

## Context

Build 2 needs arbitrary room contours, multiple levels, wall openings, mounted objects,
ceiling finishes and plan images. The rectangular v0 room and fixed furniture categories
cannot represent these designs.

## Decision

Keep normalized records and strict Zod validation. Add levels, ceiling zones and underlays.
Associate each wall, node, room, underlay and furniture item with a level. Openings inherit
their level from their host wall. Rooms are simple polygons with a wall or separator along
each edge. Wall heights may inherit the level default, and furniture categories use slugs
so the catalog can grow without a schema update.

Validate stable references and cheap geometry invariants at document entry points. Commands
enforce placement rules such as room and ceiling-zone containment. Imported files may have
geometric warnings without failing structural validation.

A deterministic v0 migration creates the initial level, assigns entities to it and keeps
each existing item's ID, geometry and product snapshot. The archive of
[v0 fixtures](../../fixtures/v0/) stays unchanged. The
[v1 fixtures](../../fixtures/v1/) capture the new format for future migrations.

## Consequences

The [v0 rectangular-contour rule](ADR-002-document-v0.md) is superseded. Build 1 exports and
saved projects follow the same migration. Hand-edited v0 files that fail the stricter v1
integrity checks require correction. A legacy project whose derived level ID collides with
an existing entity ID or exceeds the entity ID limit also requires correction.
