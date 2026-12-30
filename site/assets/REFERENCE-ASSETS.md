# Reference artwork

The 46 files in `rolibadges/`, `reference-medal.svg`, `reference-logo.svg`
and the SVG artwork inside `reference-navigation.svg` were extracted from
public Rolimon's pages, not redrawn:

- Player badge reference on https://www.rolimons.com (profile identifier omitted for privacy)
- https://www.rolimons.com/catalog

Source origin, import time and original SVG SHA-256 hashes are recorded in
`../data/badge-artwork.json`. `tools/import-badge-assets.mjs` accepts an explicit public reference URL as its argument.
It does not execute source scripts or import advertisements, analytics or login code.

The artwork belongs to its respective owners. Public availability is not a
license to redistribute it. Check usage rights and the source's terms before
public deployment. Dolimons is an independent simulator, not Rolimon's.

The Dolimons D monogram in `dolimons-logo.svg` / `favicon.svg` is new vector artwork, not the
Rolimon's R mark. The imported R reference is retained for provenance only,
not used as the site's logo.

Profile and dropdown icons in `reference-ui/` and `reference-ui.svg` were
imported from the public player page. Their original source hashes are in
`../data/ui-artwork.json`; `tools/import-ui-assets.mjs` repeats the import.
Visible badge names/descriptions use Dolimons branding; provenance URLs and
stable saved identifiers retain their original names for compatibility.
