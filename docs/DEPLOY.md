# Deploying the browser build

`npm run build` writes a self-contained static site to `dist/`. There is no server code, account system, database or call to any other
site: every request the game makes goes to its own folder.

## Shadw.cloud

I could not find public documentation for Shadw.cloud, so nothing here depends on a feature of that service. The build only assumes
that the host can serve static files.

1. `npm ci && npm run build`
2. Upload the **contents** of `dist/` (not the folder's parent) to the site or path you want to use. Keep the folder structure.
3. Open the address that serves `index.html`.

If the service builds from the repository instead: install command `npm ci`, build command `npm run build`, output directory `dist`,
Node 22.12 or later.

## What the host has to do

| Requirement | Why |
| --- | --- |
| Serve over HTTPS | Pointer lock, gamepads and storage are restricted on plain HTTP in some browsers |
| `.js` as `text/javascript` | Browsers refuse module scripts with another type |
| Serve unknown extensions (`.hbz`, `.glb`, `.bin`) as they are | `application/octet-stream` is fine. `.hbz` files are gzip data that the game unpacks itself; a host that labels them `Content-Encoding: gzip` also works |
| No rewrite of missing files to `index.html` | Not needed: the game has a single page |

All paths are relative (`base: './'`), so the game runs from a domain root, a nested folder, or a folder with spaces in its name. The
browser tests serve it from `/games/hollow below/v1/` for that reason. Opening `index.html` straight from disk does not work, because
browsers block module scripts and `fetch` on `file://`.

Recommended, not required:

- Brotli or gzip for `.js`, `.css`, `.json`, `.wasm`.
- `Cache-Control: public, max-age=31536000, immutable` for `dist/assets/*-<hash>.*`. Files in `assets/world`, `assets/chars`,
  `assets/props`, `assets/tex`, `assets/anim` and `assets/audio` keep their names between builds, so give them a short lifetime or
  revalidation (`no-cache`), or publish each version to its own folder.
- If the page is shown inside another site, the frame needs `allow="fullscreen; gamepad; autoplay; pointer-lock"`, and a sandboxed
  frame also needs `allow-scripts allow-same-origin allow-pointer-lock`.

If you set a Content-Security-Policy, this one is enough:

    default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:;
    media-src 'self' blob:; connect-src 'self' blob: data:; worker-src 'self' blob:; font-src 'self'

## Download size

The whole build is about 80 MB. The title screen appears after about 45 MB (code, world, textures, the first pair); the other
characters, enemies and music follow in the background while the player is in the menus. Nothing else is fetched during play. A host
close to the players, HTTP/2 and caching matter more here than anything else.

## Saves

Saves live in the player's browser (`localStorage`, keys starting with `hollowbound/`), tied to the site's address. Moving the game to a
new domain leaves old saves behind. Private windows usually forget them; the game says so when storage is blocked.

## Check a build before uploading

    npm run build
    npm run preview            # http://localhost:4173
    npm run test:browser       # drives dist/ in Chromium
