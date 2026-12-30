# Nexus stock-photo assets

Licensed stock photos for the Nexus documentary style (muted grade applied at
render). Referenced via `NEXUS_ASSETS_DIR` (default: this folder).

Rules:
- **Licence log travels with the photos.** Every image file here (or in the R2
  prefix that `NEXUS_ASSETS_DIR` points at after download) must have a row in
  `LICENCE-LOG.md` in the same folder: filename, source (e.g. Pexels),
  source URL/ID, licence type, date fetched, used-in slugs.
- No log row = do not render with it, do not commit it.
- Current style module expects: `1719229.jpg` (city), `17323801.jpg` (server),
  `17489157.jpg` (rack), `18048286.jpg` (mumbai). Verify each against the
  licence log before first repo commit; re-fetch from source if provenance is
  unclear rather than committing an unlogged file.
- Photos are intentionally NOT included in the prepared patch tree; they move
  only together with their licence log, after the private-upload gate.
