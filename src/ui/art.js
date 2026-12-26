// Small inline SVG drawings used across the screens.
import { Track } from '../game/track.js';

export function helmet(p, size = 96) {
  return `<svg class="helmet" width="${size}" height="${size}" viewBox="0 0 96 96" role="img" aria-label="${p.name}">
    <path d="M12 56C10 26 30 10 52 10c22 0 36 16 36 38 0 10-3 18-6 26-1 4-4 6-8 6H34c-6 0-9-2-12-6-5-5-9-10-10-18z" fill="${p.shell}"/>
    <path d="M40 11c-8 12-12 28-12 46 0 9 1 16 3 22h13c-3-8-4-16-4-25 0-17 4-32 13-44-5 0-9 0-13 1z" fill="${p.band}"/>
    <path d="M50 38h37c2 8 1 15-1 22H54c-5 0-8-3-8-8v-9c0-3 1-5 4-5z" fill="${p.visor}"/>
    <path d="M56 43h25l-4 6H56z" fill="#fff" opacity=".4"/>
  </svg>`;
}

const cache = {};
function outline(def) {
  if (cache[def.id]) return cache[def.id];
  const S = new Track(def).samples, xs = S.map((p) => -p.x), ys = S.map((p) => -p.z);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = 100 / Math.max(x1 - x0, y1 - y0);
  const map = (x, z) => [(-x - (x0 + x1) / 2) * k, (-z - (y0 + y1) / 2) * k];
  const d = S.filter((_, i) => i % 3 === 0).map((p, i) => (i ? 'L' : 'M') + map(p.x, p.z).map((v) => v.toFixed(1)).join(' ')).join('') + 'Z';
  return (cache[def.id] = { d, map, start: map(S[0].x, S[0].z) });
}
export const trackMap = outline;

export function trackCard(def) {
  const t = def.theme, o = outline(def), id = `sky-${def.id}`;
  return `<svg class="trackart" viewBox="-90 -66 180 132" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.skyTop}"/><stop offset=".6" stop-color="${t.skyMid}"/><stop offset="1" stop-color="${t.skyLow}"/></linearGradient></defs>
    <rect x="-500" y="-260" width="1000" height="520" fill="url(#${id})"/>
    <path d="${o.d}" fill="none" stroke="#1c1b3a" stroke-opacity=".55" stroke-width="10" stroke-linejoin="round"/>
    <path d="${o.d}" fill="none" stroke="#f7f3e8" stroke-width="4.5" stroke-linejoin="round"/>
    <circle cx="${o.start[0]}" cy="${o.start[1]}" r="5" fill="#ffc21a" stroke="#1c1b3a" stroke-width="2"/>
  </svg>`;
}

export const ICON = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3.4"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.6"/><rect x="4" y="11" width="16" height="10" rx="2" fill="currentColor"/></svg>',
  tick: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 6 6L20 6" fill="none" stroke="currentColor" stroke-width="3.6"/></svg>',
  cross: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="3.6"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="4"/></svg>',
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 4v16L5 12z" fill="currentColor"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16l11-8z" fill="currentColor"/></svg>',
  phone: '<svg class="turn" viewBox="0 0 64 64" aria-hidden="true"><rect x="20" y="8" width="24" height="48" rx="5" fill="none" stroke="currentColor" stroke-width="4"/><path d="M29 49h6" stroke="currentColor" stroke-width="3"/></svg>',
  coin: '<svg class="coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#ffc21a"/><path d="M12 6v12M8.5 9.5h7M8.5 14.5h7" stroke="#1c1b3a" stroke-width="2.4"/></svg>',
};
