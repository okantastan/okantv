// Arayüze (renderer) sadece ihtiyaç duyduğu iki işlevi açar.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('okantv', {
  openExternal: (url, player) => ipcRenderer.invoke('open-external', url, player),
  openUrl: (url) => ipcRenderer.invoke('open-url', url),
  probe: (url, live) => ipcRenderer.invoke('probe', url, live),
  transcodePort: () => ipcRenderer.invoke('transcode-port'),
  platform: process.platform,
});
