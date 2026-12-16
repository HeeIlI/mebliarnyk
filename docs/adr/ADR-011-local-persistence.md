# ADR-011: Save one active project in IndexedDB

- Status: Accepted (pending team review)
- Owner: D, Persistence
- Date: 2026-12-16

## Context

The Windows application and development preview require local storage without an account. IndexedDB
can be unavailable, a write can exceed quota and a stored document can be invalid.

## Decision

Use [Dexie](../../src/persistence/repository.ts) database `mebliarnyk`, version 1.
This version describes tables independently of the document's `schemaVersion`.
A read-write transaction stores the snapshot in `projects` and its ID in `meta`
under `lastProjectId`. Reserve `blobs` for binary data. Validate a restored snapshot
before enabling editing. Copy invalid raw data and the reason to `projects_corrupt`
before starting a blank project. Preserve the original row.

The app passes read, replacement, notification and commit callbacks to
`initPersistence`. The returned handle exposes readiness, explicit flush and disposal.
Commits schedule a save after 800 ms of inactivity followed by an idle callback with a
1,000 ms timeout or a timer fallback. Serialize writes and track revisions so an earlier
write cannot report a newer edit as saved. Request persistent storage after the first
successful write. Flush immediately on page hide or when the document becomes hidden.
A failed write leaves unsaved changes and triggers a browser warning on navigation.
An unavailable database falls back to memory and prompts export.

## Consequences

Windows WebView2 uses a persistent local profile. The development preview has
separate storage. Transfer projects via JSON. Clearing profile data can erase projects.
A `mebliarnyk` BroadcastChannel warns a second tab about the same active project.
Concurrent edits still follow last-writer-wins semantics. A browser may terminate before
a final asynchronous transaction completes. The desktop host awaits `flush()` and
checks the boolean result before closing.

## Alternatives considered

- Synchronous local storage blocks the main thread during serialization and writes.
- A server-backed document requires an online service and an account model.
