// What the page may ask of the desktop: exactly the parts of DesktopHost in src/platform/platform.ts and nothing of Node.
const { contextBridge, ipcRenderer } = require('electron');

const info = ipcRenderer.sendSync('app:info'); let full = info.fullscreen, onPause = null;
ipcRenderer.on('app:fullscreen', (_e, on) => { full = !!on; }); ipcRenderer.on('app:pause', () => onPause?.());
contextBridge.exposeInMainWorld('hollowboundHost', {
  version: info.version, steam: info.steam, deck: info.deck,
  storage: { read: (k) => ipcRenderer.invoke('store:read', k), write: (k, t) => ipcRenderer.invoke('store:write', k, t), remove: (k) => ipcRenderer.invoke('store:remove', k) },
  achievements: { unlock: (id) => ipcRenderer.send('steam:achievement', id) },
  /** Load, temperature and so on, null where nothing reports them. */ gpu: () => ipcRenderer.invoke('app:gpu'),
  quit: () => ipcRenderer.send('app:quit'), setFullscreen: (on) => ipcRenderer.send('app:setFullscreen', on), isFullscreen: () => full,
  /** Another window came to the front, the Steam overlay opened, or the machine is going to sleep. */ onPause: (f) => { onPause = f; },
});
