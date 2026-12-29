# The desktop version

The same game in a window of its own (Electron), for Windows x64 and Linux x64, which covers the Steam Deck. This is the version meant
for Steam. It is a **test build**: not code-signed, no App ID yet, measured on one real graphics card so far and never on a
Steam Deck.

## Getting a copy to test

1. On GitHub: **Actions › Desktop builds**, open the newest run with a green tick (or **Run workflow** to make one).
2. Under **Artifacts** download **Hollowbound-windows-x64** or **Hollowbound-linux-x64**. You have to be signed in to GitHub.
3. Unzip it anywhere, keep the files together, and start `Hollowbound.exe`. On Linux: `chmod +x hollowbound`, then `./hollowbound --no-sandbox`.

Windows SmartScreen asks first because the build is not signed: **More info › Run anyway**.

| | |
| --- | --- |
| Full screen | F11 or Alt+Enter, or Settings. The first start fills the screen; afterwards it opens the way it was closed |
| Performance | F3 shows frame rate, frame times and the graphics card. Load, temperature, power, clock and memory appear for NVIDIA cards (Windows and Linux) and for AMD cards on Linux, the Steam Deck included; other cards show frame times only. The card is asked once a second and only while the display is open |
| Saves and settings | `%APPDATA%\Hollowbound\saves`, on Linux `~/.config/Hollowbound/saves`. Browser saves are separate |
| Log | `logs/main.log` beside the saves folder. The `[gpu]` line names the graphics chips and the one in use |
| Pausing | The game pauses when another window comes to the front, when the Steam overlay opens and when the machine sleeps |
| Two graphics chips | The game asks for the faster one. If the log says otherwise: Windows Settings › System › Display › Graphics, add `Hollowbound.exe`, High performance |

The number in the corner of the title names the build.

## How it is put together

| File | What it does |
| --- | --- |
| `electron/main.cjs` | The window, full screen, log, pausing, one copy at a time |
| `electron/serve.cjs` | Hands the build to the page at `app://hollowbound/`, and nothing outside `dist/` |
| `electron/files.cjs` | Saves as files, written to a temporary file first and then renamed |
| `electron/gpu.cjs` | Asks the graphics card for its load and temperature, for F3: `nvidia-smi`, which comes with NVIDIA's driver, or the files AMD's driver keeps under `/sys` |
| `electron/preload.cjs` | The few things the page may ask for: `DesktopHost` in `src/platform/platform.ts` |
| `electron/steam.cjs`, `steamAppId.cjs` | Steam: achievements, the overlay, starting again through Steam. Off until there is an App ID |
| `electron-builder.yml` | What goes into the package |
| `tools/desktop/smoke.mjs` | Starts a packaged game and plays its first minute |

The page has no access to Node, runs in Chromium's sandbox, cannot leave the game and makes no network requests. Chromium's own requests are shut off too: names do not resolve inside the
game's window. Checked on Linux with a logging proxy, 27 December 2026.

`npm run desktop` builds and starts it on your own machine. `npm run dist:win` (on Windows) and `npm run dist:linux` (on Linux) make the
folders in `release/`. Each has to be made on its own system, because the Steam library has a native part for each.

## Turning Steam on

1. **Library.** Valve's licence keeps the Steamworks SDK out of a public repository. Download it from partner.steamgames.com and copy its
   `redistributable_bin` folder to `steamworks_sdk/redistributable_bin` here (it is ignored by Git), or into a finished build at
   `resources/steamworks_sdk/redistributable_bin`.
2. **App ID.** Put it in `electron/steamAppId.cjs`. To try things before you have one, start the game with the environment variable
   `STEAM_APP_ID=480` (Valve's test app) while the Steam client is running.
3. **Achievements** to create in Steamworks: `ACH_FIRST_RESCUE`, `ACH_HIDDEN_DEN`, `ACH_REFORGED`, `ACH_THE_DEEP`, `ACH_STONE_WARDEN`,
   `ACH_FIRST_SEAL`, `ACH_CHAPTER_ONE`.
4. **Cloud saves:** Steam Auto-Cloud, no code needed. Root `WinAppDataRoaming`, folder `Hollowbound/saves`, pattern `*.json`, with an
   override of the root to `LinuxXdgConfigHome` for Linux.
5. **Launch options:** Windows `Hollowbound.exe`; Linux and Steam Deck `hollowbound` with the argument `--no-sandbox`.
6. **Upload:** fill in the ids in `steam/app_build.vdf` and run `steamcmd +login <account> +run_app_build <full path>/steam/app_build.vdf +quit`.

With no library, no App ID or no Steam client the game runs without Steam and says why in the log.
