// The desktop version: a window around the same build the browser runs, saves in files, and Steam when it is there.
const { app, BrowserWindow, ipcMain, shell, Menu, session, powerMonitor, protocol, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { createSteam, appIdFrom } = require('./steam.cjs');
const { createFiles, readWindow } = require('./files.cjs');
const { serve } = require('./serve.cjs');
const { createGpuMonitor } = require('./gpu.cjs');
const { STEAM_APP_ID } = require('./steamAppId.cjs');

// One fixed folder for saves and log, whatever the build is called (Steam Auto-Cloud is pointed at its saves folder):
// Windows %APPDATA%\Hollowbound, Linux and Steam Deck ~/.config/Hollowbound.
app.setPath('userData', app.commandLine.getSwitchValue('user-data-dir') || path.join(app.getPath('appData'), 'Hollowbound'));
const DATA = app.getPath('userData'), LOG = path.join(DATA, 'logs', 'main.log'), WINDOW = path.join(DATA, 'window.json');
const files = createFiles(path.join(DATA, 'saves'));

/** A line in logs/main.log, which starts afresh once it passes 1 MB, and on the console. */
function log(msg) {
  console.log(msg);
  try { fs.mkdirSync(path.dirname(LOG), { recursive: true }); fs.appendFileSync(LOG, `${new Date().toISOString()} ${msg}\n`); } catch { /* nowhere to write: play on */ }
}
try { if (fs.statSync(LOG).size > 1_000_000) fs.rmSync(LOG); } catch { /* no log yet */ }
process.on('uncaughtException', (e) => log(`[main] ${(e && e.stack) || e}`));

const steam = createSteam({
  appId: appIdFrom(process.env, STEAM_APP_ID), release: app.isPackaged, log,
  // the SDK's redistributable_bin: in the packaged game's resources, beside the executable, or in the repository
  sdkDirs: app.isPackaged ? [path.join(process.resourcesPath, 'steamworks_sdk'), path.join(path.dirname(app.getPath('exe')), 'steamworks_sdk')] : [path.join(__dirname, '..', 'steamworks_sdk')],
});

// The game reads its files with fetch and runs as modules, neither of which works from file://, so it has an address of its own.
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
const HOME = 'app://hollowbound/index.html';

let win = null;
if (!app.requestSingleInstanceLock()) app.quit(); // already running: that window comes to the front (below)
else if (steam.start() === 'restart') app.quit(); // started outside Steam: Steam starts it again
else run();

function logGpus() {
  const maker = { 0x10de: 'NVIDIA', 0x1002: 'AMD', 0x8086: 'Intel' };
  app.getGPUInfo('basic').then((i) => log(`[gpu] ${(i.gpuDevice || []).map((d) => `${maker[d.vendorId] || `vendor ${Number(d.vendorId).toString(16)}`} ${d.deviceString || `device ${Number(d.deviceId).toString(16)}`}${d.active ? ' (in use)' : ''}`).join(', ') || 'none found'}`)).catch((e) => log(`[gpu] ${e}`));
}

function run() {
  const { deck } = steam.info();
  // laptops with two graphics chips: draw on the faster one, which Windows does not pick by itself
  if (!process.env.HOLLOWBOUND_LOW_POWER_GPU) app.commandLine.appendSwitch('force_high_performance_gpu');
  // the game talks to nobody: this stops Chromium's own errands, such as looking for updates to its components
  // The game needs no network. Chromium still asks for things on its own (a spelling dictionary at every start on Linux, even with
  // the spell checker off), so names do not resolve and proxies are ignored. Steam has its own connection and is not affected.
  for (const k of ['disable-component-update', 'disable-background-networking', 'disable-domain-reliability', 'no-proxy-server']) app.commandLine.appendSwitch(k);
  app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
  // on Windows the Steam overlay can only draw over the game when the graphics work happens in this process
  if (steam.available() && process.platform === 'win32' && !process.env.HOLLOWBOUND_NO_OVERLAY_FIX) { app.commandLine.appendSwitch('in-process-gpu'); app.commandLine.appendSwitch('disable-direct-composition'); }
  Menu.setApplicationMenu(null); // no menu bar, and none of its reload or developer shortcuts
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

  function createWindow() {
    const kept = readWindow(WINDOW, screen.getAllDisplays().map((d) => d.workArea));
    win = new BrowserWindow({
      width: 1280, height: 800, ...kept.bounds, minWidth: 960, minHeight: 600, fullscreen: deck || kept.fullscreen, show: false, backgroundColor: '#0b0a09', title: 'Hollowbound', icon: path.join(__dirname, '..', 'build', 'icon.png'),
      webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, autoplayPolicy: 'no-user-gesture-required' },
    });
    const w = win, tell = (ch, v) => { if (!w.isDestroyed()) w.webContents.send(ch, v); };
    w.once('ready-to-show', () => { if (kept.maximized && !w.isFullScreen()) w.maximize(); w.show(); w.focus(); });
    w.on('enter-full-screen', () => tell('app:fullscreen', true)); w.on('leave-full-screen', () => tell('app:fullscreen', false));
    w.on('close', () => { try { fs.writeFileSync(WINDOW, JSON.stringify({ bounds: w.getNormalBounds(), maximized: w.isMaximized(), fullscreen: w.isFullScreen() })); } catch { /* opens at its usual size next time */ } });
    w.on('closed', () => { win = null; }); w.on('page-title-updated', (e) => e.preventDefault());
    w.on('blur', () => tell('app:pause')); // another window is in front: the game waits
    w.webContents.on('before-input-event', (e, k) => {
      if (k.type !== 'keyDown' || k.isAutoRepeat) return;
      if (k.key === 'F11' || (k.key === 'Enter' && k.alt)) { w.setFullScreen(!w.isFullScreen()); e.preventDefault(); }
      else if (k.key === 'F12' && !app.isPackaged) w.webContents.toggleDevTools();
    });
    // the page never leaves the game and opens no windows; links go to the player's browser
    w.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) void shell.openExternal(url); return { action: 'deny' }; });
    w.webContents.on('will-navigate', (e) => e.preventDefault());
    w.webContents.on('console-message', (e) => { if (e.level === 'error') log(`[page] ${e.message}`); });
    let again = 0; w.webContents.on('render-process-gone', (_e, d) => { log(`[main] page gone: ${d.reason} (${d.exitCode})`); if (d.reason !== 'clean-exit' && again++ < 3) w.reload(); });
    steam.onOverlay((open) => { if (open) tell('app:pause'); });
    void w.loadURL(HOME);
  }

  ipcMain.handle('store:read', (_e, k) => files.read(k)); ipcMain.handle('store:write', (_e, k, t) => files.write(k, t)); ipcMain.handle('store:remove', (_e, k) => files.remove(k));
  ipcMain.handle('app:gpu', createGpuMonitor()); // asked about once a second while the F3 display is open, otherwise never
  ipcMain.on('app:quit', () => app.quit()); ipcMain.on('app:setFullscreen', (_e, on) => win?.setFullScreen(!!on));
  ipcMain.on('app:info', (e) => { e.returnValue = { ...steam.info(), fullscreen: !!win?.isFullScreen(), version: app.getVersion() }; });
  ipcMain.on('steam:achievement', (_e, id) => steam.unlockAchievement(id));

  app.whenReady().then(() => {
    log(`[main] Hollowbound ${app.getVersion()} on ${process.platform} ${process.arch}, Electron ${process.versions.electron}`);
    const s = session.defaultSession, may = (p) => p === 'pointerLock' || p === 'fullscreen';
    protocol.handle('app', serve(path.join(__dirname, '..', 'dist')));
    s.setSpellCheckerEnabled(false); s.setPermissionRequestHandler((_w, p, ok) => ok(may(p))); s.setPermissionCheckHandler((_w, p) => may(p));
    createWindow(); logGpus();
    for (const ev of ['suspend', 'lock-screen']) powerMonitor.on(ev, () => { if (win) win.webContents.send('app:pause'); }); // a Deck's power button, a laptop's lid
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => steam.shutdown());
}
