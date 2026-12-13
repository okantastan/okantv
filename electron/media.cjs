// Yayın analizi ve ses dönüştürme (FFmpeg).
//
// Tarayıcı motoru AC3 / E-AC3 / MP2 / DTS seslerini çalamıyor; MKV dosyalarını da her zaman açamıyor.
// Bu durumda yayını FFmpeg'den geçiriyoruz: görüntü olduğu gibi kopyalanır (kalite kaybı yok),
// ses anlık olarak AAC'ye çevrilir ve MPEG-TS olarak arayüze akıtılır.
const { spawn } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');

const USER_AGENT = 'VLC/3.0.21 LibVLC/3.0.21';

function isHttp(url) {
  return /^https?:\/\//i.test(url || '');
}

function ffmpegPath(app) {
  if (process.env.OKANTV_FFMPEG) return process.env.OKANTV_FFMPEG;
  const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const candidates = [
    path.join(process.resourcesPath || '', 'ffmpeg', exe),
    path.join(__dirname, '..', 'vendor', 'ffmpeg', process.platform === 'win32' ? 'win' : process.platform, exe),
  ];
  if (!app.isPackaged) candidates.reverse();
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return exe; // sistemde kuruluysa PATH'ten
}

function httpInputArgs(url) {
  if (!isHttp(url)) return [];
  return ['-user_agent', USER_AGENT, '-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5'];
}

/** "Duration", akışlar ve diller gibi bilgileri FFmpeg çıktısından okur. */
function parseProbe(text) {
  const d = text.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  const duration = d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : null;
  const fmt = (text.match(/Input #0, (.+?), from/) || [])[1] || '';
  const audio = [];
  let video = null;
  let subtitles = 0;
  const re = /Stream #0:(\d+)(?:\[0x[0-9a-fA-F]+\])?(?:\(([A-Za-z]{2,3})\))?: (Video|Audio|Subtitle): ([A-Za-z0-9_]+)([^\n]*)/g;
  let m;
  while ((m = re.exec(text))) {
    const [, , lang, type, codec, rest] = m;
    if (type === 'Audio') {
      const ch = (rest.match(/\b(mono|stereo|5\.1(?:\(side\))?|7\.1|\d+ channels)\b/) || [])[1] || '';
      audio.push({ index: audio.length, codec: codec.toLowerCase(), lang: (lang || '').toLowerCase(), channels: ch, isDefault: /\(default\)/.test(rest) });
    } else if (type === 'Video' && !video) {
      if (/attached pic/.test(rest)) continue;
      const wh = rest.match(/\b(\d{2,5})x(\d{2,5})\b/);
      video = { codec: codec.toLowerCase(), width: wh ? Number(wh[1]) : 0, height: wh ? Number(wh[2]) : 0 };
    } else if (type === 'Subtitle') subtitles++;
  }
  let error = null;
  if (!video && audio.length === 0) {
    const lines = text.trim().split(/\r?\n/).filter((l) => l && !/At least one output file/.test(l));
    error = lines[lines.length - 1] || 'Yayın açılamadı';
  }
  return { duration, format: fmt, audio, video, subtitles, error };
}

function probe(app, url, live) {
  return new Promise((resolve) => {
    const args = ['-hide_banner', '-nostdin', ...httpInputArgs(url)];
    if (live) args.push('-probesize', '3000000', '-analyzeduration', '3000000');
    args.push('-i', url);
    let out = '';
    let done = false;
    let child;
    try {
      child = spawn(ffmpegPath(app), args, { windowsHide: true });
    } catch (e) {
      return resolve({ error: `FFmpeg başlatılamadı: ${e.message}` });
    }
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(parseProbe(out));
    };
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        /* yok say */
      }
      finish();
    }, live ? 12000 : 20000);
    child.stderr.on('data', (d) => {
      out += d.toString();
      if (out.length > 200000) out = out.slice(-200000);
    });
    child.on('error', (e) => {
      out += `\n${e.message}`;
      finish();
    });
    child.on('close', finish);
  });
}

/** 127.0.0.1 üzerinde ses dönüştüren akış sunucusu. /t?u=<link>&a=<ses no>&ss=<saniye>&live=1 */
function startTranscodeServer(app) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' });
        return res.end();
      }
      if (u.pathname !== '/t') {
        res.writeHead(404);
        return res.end();
      }
      const src = u.searchParams.get('u') || '';
      if (!isHttp(src)) {
        res.writeHead(400);
        return res.end('gecersiz');
      }
      const audioIndex = Math.max(0, Number(u.searchParams.get('a') || 0) | 0);
      const ss = Math.max(0, Number(u.searchParams.get('ss') || 0));
      const live = u.searchParams.get('live') === '1';

      const args = ['-hide_banner', '-loglevel', 'error', '-nostdin', ...httpInputArgs(src)];
      if (ss > 0 && !live) args.push('-ss', ss.toFixed(2));
      args.push(
        '-i', src,
        '-map', '0:v:0?',
        '-map', `0:a:${audioIndex}?`,
        '-c:v', 'copy',
        '-c:a', 'aac', '-ac', '2', '-b:a', '192k',
        '-af', 'aresample=async=1000',
        '-sn', '-dn',
        '-f', 'mpegts', '-muxdelay', '0', '-muxpreload', '0',
        'pipe:1',
      );

      let child;
      try {
        child = spawn(ffmpegPath(app), args, { windowsHide: true });
      } catch (e) {
        res.writeHead(500);
        return res.end(String(e.message));
      }
      res.writeHead(200, {
        'Content-Type': 'video/mp2t',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-cache',
      });
      child.stdout.pipe(res);
      child.stderr.on('data', () => {
        /* hata çıktısını boşalt */
      });
      const kill = () => {
        try {
          child.kill('SIGKILL');
        } catch {
          /* yok say */
        }
      };
      req.on('close', kill);
      res.on('close', kill);
      child.on('close', () => res.end());
      child.on('error', () => res.end());
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

module.exports = { probe, startTranscodeServer, parseProbe, ffmpegPath };
