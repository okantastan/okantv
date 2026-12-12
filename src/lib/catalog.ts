// Kataloğu toparlayan yardımcılar:
// - Film listesine karışmış dizi bölümlerini ayıklama
// - Aynı filmin farklı sürümlerini (TR/altyazı/4K) tek kartta toplama
// - Kategorileri türe (korku, aksiyon...) ve simgeli kutulara (gün, platform...) ayırma
import { cleanTitle, normalizeSearch } from './clean';

/* ---------------- Dizi bölümü tanıma ---------------- */

const EPISODE_PATTERNS: RegExp[] = [
  /^(.*?)[\s._\-–|:]*S(\d{1,2})[\s._-]*E(\d{1,4})\b/i,
  /^(.*?)[\s._\-–|:]*(\d{1,2})\.?\s*Sezon[\s._\-–,]*(\d{1,4})\.?\s*B[öo]l[üu]m/i,
  /^(.*?)[\s._\-–|:]*Sezon\s*(\d{1,2})[\s._\-–,]*B[öo]l[üu]m\s*(\d{1,4})/i,
  /^(.*?)[\s._\-–|:]+(\d{1,2})x(\d{1,3})\b/i,
];
const EPISODE_ONLY = /^(.*?)[\s._\-–|:]*(\d{1,4})\.?\s*B[öo]l[üu]m\b/i;

export interface ParsedEpisode {
  show: string;
  season: number;
  episode: number;
}

export function parseEpisode(raw: string): ParsedEpisode | null {
  for (const re of EPISODE_PATTERNS) {
    const m = raw.match(re);
    if (m && m[1].trim()) return { show: cleanTitle(m[1]).title, season: Number(m[2]), episode: Number(m[3]) };
  }
  const m = raw.match(EPISODE_ONLY);
  if (m && m[1].trim()) return { show: cleanTitle(m[1]).title, season: 1, episode: Number(m[2]) };
  return null;
}

/** "YERLİ DİZİLER", "Pazartesi Dizileri", "TV Series" gibi kategoriler */
export function isSeriesLikeCategory(raw: string): boolean {
  return /\b(dizi|diziler|dizileri|series|sezon|season|bolum|episode|episodes)\b/.test(normalizeSearch(raw));
}

/* ---------------- Sürümleri birleştirme ---------------- */

export function titleKey(title: string): string {
  return normalizeSearch(title).replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Ham isimden okunur bir sürüm etiketi çıkarır: "Türkçe Dublaj · 4K" gibi. */
export function versionLabel(raw: string, categoryName: string): string {
  const u = ` ${normalizeSearch(raw).toUpperCase()} `;
  const tags: string[] = [];
  const has = (re: RegExp) => re.test(u);
  if (has(/DUAL|COKLU DIL|CIFT DIL/)) tags.push('Çift dil');
  else if (has(/DUBLAJ|TURKCE|[^A-Z]TR[^A-Z]/)) tags.push('Türkçe');
  if (has(/ALTYAZI|[^A-Z]ALT[^A-Z]|[^A-Z]SUB/)) tags.push('Altyazılı');
  if (has(/[^A-Z](EN|ENG)[^A-Z]|INGILIZCE/) && !tags.includes('Türkçe')) tags.push('İngilizce');
  if (has(/4K|UHD|2160/)) tags.push('4K');
  else if (has(/FHD|1080/)) tags.push('1080p');
  else if (has(/[^A-Z]HD[^A-Z]|720/)) tags.push('720p');
  if (has(/HEVC|H265|X265/)) tags.push('HEVC');
  return tags.length ? tags.join(' · ') : categoryName || 'Standart';
}

/** Türkçe sürümleri öne alır. */
export function versionScore(raw: string): number {
  const label = versionLabel(raw, '');
  let s = 0;
  if (label.includes('Türkçe') || label.includes('Çift dil')) s += 10;
  if (label.includes('Altyazılı')) s += 5;
  if (label.includes('1080p') || label.includes('4K')) s += 1;
  return s;
}

/* ---------------- Türler ---------------- */

export interface Genre {
  key: string;
  label: string;
  words: string[];
}

export const GENRES: Genre[] = [
  { key: 'aksiyon', label: 'Aksiyon', words: ['aksiyon', 'action'] },
  { key: 'korku', label: 'Korku', words: ['korku', 'horror'] },
  { key: 'komedi', label: 'Komedi', words: ['komedi', 'comedy'] },
  { key: 'gerilim', label: 'Gerilim', words: ['gerilim', 'thriller'] },
  { key: 'dram', label: 'Dram', words: ['dram', 'drama'] },
  { key: 'bilimkurgu', label: 'Bilim Kurgu', words: ['bilim kurgu', 'bilimkurgu', 'sci fi', 'scifi', 'science fiction'] },
  { key: 'macera', label: 'Macera', words: ['macera', 'adventure'] },
  { key: 'suc', label: 'Suç', words: ['suc', 'crime', 'polisiye'] },
  { key: 'romantik', label: 'Romantik', words: ['romantik', 'romance', 'romantic', 'ask'] },
  { key: 'fantastik', label: 'Fantastik', words: ['fantastik', 'fantasy'] },
  { key: 'animasyon', label: 'Animasyon', words: ['animasyon', 'animation', 'anime', 'cizgi'] },
  { key: 'aile', label: 'Aile', words: ['aile', 'family', 'cocuk', 'kids'] },
  { key: 'gizem', label: 'Gizem', words: ['gizem', 'mystery'] },
  { key: 'belgesel', label: 'Belgesel', words: ['belgesel', 'documentary'] },
  { key: 'savas', label: 'Savaş', words: ['savas', 'war'] },
  { key: 'tarih', label: 'Tarih', words: ['tarih', 'tarihi', 'history', 'historical'] },
  { key: 'western', label: 'Western', words: ['western', 'kovboy'] },
  { key: 'muzik', label: 'Müzik', words: ['muzik', 'muzikal', 'music', 'musical'] },
];

function wordsOf(text: string): string {
  return ` ${normalizeSearch(text).replace(/[^a-z0-9]+/g, ' ')} `;
}

/** Bir metinde geçen türler (kategori adı ya da "Dram, Gerilim" gibi tür alanı). */
export function genresIn(text: string): string[] {
  if (!text) return [];
  const w = wordsOf(text);
  return GENRES.filter((g) => g.words.some((word) => w.includes(` ${word} `))).map((g) => g.key);
}

export const genreLabel = (key: string) => GENRES.find((g) => g.key === key)?.label ?? key;

/* ---------------- Simgeli kategori kutuları ---------------- */

const DAYS: [string, string][] = [
  ['pazartesi', 'Pzt'],
  ['sali', 'Sal'],
  ['carsamba', 'Çar'],
  ['persembe', 'Per'],
  ['cumartesi', 'Cmt'],
  ['cuma', 'Cum'],
  ['pazar', 'Paz'],
];
const PLATFORMS = ['netflix', 'disney', 'amazon', 'prime', 'blutv', 'blu tv', 'exxen', 'gain', 'hbo', 'max', 'apple', 'puhu', 'tabii', 'mubi', 'tod', 'tv+', 'paramount'];

export type TileKind = 'day' | 'platform' | 'kids' | 'local' | 'foreign' | 'new' | 'other';

export function tileKind(name: string): { kind: TileKind; short?: string; dayIndex?: number } {
  const w = wordsOf(name);
  for (let i = 0; i < DAYS.length; i++) {
    if (w.includes(` ${DAYS[i][0]} `)) return { kind: 'day', short: DAYS[i][1], dayIndex: ['pazartesi', 'sali', 'carsamba', 'persembe', 'cumartesi', 'cuma', 'pazar'].indexOf(DAYS[i][0]) };
  }
  if (PLATFORMS.some((p) => w.includes(` ${p} `))) return { kind: 'platform' };
  if (/ (cocuk|kids|cizgi) /.test(w)) return { kind: 'kids' };
  if (/ (yeni|new|vizyon|son eklenen) /.test(w)) return { kind: 'new' };
  if (/ (yerli|turk|tr) /.test(w)) return { kind: 'local' };
  if (/ (yabanci|foreign|hollywood) /.test(w)) return { kind: 'foreign' };
  return { kind: 'other' };
}

/** Haftanın günü sıralaması için (Pazartesi=0 ... Pazar=6). */
export function daySortIndex(name: string): number {
  const order = ['pazartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'cumartesi', 'pazar'];
  const w = wordsOf(name);
  // önce uzun isimler (cumartesi/pazartesi) eşleşsin
  for (const d of ['pazartesi', 'cumartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'pazar']) {
    if (w.includes(` ${d} `)) return order.indexOf(d);
  }
  return 99;
}

/* ---------------- Platform rozeti ---------------- */

export interface Platform {
  key: string;
  label: string;
  color: string;
}

const PLATFORM_LIST: (Platform & { words: string[] })[] = [
  { key: 'netflix', label: 'Netflix', color: '#B81D24', words: ['netflix', 'nf'] },
  { key: 'disney', label: 'Disney+', color: '#1A3C8F', words: ['disney', 'disney plus', 'disneyplus'] },
  { key: 'prime', label: 'Prime Video', color: '#1F6FB2', words: ['amazon', 'prime', 'prime video'] },
  { key: 'max', label: 'Max', color: '#3B2CC4', words: ['hbo', 'hbo max', 'max'] },
  { key: 'apple', label: 'Apple TV+', color: '#3A3A3C', words: ['apple', 'apple tv'] },
  { key: 'blutv', label: 'BluTV', color: '#1677C7', words: ['blutv', 'blu tv'] },
  { key: 'exxen', label: 'Exxen', color: '#D4A017', words: ['exxen'] },
  { key: 'gain', label: 'Gain', color: '#6C2BD9', words: ['gain'] },
  { key: 'tabii', label: 'tabii', color: '#0E8F6E', words: ['tabii'] },
  { key: 'puhu', label: 'puhutv', color: '#E2462B', words: ['puhu', 'puhutv'] },
  { key: 'tod', label: 'TOD', color: '#7A1FA2', words: ['tod', 'bein connect'] },
  { key: 'mubi', label: 'MUBI', color: '#2B2B2B', words: ['mubi'] },
  { key: 'paramount', label: 'Paramount+', color: '#0064FF', words: ['paramount'] },
];

/** Kategori ya da başlıkta geçen yayın platformu. */
export function platformOf(...texts: (string | undefined)[]): Platform | null {
  for (const text of texts) {
    if (!text) continue;
    const w = wordsOf(text);
    for (const p of PLATFORM_LIST) {
      if (p.words.some((word) => w.includes(` ${word} `))) return { key: p.key, label: p.label, color: p.color };
    }
  }
  return null;
}
