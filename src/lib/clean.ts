// Sağlayıcıların dağınık kategori ve içerik isimlerini toparlayan yardımcılar.
// Örnek: "TR | AKSİYON FİLMLERİ" -> "Aksiyon Filmleri", "|TR| 4K: Film Adı (2024)" -> "Film Adı"

// React Native (Hermes) uyumu için \p{L} yerine Latin + Türkçe harf aralıkları
const LETTER = /[A-Za-zÀ-ÖØ-öø-ɏĞğİıŞş]/;
const NON_LETTER = /[^A-Za-zÀ-ÖØ-öø-ɏĞğİıŞş]/g;
const NON_UPPER = /[^A-ZÀ-ÖØ-ÞĞİŞ]/g;

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}★☆✪✯●◆■▶►◄❤]/gu;

// Baştaki dil/ülke/kalite etiketleri: "TR |", "|TR|", "[TR]", "TR:", "4K-TR:", "VOD -", "FHD |" ...
const PREFIX =
  /^\s*(?:[|[(]\s*)?(?:[A-Z]{2,3}|VOD|VIP|4K|UHD|FHD|HD|SD|HEVC|H265)(?:\s*[-/]\s*(?:[A-Z]{2,3}|4K|UHD|FHD|HD))?\s*(?:[|\])]\s*|[:|\-–»]\s+|[:|»]\s*)/;

function stripPrefixes(s: string): string {
  let prev = '';
  let out = s;
  let guard = 0;
  while (out !== prev && guard++ < 4) {
    prev = out;
    out = out.replace(PREFIX, '');
  }
  return out;
}

/** Kelime Türkçe harf (Ç, Ğ, İ, Ö, Ş, Ü) içeriyorsa Türkçe kurallarla, yoksa (NETFLIX gibi) normal küçültür. */
function titleCaseTr(s: string): string {
  return s
    .split(/(\s+|-|\/)/)
    .map((w) => {
      if (!w || !LETTER.test(w[0])) return w;
      const tr = /[ÇĞİÖŞÜçğıöşü]/.test(w);
      const lower = tr ? w.toLocaleLowerCase('tr-TR') : w.toLowerCase();
      return (tr ? lower[0].toLocaleUpperCase('tr-TR') : lower[0].toUpperCase()) + lower.slice(1);
    })
    .join('');
}

function mostlyUpper(s: string): boolean {
  const letters = s.replace(NON_LETTER, '');
  if (letters.length < 3) return false;
  const upper = letters.replace(NON_UPPER, '').length;
  return upper / letters.length > 0.7;
}

export function cleanCategory(raw: string): string {
  let s = (raw || '').replace(EMOJI, ' ');
  s = stripPrefixes(s);
  s = s.replace(/\s*[|]+\s*$/g, '').replace(/^[\s|:\-–»]+/, '').replace(/\s*[|»]\s*/g, ' ');
  s = s.replace(/\s{2,}/g, ' ').trim();
  if (!s) s = raw.trim() || 'Diğer';
  return mostlyUpper(s) ? titleCaseTr(s) : s;
}

const PIPE_YEAR = /^(19[2-9]\d|20[0-4]\d)$/;
const PIPE_TAG = /^(?:(?:19[2-9]\d|20[0-4]\d)|\d{1,2}(?:[.,]\d{1,2})?|[A-Z0-9+]{1,6})$/;
const PIPE_WORD = /^(?:4k|uhd|fhd|hd|sd|tr|altyaz[ıi]l[ıi]|altyaz[ıi]|dublaj|multi|imdb.*)$/i;

/** "Ad | 2026 | 7.5 | NF" biçimi: sondaki yıl, puan ve kısa etiketleri ayırır. */
function splitPipes(s: string): { s: string; year: string } {
  if (!s.includes('|')) return { s, year: '' };
  const parts = s.split(/\s*\|\s*/).filter(Boolean);
  let i = parts.length;
  while (i > 1 && (PIPE_TAG.test(parts[i - 1]) || PIPE_WORD.test(parts[i - 1]))) i--;
  if (i === parts.length) return { s, year: '' };
  const year = parts.slice(i).find((p) => PIPE_YEAR.test(p)) ?? '';
  return { s: parts.slice(0, i).join(' | '), year };
}

export function cleanTitle(raw: string): { title: string; year: string } {
  let s = (raw || '').replace(EMOJI, ' ');
  s = stripPrefixes(s);
  const piped = splitPipes(s);
  s = piped.s;
  let year = piped.year;
  const y = year ? null : s.match(/[([]?\b(19[2-9]\d|20[0-4]\d)\b[)\]]?\s*$/);
  if (y) {
    year = y[1];
    s = s.slice(0, y.index).trim();
  }
  s = s.replace(/\s*[-|]\s*$/, '').replace(/\s{2,}/g, ' ').trim();
  if (!s) s = raw.trim();
  return { title: mostlyUpper(s) ? titleCaseTr(s) : s, year };
}

/** Görselsiz kartlar için isimden sabit bir renk üretir. */
export function colorFor(name: string): string {
  const palette = ['#3B2F5C', '#5C2A2A', '#1F4D45', '#2D3F66', '#5A4420', '#12303A', '#6B3A1E', '#4B1D3F', '#2E5E4E', '#33363D', '#264653', '#5E3A55'];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return palette[Math.abs(h) % palette.length];
}

/** Kanal logosu olmayanlar için kısa isim: "Spor 1 HD" -> "S1" */
export function shortName(name: string): string {
  const words = name.replace(/\b(HD|FHD|UHD|4K|SD|TR)\b/gi, '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return name.slice(0, 2).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 3).toLocaleUpperCase('tr-TR');
  return words
    .slice(0, 3)
    .map((w) => (/^\d+$/.test(w) ? w : w[0]))
    .join('')
    .toLocaleUpperCase('tr-TR');
}

export function normalizeSearch(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i');
}

export function formatDuration(sec: number): string {
  if (!isFinite(sec) || sec <= 0) return '';
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h > 0 ? `${h}s ${m}dk` : `${m} dk`;
}

/** "01:52:30" -> "1s 53dk"; başka biçimleri olduğu gibi döndürür. */
export function hmsLabel(s: string): string {
  const parts = s.split(':').map(Number);
  if (parts.length === 3 && parts.every((n) => isFinite(n))) return formatDuration(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  return s;
}
