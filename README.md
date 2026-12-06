# Prism — Free Photo Wallpapers

A one-page wallpaper finder built with [Glisse](https://glisse.kelvinzhang.com/),
Apple's Liquid Glass for React. First paint shows a hand-picked set saved in
the build; picking a category or searching at least 3 letters loads photos
live from Wikimedia Commons. Only free licences (CC0, CC BY, CC BY-SA, public
domain) enter the pool, and each photo shows its photographer and licence.
Design notes are in `DESIGN.md`.

Built by [Bisu Ghalan](https://github.com/bisug).

## Run

```sh
bun install --frozen-lockfile
bun run dev      # develop
bun run build    # production build: one self-contained dist/index.html
bun run preview  # serve the build
bun run lint     # oxlint
bun run format   # oxfmt (format:check to verify only)
bun test         # unit tests for the Commons data layer
```

The build is server-side rendered: `bun run build` first builds the client
bundle, then `scripts/prerender.mjs` renders the app with
`src/entry-server.jsx` (ReactDOMServer via Vite's SSR runner) and injects
the resulting HTML into `dist/index.html`. The shipped file therefore
contains the full page markup before any JavaScript runs, and the client
hydrates it in place (`main.jsx`). It also inlines all JavaScript and CSS
(and the favicon, as a data URI) into that single HTML file, so
`dist/index.html` also works opened directly from disk. Photo pixels
always stream from Wikimedia Commons, so viewing photos needs an internet
connection; the saved first-paint set covers metadata and layout only.

## How it works

- Hero: full-bleed featured photo under a `Toolbar`, with live search.
- Browse: category `SegmentedControl`, masonry grid, loading status from a
  `Spinner`. Cards carry a glass caption with author and licence, plus View
  and Download actions.
- Sheet: whole photo (uncropped), full credit with a plain-language licence
  note and Copy credit, dimensions, and a real 1920px download.
- If the Commons API is unreachable, the saved hand-picked set stands in,
  filtered to the current category or search. Refresh it with
  `bun run curate` (refuses to write a set with duplicates or fewer than
  3 photos per category).

Glisse rules applied: backdrop media is marked with `data-glisse-backdrop`
and served CORS-enabled, state uses `onValueChange`, controls are never
wrapped in `Glass`, theme follows the system by default and the header
button cycles dark, light, then back to system, applied with `data-theme`.

Toolchain pins are exact for `oxlint`/`oxfmt` because newer builds require
CPU instructions (AVX) missing on the dev machine this was built on; other
dependencies resolve from `bun.lock` with `--frozen-lockfile`.
