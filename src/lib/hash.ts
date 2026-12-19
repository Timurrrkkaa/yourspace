export const uid = () => Math.random().toString(36).slice(2, 9);

export function hash(s: string): number {
  let x = 2166136261;
  for (const c of String(s)) {
    x ^= c.charCodeAt(0);
    x = Math.imul(x, 16777619);
  }
  return x >>> 0;
}

export function rnd(seed: string): () => number {
  let a = hash(seed) || 1;
  return () => {
    a = Math.imul(a ^ (a >>> 15), 1 | a);
    a ^= a + Math.imul(a ^ (a >>> 7), 61 | a);
    return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
  };
}
