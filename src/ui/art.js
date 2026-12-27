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

// Racers who keep their helmet on get the helmet; everyone else has a photograph
export function portrait(p, size = 96) {
  return p.shell ? helmet(p, size) : `<img class="face" width="${size}" height="${size}" src="./assets/images/people/${p.face}.webp" alt="${p.name}" draggable="false">`;
}

const cache = {};
function outline(def) {
  const key = def.id + (def.flip ? '-m' : ''); if (cache[key]) return cache[key];
  const T = new Track(def), S = T.samples, xs = S.map((p) => -p.x), ys = S.map((p) => -p.z);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = 100 / Math.max(x1 - x0, y1 - y0);
  const map = (x, z) => [(-x - (x0 + x1) / 2) * k, (-z - (y0 + y1) / 2) * k];
  const d = S.filter((_, i) => i % 3 === 0).map((p, i) => (i ? 'L' : 'M') + map(p.x, p.z).map((v) => v.toFixed(1)).join(' ')).join('') + 'Z';
  const line = (P) => P.filter((_, i) => i % 3 === 0 || i === P.length - 1).map((p, i) => (i ? 'L' : 'M') + map(p.x, p.z).map((v) => v.toFixed(1)).join(' ')).join('');
  return (cache[key] = { d: d + T.forks.map((f) => line(f.pts)).join(''), map, start: map(S[0].x, S[0].z) });
}
export const trackMap = outline;

// A photograph of the place, from public/assets/images/backgrounds, with the shape of the lap over it.
// If the picture is missing, the track's own sky colours show instead.
export function trackCard(def) {
  const t = def.theme;
  return `<img class="trackart" src="./assets/images/backgrounds/${def.id}.webp" alt="" draggable="false" style="--a:${t.skyTop};--b:${t.skyLow}" /><svg class="outline" viewBox="-60 -60 120 120" aria-hidden="true"><path d="${outline(def).d}"/></svg>`;
}

// Arrows for the turn call: straight on, easy bend, bend, sharp bend. Drawn to the right and mirrored for the left
export const TURN = ['M12 21V5M6 10l6-7 6 7', 'M8 21v-6c0-4 3-5 8-9M9 4h8v8', 'M7 21v-8c0-3 2-4 5-4h7M14 3l6 6-6 6', 'M6 21V11h12M12 4l7 7-7 7'].map((d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round"/></svg>`);
export const ICON = {
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3 6.6 7.2.8-5.4 4.8 1.6 7.1L12 17.6 5.6 21.300l1.600-7.100L1.800 9.400 9 8.600z" fill="currentColor"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3.4"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.6"/><rect x="4" y="11" width="16" height="10" rx="2" fill="currentColor"/></svg>',
  tick: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 6 6L20 6" fill="none" stroke="currentColor" stroke-width="3.6"/></svg>',
  cross: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="3.6"/></svg>',
  camera: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M3 7.5h4L8.8 5h6.4L17 7.5h4V19H3z"/><circle cx="12" cy="13" r="3.4"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="4"/></svg>',
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 4v16L5 12z" fill="currentColor"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16l11-8z" fill="currentColor"/></svg>',
  phone: '<svg class="turn" viewBox="0 0 64 64" aria-hidden="true"><rect x="20" y="8" width="24" height="48" rx="5" fill="none" stroke="currentColor" stroke-width="4"/><path d="M29 49h6" stroke="currentColor" stroke-width="3"/></svg>',
  coin: '<svg class="coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#ffc21a"/><path d="M12 6v12M8.5 9.5h7M8.5 14.5h7" stroke="#1c1b3a" stroke-width="2.4"/></svg>',
};
