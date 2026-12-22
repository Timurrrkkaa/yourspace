import type { Motif } from '../types';
import { rnd, hash } from './hash';

/** Generated artwork used as placeholder imagery until a photo API (Unsplash/Pexels) is connected. */
// Brand palette only: cobalt, soft blue and cool neutrals.
const PAL: [number, number][] = [[221, 72], [214, 78], [224, 58], [220, 8], [221, 72], [216, 14], [214, 50], [220, 4]];
const cache = new Map<string, string>();

export function art(seed: string, motif: Motif = 'orbit', w = 400, H = 500): string {
  const key = `${seed}|${motif}|${w}|${H}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const r = rnd(seed);
  const p = PAL[Math.floor(r() * PAL.length)];
  const a = p[0];
  const b = a + r() * 6 - 3;
  const sat = p[1];
  const W = w;
  const light = `hsl(${a} 90% 80%)`;
  let g = `<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${a} ${sat}% 27%)"/><stop offset="1" stop-color="hsl(${b} ${sat}% 8%)"/></linearGradient><radialGradient id="b"><stop offset="0" stop-color="hsl(${a} 95% 68%)" stop-opacity=".7"/><stop offset="1" stop-color="hsl(${a} 95% 68%)" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#a)"/>`;
  g += `<circle cx="${W * (0.25 + r() * 0.5)}" cy="${H * (0.15 + r() * 0.3)}" r="${W * 0.6}" fill="url(#b)"/>`;

  if (motif === 'peaks') {
    for (let i = 0; i < 4; i++) {
      const y = H * (0.52 + i * 0.1);
      let d = `M0 ${H}L0 ${y}`;
      let x = 0;
      while (x < W) {
        x += W * (0.14 + r() * 0.18);
        d += `L${x} ${y - H * (0.07 + r() * 0.12)}`;
        x += W * (0.12 + r() * 0.1);
        d += `L${x} ${y}`;
      }
      g += `<path d="${d}L${W} ${H}Z" fill="hsl(${b} 55% ${22 - i * 5}%)" opacity="${0.55 + i * 0.15}"/>`;
    }
    g += `<circle cx="${W * 0.72}" cy="${H * 0.28}" r="${W * 0.08}" fill="${light}" opacity=".9"/>`;
  } else if (motif === 'waves') {
    for (let i = 0; i < 6; i++) {
      const y = H * (0.35 + i * 0.11);
      const m = 18 + r() * 26;
      g += `<path d="M0 ${y}Q${W * 0.25} ${y - m} ${W * 0.5} ${y}T${W} ${y}V${H}H0Z" fill="hsl(${b} 60% ${34 - i * 5}%)" opacity=".6"/>`;
    }
  } else if (motif === 'bars') {
    for (let i = 0; i < 6; i++) {
      const h = H * (0.2 + i * 0.07 + r() * 0.08);
      g += `<rect x="${W * (0.09 + i * 0.14)}" y="${H - h}" width="${W * 0.1}" height="${h}" rx="${W * 0.05}" fill="${light}" opacity="${0.14 + i * 0.1}"/>`;
    }
  } else if (motif === 'rings') {
    const cx = W * (0.35 + r() * 0.3);
    const cy = H * (0.4 + r() * 0.2);
    for (let i = 1; i < 7; i++) g += `<circle cx="${cx}" cy="${cy}" r="${i * W * 0.1}" fill="none" stroke="${light}" stroke-width="2" opacity="${0.7 - i * 0.09}"/>`;
  } else if (motif === 'stripes') {
    g += `<g transform="rotate(-28 ${W / 2} ${H / 2})">`;
    for (let i = -2; i < 9; i++) g += `<rect x="${-W * 0.3}" y="${H * 0.1 + i * H * 0.1}" width="${W * 1.6}" height="${H * (0.03 + r() * 0.04)}" fill="hsl(${b} 75% 65%)" opacity="${0.1 + r() * 0.3}"/>`;
    g += '</g>';
  } else if (motif === 'grid') {
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < Math.round(H / 62); j++) {
        const on = r() > 0.78;
        g += `<circle cx="${W * (0.12 + i * 0.15)}" cy="${H * 0.08 + j * 56}" r="${on ? 8 : 3.5}" fill="${light}" opacity="${on ? 0.95 : 0.3}"/>`;
      }
    }
  } else if (motif === 'lens') {
    const cx = W / 2;
    const cy = H * 0.5;
    for (let i = 1; i < 5; i++) g += `<circle cx="${cx}" cy="${cy}" r="${i * W * 0.1}" fill="${i === 1 ? light : 'none'}" stroke="${light}" stroke-width="${i === 1 ? 0 : 3}" opacity="${i === 1 ? 0.35 : 0.55 - i * 0.08}"/>`;
    for (let i = 0; i < 6; i++) {
      const t = (i * Math.PI) / 3;
      g += `<line x1="${cx}" y1="${cy}" x2="${cx + Math.cos(t) * W * 0.4}" y2="${cy + Math.sin(t) * W * 0.4}" stroke="${light}" opacity=".18"/>`;
    }
  } else {
    const cx = W * (0.4 + r() * 0.3);
    const cy = H * (0.3 + r() * 0.2);
    g += `<circle cx="${cx}" cy="${cy}" r="${W * 0.16}" fill="${light}" opacity=".92"/>`;
    for (let i = 1; i < 4; i++) g += `<ellipse cx="${cx}" cy="${cy}" rx="${W * (0.16 + i * 0.12)}" ry="${W * (0.05 + i * 0.045)}" fill="none" stroke="${light}" opacity="${0.5 - i * 0.1}" transform="rotate(-18 ${cx} ${cy})"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${g}</svg>`;
  const uri = 'data:image/svg+xml,' + encodeURIComponent(svg);
  cache.set(key, uri);
  return uri;
}

export const motifFor = (s: string): Motif => (['orbit', 'waves', 'peaks', 'rings'] as Motif[])[hash(s) % 4];
