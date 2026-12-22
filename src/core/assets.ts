import * as THREE from 'three';

const cache = new Map<string, Promise<unknown>>();
function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  let p = cache.get(key) as Promise<T> | undefined;
  if (!p) {
    p = load().catch((e) => { cache.delete(key); throw new Error(`Could not load "${key.slice(key.indexOf(':') + 1)}": ${e instanceof Error ? e.message : 'file missing or unreadable'}`); });
    cache.set(key, p);
  }
  return p;
}
/** File loading. Results are cached by URL. Put files in public/ and use a relative URL. */
export const assets = {
  texture(url: string, pixelArt = false) {
    return once(`${pixelArt ? 'px' : 'tex'}:${url}`, async () => {
      const t = await new THREE.TextureLoader().loadAsync(url);
      t.colorSpace = THREE.SRGBColorSpace;
      if (pixelArt) { t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
      return t;
    });
  },
  image(url: string) {
    return once(`img:${url}`, async () => { const i = new Image(); i.src = url; await i.decode(); return i; });
  },
  json<T>(url: string) {
    return once<T>(`json:${url}`, async () => { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
  },
  text(url: string) {
    return once(`text:${url}`, async () => { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); });
  },
};
