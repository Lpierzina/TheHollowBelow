# Deploying the browser build

The game is a self-contained static site. There is no server code, account system, database or call to any other site: every request
the game makes goes to its own folder.

| Folder | Made by | In Git | Used for |
| --- | --- | --- | --- |
| `site/` | `npm run build:site` | yes | The hosted game on Shadw.cloud |
| `dist/` | `npm run build` | no | Local checks and any other host |

## Shadw.cloud

Shadw runs no install or build commands for this project. It serves the prebuilt files in `site/` as they are:

- `fluid.json` points at that folder. When it is present Shadw uses it and skips framework detection, even if the project's settings
  already say "Vite".
- `vercel.json` sets empty install and build commands and two response headers.

To publish a change:

    npm run build:site
    git add site && git commit -m "Update the hosted build" && git push

Shadw then deploys from `main`. Source changes alone do not reach the hosted game; `site/` has to be rebuilt and committed too.

In the project's Build settings on Shadw, leave **Install Command** and **Build Command** empty. A command typed there overrides the
files in the repository, and the deployment fails with `BUILD_ISOLATION_UNAVAILABLE` while the service has no build machine.

### Why the assets are bundled

Shadw allows one address 100 requests in 10 seconds, static files included, and answers `429` beyond that. The game has about 150 asset
files, so the production build packs them into 12 bundles (`tools/bundleAssets.mjs`). A visit now makes 23 requests. The bundles carry a
hash of their contents in hexadecimal, which Shadw recognises: browsers keep them for a year, and a reload fetches only `index.html` and
a few small files. A download that fails or is refused is tried again for up to about 40 seconds.

## Any other host

1. `npm ci && npm run build` (Node 22.12 or later)
2. Upload the **contents** of `dist/` (not the folder's parent) to the site or path you want to use. Keep the folder structure.
3. Open the address that serves `index.html`.

## What the host has to do

| Requirement | Why |
| --- | --- |
| Serve over HTTPS | Pointer lock, gamepads and storage are restricted on plain HTTP in some browsers |
| `.js` as `text/javascript` | Browsers refuse module scripts with another type |
| Serve `.pack` files as they are | `application/octet-stream` is fine, with or without `X-Content-Type-Options: nosniff` |
| No rewrite of missing files to `index.html` | Not needed: the game has a single page |

All paths are relative (`base: './'`), so the game runs from a domain root, a nested folder, or a folder with spaces in its name. The
browser tests serve it from `/games/hollow below/v1/` for that reason. Opening `index.html` straight from disk does not work, because
browsers block module scripts and `fetch` on `file://`.

Recommended, not required:

- Brotli or gzip for `.js`, `.css`, `.json`, `.wasm`.
- `Cache-Control: public, max-age=31536000, immutable` for everything in `assets/` except `assets/index.json`, which must be
  revalidated (`no-cache`), as must `index.html`. All other names change with their contents.
- If the page is shown inside another site, the frame needs `allow="fullscreen; gamepad; autoplay; pointer-lock"`, and a sandboxed
  frame also needs `allow-scripts allow-same-origin allow-pointer-lock`.

If you set a Content-Security-Policy, this one is enough:

    default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:;
    media-src 'self' blob:; connect-src 'self' blob: data:; worker-src 'self' blob:; font-src 'self'

## Download size

The whole build is about 101 MB, of which a browser loads about 94. The title screen appears after about 46 MB (code, sound effects, world, textures, the first pair); the
other characters, enemies and music follow in the background while the player is in the menus. Nothing else is fetched during play. A
host close to the players and HTTP/2 matter more here than anything else.

## Saves

Saves live in the player's browser (`localStorage`, keys starting with `hollowbound/`), tied to the site's address. Moving the game to a
new domain leaves old saves behind. Private windows usually forget them; the game says so when storage is blocked.

## Check a build before uploading

    npm run build
    npm run preview                              # http://localhost:4173
    npm run test:browser                         # drives dist/ in Chromium
    npm run test:browser -- --dist site          # the same against the committed build
    npm run test:browser -- hosting --dist site  # only the check against Shadw's limits
