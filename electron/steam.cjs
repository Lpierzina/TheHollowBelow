// Steam, through steamworks-ffi-node. All of it is optional: with no App ID, no Steam client or no Steamworks library beside
// the game (Valve's licence keeps that out of a public repository), the game runs as it is and every call here does nothing.
// Saves need no code: Steam Auto-Cloud watches the saves folder (docs/STEAM_ROADMAP.md).
const fs = require('node:fs');
const path = require('node:path');

/** Where the Steamworks SDK keeps the library for a platform. */
function libFile(platform = process.platform) { return platform === 'win32' ? 'redistributable_bin/win64/steam_api64.dll' : platform === 'darwin' ? 'redistributable_bin/osx/libsteam_api.dylib' : 'redistributable_bin/linux64/libsteam_api.so'; }
/** Steam's own (set when Steam starts the game), else STEAM_APP_ID, else the one in steamAppId.cjs. */
function appIdFrom(env, configured) { for (const v of [env.SteamAppId, env.STEAM_APP_ID, configured]) { const n = Number(v); if (Number.isInteger(n) && n > 0) return n; } return 0; }

function createSteam({ appId, sdkDirs, release, log = console.log, load = () => require('steamworks-ffi-node'), exists = fs.existsSync, env = process.env }) {
  const deck = env.SteamDeck === '1'; let sdk = null, timer = null;
  return {
    /** True when Steam is on, false when the game runs without it, 'restart' when Steam is about to start the game again. */
    start() {
      if (!appId) { log('[steam] no App ID set: running without Steam'); return false; }
      const dir = sdkDirs.find((d) => exists(path.join(d, libFile()))); if (!dir) { log(`[steam] no Steamworks library (${libFile()}): running without Steam`); return false; }
      try {
        const lib = load(), s = (lib.default ?? lib.SteamworksSDK).getInstance();
        s.setLogger?.({ debug() {}, info() {}, warn: (...a) => log(`[steamworks] ${a.join(' ')}`), error: (...a) => log(`[steamworks] ${a.join(' ')}`) }); s.setSdkPath(dir);
        if (release && appId !== 480 && s.restartAppIfNecessary(appId)) { log('[steam] starting again through Steam'); return 'restart'; }
        if (!s.init({ appId })) { log('[steam] Steam did not start (is the client running and signed in?)'); return false; }
        sdk = s; timer = setInterval(() => { try { s.runCallbacks(); } catch { /* Steam went away */ } }, 100); timer.unref?.(); log(`[steam] on for app ${appId}${deck ? ' (Steam Deck)' : ''}`); return true;
      } catch (e) { log(`[steam] failed to start: ${e && e.message}`); sdk = null; return false; }
    },
    available: () => sdk !== null, info: () => ({ steam: sdk !== null, deck }),
    unlockAchievement(id) { if (!sdk || typeof id !== 'string' || !/^[A-Z0-9_]{1,64}$/.test(id)) return; Promise.resolve(sdk.achievements.unlockAchievement(id)).catch((e) => log(`[steam] achievement ${id} failed: ${e && e.message}`)); },
    onOverlay(cb) { if (!sdk) return; try { sdk.overlay.onGameOverlayActivated((e) => cb(!!e.active)); } catch { /* no overlay */ } },
    shutdown() { if (timer) clearInterval(timer); timer = null; if (sdk) { try { sdk.shutdown(); } catch { /* already gone */ } } sdk = null; },
  };
}
module.exports = { createSteam, appIdFrom, libFile };
