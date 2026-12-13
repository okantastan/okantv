// Ortak HTTP yardımcıları (masaüstü ve Android TV aynı kodu kullanır).
// React Native'de URL/URLSearchParams/TextDecoder tam desteklenmediği için küçük kendi sürümlerimiz var.

/** Birçok IPTV sunucusu tanımadığı istemcileri reddettiği için VLC gibi görünüyoruz. */
export const USER_AGENT = 'VLC/3.0.21 LibVLC/3.0.21';

export async function httpGet(url: string): Promise<string> {
  let r: Response;
  try {
    // Tarayıcı User-Agent başlığını sessizce yok sayar (Electron'da ana süreç ekliyor), Android'de gönderilir.
    r = await fetch(url, { cache: 'no-store', headers: { 'User-Agent': USER_AGENT } });
  } catch {
    throw new Error('Sunucuya bağlanılamadı. Adresi ve internet bağlantını kontrol et.');
  }
  if (!r.ok) throw new Error(`Sunucu ${r.status} hatası döndürdü`);
  return r.text();
}

export function buildQuery(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
}

/** "http://alan.com:8080/yol?x=1" -> { origin, path, query } */
export function splitUrl(input: string): { origin: string; path: string; query: Record<string, string> } | null {
  const m = input.trim().match(/^(https?:\/\/[^/?#]+)([^?#]*)(?:\?([^#]*))?/i);
  if (!m) return null;
  const query: Record<string, string> = {};
  for (const part of (m[3] || '').split('&')) {
    if (!part) continue;
    const i = part.indexOf('=');
    const k = decodeURIComponent((i < 0 ? part : part.slice(0, i)).replace(/\+/g, ' '));
    const v = i < 0 ? '' : decodeURIComponent(part.slice(i + 1).replace(/\+/g, ' '));
    query[k] = v;
  }
  return { origin: m[1], path: m[2] || '/', query };
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 -> UTF-8 metin (EPG başlıkları için). */
export function base64ToUtf8(s: string): string {
  try {
    const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
    const bytes: number[] = [];
    for (let i = 0; i < clean.length; i += 4) {
      const n = [0, 1, 2, 3].map((j) => (i + j < clean.length ? B64.indexOf(clean[i + j]) : -1));
      const v = ((n[0] & 63) << 18) | ((Math.max(n[1], 0) & 63) << 12) | ((Math.max(n[2], 0) & 63) << 6) | (Math.max(n[3], 0) & 63);
      bytes.push((v >> 16) & 255);
      if (n[2] >= 0) bytes.push((v >> 8) & 255);
      if (n[3] >= 0) bytes.push(v & 255);
    }
    let out = '';
    for (let i = 0; i < bytes.length; ) {
      const b = bytes[i++];
      if (b < 0x80) out += String.fromCharCode(b);
      else if (b < 0xe0) out += String.fromCharCode(((b & 31) << 6) | (bytes[i++] & 63));
      else if (b < 0xf0) out += String.fromCharCode(((b & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63));
      else {
        const cp = ((b & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
        out += String.fromCodePoint(cp);
      }
    }
    return out;
  } catch {
    return s;
  }
}
