// İsteğe bağlı: kullanıcı kendi TMDB API anahtarını girerse, içeriğin Türkiye'de
// hangi platformda olduğunu TMDB'nin verdiği logolarla gösteririz.
export interface WatchProvider {
  name: string;
  logo: string;
}

const cache = new Map<string, Promise<WatchProvider[]>>();

export function watchProviders(kind: 'movie' | 'tv', tmdbId: string, apiKey: string): Promise<WatchProvider[]> {
  if (!tmdbId || !apiKey) return Promise.resolve([]);
  const key = `${kind}:${tmdbId}`;
  let p = cache.get(key);
  if (!p) {
    p = fetch(`https://api.themoviedb.org/3/${kind}/${encodeURIComponent(tmdbId)}/watch/providers?api_key=${encodeURIComponent(apiKey)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const tr = j?.results?.TR;
        const list = [...(tr?.flatrate ?? []), ...(tr?.free ?? []), ...(tr?.ads ?? [])] as { provider_name: string; logo_path: string }[];
        const seen = new Set<string>();
        return list
          .filter((x) => x.logo_path && !seen.has(x.provider_name) && seen.add(x.provider_name))
          .map((x) => ({ name: x.provider_name, logo: `https://image.tmdb.org/t/p/w92${x.logo_path}` }));
      })
      .catch(() => []);
    cache.set(key, p);
  }
  return p;
}
