// The light and air of each place. Angles come from where the sun or moon sits in each sky picture (skyAz).
// grade: colour added to the shadows and to the brights, then [how much richer, how much more contrast]. Used by post.js.
export const LOOK = {
  harbour: { grade: { dark: [-0.012, -0.002, 0.022], light: [0.03, 0.008, -0.03], rich: [0.2, 0.3] }, skyAz: 37, skyGain: 1.15, skySat: 1.25, skyTint: '#ffe9dc', sun: [-0.5, 0.2, 0.9], sunCol: '#ff9c5a', sunPow: 3.8, env: 1.55, fog: '#97747a', near: 40, far: 1000, haze: '#c9581c', hazePow: 0.9,
    lamp: '#ffd2a0', lampPow: 2.2, gap: 38, head: 1.1, wet: 0, exposure: 1.0, back: { a: '#5b4a5c', h: 55 }, line: '#e8e4da' },
  city: { grade: { dark: [-0.006, 0.002, 0.026], light: [0.02, 0.006, -0.012], rich: [0.26, 0.1] }, skyAz: 44, skyGain: 1.7, skySat: 0.5, skyTint: '#8fa2ff', sun: [0.4, 0.8, -0.4], sunCol: '#93a8ff', sunPow: 0.5, env: 2.1, fog: '#1a1d33', near: 10, far: 620, haze: '#000000', hazePow: 0, glow: ['#5a3a68', 0.5],
    lamp: '#ffd9b0', lampPow: 8, gap: 27, head: 2, wet: 0.9, exposure: 1.15, line: '#e2e4ea' },
  pass: { grade: { dark: [-0.012, 0.006, 0.02], light: [0.014, 0.01, -0.012], rich: [0.24, 0.06] }, skyAz: 36, skyGain: 1.5, skySat: 1.1, skyTint: '#c8dcff', sun: [0.35, 0.36, 0.8], sunCol: '#a9c4ff', sunPow: 1.25, env: 2.3, fog: '#263648', near: 4, far: 340, haze: '#6d8aab', hazePow: 0.5,
    lamp: '#ffd9a0', lampPow: 4, gap: 38, few: true, head: 2.4, wet: 0.12, exposure: 1.2, back: { a: '#18242e', h: 150 }, line: '#e6c65a' },
  desert: { grade: { dark: [-0.004, 0.002, 0.008], light: [0.03, 0.01, -0.026], rich: [0.24, 0.3] }, skyAz: 37, skyGain: 1.35, skySat: 1.25, skyTint: '#ffe6e0', sun: [0.62, 0.24, 0.72], sunCol: '#ffb08a', sunPow: 2.4, env: 1.9, fog: '#8d7280', near: 60, far: 1200, haze: '#b06a50', hazePow: 0.6,
    lamp: '#ffd9a0', lampPow: 3, gap: 38, few: true, head: 1.5, wet: 0, exposure: 1.05, back: { a: '#6b4f5e', h: 90 }, line: '#efe9dc' },
  coast: { grade: { dark: [-0.014, 0.004, 0.02], light: [0.022, 0.012, -0.018], rich: [0.3, 0.3] }, skyAz: 39, skyGain: 1.35, skySat: 1.1, skyTint: '#fff4e6', sun: [0.25, 0.27, 0.93], sunCol: '#ffd9a6', sunPow: 4.6, env: 1.25, fog: '#a4b7c4', near: 90, far: 1500, haze: '#d9a565', hazePow: 0.7,
    lamp: '#fff0c0', lampPow: 0, gap: 38, head: 0.25, wet: 0, exposure: 0.95, back: { a: '#6f8497', h: 80 }, line: '#f2f0ea' },
};

// Weather and hours that can be laid over any place (see phases.js). f: changes to that place's look
const dim = (hex, k) => `#${[1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('')}`;
export const AIR = {
  rain: (L) => ({ wet: 0.9, skyGain: L.skyGain * 0.72, skySat: L.skySat * 0.6, sunPow: L.sunPow * 0.35, hazePow: L.hazePow * 0.3, fog: dim(L.fog, 0.72), far: Math.min(L.far, 460), head: Math.max(L.head, 1.6) }),
  storm: (L) => ({ wet: 0.95, skyGain: L.skyGain * 0.42, skySat: L.skySat * 0.4, skyTint: '#a9b6d8', sunPow: L.sunPow * 0.18, sunCol: '#9fb2e0', env: L.env * 1.15, hazePow: 0, fog: dim(L.fog, 0.42), near: 8, far: Math.min(L.far, 330), head: 2.2, exposure: L.exposure * 1.08 }),
  mist: (L) => ({ near: 4, far: Math.min(L.far, 230), skySat: L.skySat * 0.7, sunPow: L.sunPow * 0.6, head: Math.max(L.head, 1.8) }),
  dust: (L) => ({ near: 6, far: 260, fog: '#a07458', skyTint: '#ffcf9f', skySat: L.skySat * 0.8, sunPow: L.sunPow * 0.6, haze: '#c98a55', hazePow: 0.8, head: Math.max(L.head, 1.7) }),
  dusk: (L) => ({ skyGain: L.skyGain * 0.62, skyTint: '#ffb6a0', sunPow: L.sunPow * 0.55, sunCol: '#ff8f66', env: L.env * 0.85, fog: dim(L.fog, 0.7), head: Math.max(L.head, 1.7) }),
  night: (L) => ({ skyGain: L.skyGain * 0.2, skySat: 0.5, skyTint: '#8fa2ff', sunPow: L.sunPow * 0.16, sunCol: '#a9c4ff', env: L.env * 1.2, hazePow: 0, fog: dim(L.fog, 0.2), far: Math.min(L.far, 600), lampPow: L.lampPow && Math.max(L.lampPow, 6), head: 2.3, exposure: L.exposure * 1.12 }),
  gold: (L) => ({ skyTint: '#ffdca8', sunCol: '#ffc07a', sunPow: L.sunPow * 1.15, hazePow: 1 }),
};
export const lookOf = (def) => { const L = LOOK[def.theme.kind], f = AIR[def.air]; return f ? { ...L, ...f(L) } : L; };
