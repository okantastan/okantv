// Arayüze (renderer) sadece ihtiyaç duyduğu iki işlevi açar.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('okantv', {
  openExternal: (url, player) => ipcRenderer.invoke('open-external', url, player),
  openUrl: (url) => ipcRenderer.invoke('open-url', url),
  platform: process.platform,
});
