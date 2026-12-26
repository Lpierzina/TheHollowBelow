# From browser build to Steam

The browser build is a playtest version. It is **not** a Steam-ready product: there is no desktop package, no Steamworks integration,
no installer, no code signing and no Steam Deck verification. This page lists what exists and what is left.

## What is ready for it

Gameplay code never touches the browser's storage, fullscreen or achievement features directly. It goes through `Platform`
(`src/platform/platform.ts`), and a desktop shell can replace any part by defining `window.hollowboundHost` before the game starts:

| Part | Browser version today | What a desktop shell supplies |
| --- | --- | --- |
| `storage` | `localStorage`, four slots with a backup of each | Files in the user's save folder |
| `achievements.unlock(id)` | Remembered locally, shown nowhere | Steam achievements |
| `cloud.sync()` | Not available | Nothing extra if Steam Auto-Cloud watches the save folder |
| `quit()`, `setFullscreen(on)` | Quit is hidden; Fullscreen API | Window control |
| Controllers | Gamepad API, Xbox and PlayStation symbols, remapping | The same, or Steam Input |

Saves are plain versioned text (`src/sim/save.ts`), so a browser save can be carried over by copying it.

Achievement ids the game already sends are listed by `grep -rho "ACH_[A-Z_]*" src | sort -u`.

## Choosing the shell

| | Electron | Tauri 2 | NW.js |
| --- | --- | --- | --- |
| Renderer on Windows | Ships its own Chromium: the same WebGL everywhere | System WebView2, updated by Windows | Ships its own Chromium |
| Linux and Steam Deck | Same Chromium | WebKitGTK, with different and generally weaker WebGL 2 performance | Same Chromium |
| Size added | about 100 MB or more | a few MB | about 100 MB or more |
| Steamworks bindings | Several maintained Node modules, for example `steamworks.js` | Rust crates such as `steamworks` | Node modules, fewer users |
| Steam overlay | Needs `in-process-gpu` and a surface that keeps repainting; the game always repaints | Hard to get working with WebView2 | Similar to Electron |

**Recommendation: Electron.** A 3D game needs one known renderer more than it needs a small download. Revisit Tauri only if Linux and
Steam Deck are dropped. Check the state of each option again before starting; this comparison was written without building a package.

## Steps

1. **Desktop package.** Add `desktop/` with an Electron main process that loads `dist/index.html` through a custom `app://` protocol
   (module scripts do not run from `file://`), a preload script that defines `window.hollowboundHost`, `contextIsolation` on and
   `nodeIntegration` off. Save to `app.getPath('userData')/saves`, writing to a temporary file and renaming it.
2. **Measure on real hardware.** Frame time on a minimum, a typical and a high-end PC and on Steam Deck, at each quality preset. Set the
   store page's requirements from those numbers.
3. **Display options.** Windowed, borderless and exclusive modes, monitor choice, and a resolution list. The render scale and frame limit
   already exist.
4. **Steamworks.** Needs a partner account, an app id and the SDK, none of which are in this repository. Initialise it in the main
   process, forward achievements, and turn on Auto-Cloud for the save folder.
5. **Controller support declaration.** Test every screen with a controller only, then add a Steam Input layout. The game needs no text
   entry, so no on-screen keyboard is required.
6. **Steam Deck.** 1280x800 layout, text size, suspend and resume, 40 and 60 fps limits.
7. **Release engineering.** Windows code signing, depot scripts for `steamcmd`, a beta branch, crash reporting with consent.
8. **Store page and legal.** Capsule art, screenshots from a real PC, age rating questionnaire, generated-content disclosure, a licence for
   the repository, and `THIRD_PARTY_NOTICES.txt` in the installed folder.
