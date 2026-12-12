// OkanTV - Electron ana süreç
// - Pencereyi açar, derlenmiş React arayüzünü (dist/) yükler
// - IPTV sunucularına giden isteklerde CORS'u aşar ve VLC gibi görünür
// - "VLC'de aç" ve tarayıcıda link açma işlerini yapar
const { app, BrowserWindow, ipcMain, shell, session, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const media = require('./media.cjs');

// Birçok IPTV sunucusu tanımadığı istemcileri reddettiği için VLC gibi görünüyoruz.
const USER_AGENT = 'VLC/3.0.21 LibVLC/3.0.21';
const DEV_URL = process.env.VITE_DEV_SERVER_URL;

function isHttp(url) {
  return /^https?:\/\//i.test(url || '');
}

/** IPTV isteklerinde CORS engelini kaldırır; hls.js / mpegts.js doğrudan yayına bağlanabilir. */
function setupNetwork() {
  const ses = session.defaultSession;
  const filter = { urls: ['http://*/*', 'https://*/*'] };

  ses.webRequest.onBeforeSendHeaders(filter, (details, callback) => {
    const headers = details.requestHeaders;
    if (!DEV_URL || !details.url.startsWith(DEV_URL)) {
      headers['User-Agent'] = USER_AGENT;
      // Bazı paneller Origin başlığı görünce isteği reddediyor
      delete headers.Origin;
      delete headers.origin;
    }
    callback({ requestHeaders: headers });
  });

  ses.webRequest.onHeadersReceived(filter, (details, callback) => {
    if (DEV_URL && details.url.startsWith(DEV_URL)) return callback({});
    const headers = details.responseHeaders || {};
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase().startsWith('access-control-')) delete headers[key];
    }
    headers['Access-Control-Allow-Origin'] = ['*'];
    headers['Access-Control-Allow-Headers'] = ['*'];
    headers['Access-Control-Allow-Methods'] = ['GET, HEAD, OPTIONS'];
    headers['Access-Control-Expose-Headers'] = ['*'];
    if (details.method === 'OPTIONS') {
      return callback({ responseHeaders: headers, statusLine: 'HTTP/1.1 204 No Content' });
    }
    callback({ responseHeaders: headers });
  });
}

/** Harici oynatıcı adayları: kullanıcının girdiği yol, sonra VLC, sonra mpv. */
function playerCandidates(custom) {
  const list = [];
  if (custom && custom.trim()) list.push(custom.trim());
  if (process.platform === 'win32') {
    for (const env of ['ProgramFiles', 'ProgramFiles(x86)', 'ProgramW6432']) {
      if (process.env[env]) list.push(path.join(process.env[env], 'VideoLAN', 'VLC', 'vlc.exe'));
    }
    list.push('C:\\Program Files\\VideoLAN\\VLC\\vlc.exe');
  } else if (process.platform === 'darwin') {
    list.push('/Applications/VLC.app/Contents/MacOS/VLC');
  }
  list.push('vlc', 'mpv');
  return [...new Set(list)];
}

function trySpawn(cmd, args) {
  return new Promise((resolve) => {
    try {
      const child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: false });
      child.once('error', () => resolve(false));
      child.once('spawn', () => {
        child.unref();
        resolve(true);
      });
    } catch {
      resolve(false);
    }
  });
}

ipcMain.handle('open-external', async (_e, url, player) => {
  if (!isHttp(url)) throw new Error('Sadece http/https linkleri destekleniyor');
  for (const cmd of playerCandidates(player)) {
    const looksLikePath = cmd.includes('/') || cmd.includes('\\');
    if (looksLikePath && !fs.existsSync(cmd)) continue;
    const args = cmd.toLowerCase().includes('vlc') ? [`:http-user-agent=${USER_AGENT}`, url] : [url];
    if (await trySpawn(cmd, args)) return cmd;
  }
  throw new Error("VLC bulunamadı. VLC'yi kurun ya da Ayarlar'dan oynatıcı yolunu girin.");
});

// Yayın analizi: ses türü, ses dilleri, süre
const probeCache = new Map();
ipcMain.handle('probe', async (_e, url, live) => {
  if (!isHttp(url)) throw new Error('Geçersiz link');
  const key = `${live ? 'L' : 'V'}|${url}`;
  if (probeCache.has(key)) return probeCache.get(key);
  const result = await media.probe(app, url, !!live);
  if (!result.error) probeCache.set(key, result);
  return result;
});

let transcodePort = null;
ipcMain.handle('transcode-port', async () => {
  if (!transcodePort) transcodePort = await media.startTranscodeServer(app);
  return transcodePort;
});

ipcMain.handle('open-url', async (_e, url) => {
  if (!isHttp(url)) throw new Error('Geçersiz link');
  await shell.openExternal(url);
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    title: 'OkanTV',
    backgroundColor: '#0D0E11',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  win.once('ready-to-show', () => win.show());

  // Arayüzdeki dış linkler (fragman vb.) varsayılan tarayıcıda açılsın
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isHttp(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    const allowed = DEV_URL ? url.startsWith(DEV_URL) : url.startsWith('file://');
    if (!allowed) event.preventDefault();
  });

  // F11 tam ekran, F12 geliştirici araçları
  win.webContents.on('before-input-event', (_e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') win.setFullScreen(!win.isFullScreen());
    if (input.key === 'F12') win.webContents.toggleDevTools();
  });

  if (DEV_URL) win.loadURL(DEV_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

// Tek kopya çalışsın
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) {
      if (w.isMinimized()) w.restore();
      w.focus();
    }
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    setupNetwork();
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
