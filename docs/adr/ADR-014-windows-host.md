# ADR-014: Distribute a single Windows executable

- Status: Accepted (pending team review)
- Owner: C, Desktop host
- Date: 2026-12-16

## Context

The release target is a local Windows application. The existing TypeScript modules, files,
3D pipeline and IndexedDB migration contract must remain usable inside the program.

## Decision

Publish a self-contained x64 .NET 10 WinForms application. Use the Microsoft.Web.WebView2
SDK only in the desktop project. The runtime comes from the system. Embed the production
assets in the assembly without source maps. The host answers resource requests from that
assembly at a fixed virtual origin and rejects unknown resources. No listener, local port,
external website or browser tab is needed. Product links open in the system browser only
after a user action.

Use a stable per-user profile. The native Save As dialog chooses the export destination.
The host writes the JSON beside that destination and moves it into place on success.
Cancelling export leaves the active document intact. Wait for a commit of the focused field
and storage acknowledgement on close. If the confirmation fails, offer to keep editing.

## Consequences

A single program file carries the SDK libraries and the .NET runtime. A missing system
WebView2 runtime requires installation. One CI job copies the exe alone into a fresh directory,
runs two separate processes using an isolated profile and validates the first process's export.
The test profile path uses an independent GUID. A clean production build must precede publish.

## Alternatives considered

- A remote deployment would require connectivity for the first launch.
- Launching a browser through localhost complicates stable origin selection and shutdown.
- A second native renderer would duplicate geometry, picking and history logic.
