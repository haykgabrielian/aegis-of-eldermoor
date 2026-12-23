export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seeded 2D value noise with fbm. Output in 0..1. */
export class Noise {
  private p = new Uint8Array(512);
  private v = new Float32Array(256);
  constructor(seed: number) {
    const r = rng(seed);
    const a = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    for (let i = 0; i < 512; i++) this.p[i] = a[i & 255];
    for (let i = 0; i < 256; i++) this.v[i] = r();
  }
  n2(x: number, y: number): number {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
    const p = this.p, v = this.v;
    const a = p[xi & 255], b = p[(xi + 1) & 255];
    const y0 = yi & 255, y1 = (yi + 1) & 255;
    const v00 = v[p[a + y0]], v10 = v[p[b + y0]], v01 = v[p[a + y1]], v11 = v[p[b + y1]];
    return lerp(lerp(v00, v10, u), lerp(v01, v11, u), w);
  }
  fbm(x: number, y: number, oct = 3): number {
    let s = 0, a = 0.5, n = 0;
    for (let i = 0; i < oct; i++) {
      s += this.n2(x, y) * a;
      n += a;
      a *= 0.5;
      x = x * 2.03 + 17.1;
      y = y * 2.03 + 9.7;
    }
    return s / n;
  }
}

/** Bump when the shape of saved data changes, and add a step to MIGRATE that lifts the version before it. */
export const SAVE_VERSION = 1;
/** MIGRATE[n] turns data saved as version n into version n + 1. Version 0 is the bare object used before versions. */
const MIGRATE: ((d: unknown) => unknown)[] = [(d) => d];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (!isObj(raw)) return fallback;
    const wrapped = typeof raw.v === 'number' && isObj(raw.data);
    let data: unknown = wrapped ? raw.data : raw;
    for (let v = wrapped ? (raw.v as number) : 0; v < SAVE_VERSION; v++) data = MIGRATE[v](data);
    return isObj(data) ? { ...fallback, ...data } : fallback;
  } catch {
    return fallback;
  }
}
export function saveJSON(key: string, data: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify({ v: SAVE_VERSION, data }));
  } catch {
    /* storage unavailable */
  }
}
