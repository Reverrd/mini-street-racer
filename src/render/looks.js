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
