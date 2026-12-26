// What each graphics level really switches on. `auto` picks a level for the device, then main.js
// trims resolution and distance if frames still run long. `pixels` caps the picture on very large screens.
// `lite` uses simple lighting instead of realistic materials. `carNear`: metres within which rivals get the full model.
// `cell`: size of a ground tile in metres. `people`: most spectators drawn at once.
export const LEVELS = {
  //        sharpness  shadows     post effects                                         scenery           light
  low:    { dpr: 1,    pixels: 0.8e6,  lite: true, cell: 18, carNear: 0,  people: 26, shadow: 0,    post: false, msaa: 0, ao: 0, bloom: 0, ssr: 0, blur: 0, crowd: .45, far: 230, near: 26,   aniso: 2,  probes: 0, lamps: 1, coat: false, normals: false, rain: 160, particles: .5 },
  medium: { dpr: 1.25, pixels: 1.3e6, cell: 12, carNear: 13, people: 60, shadow: 1024, post: true,  msaa: 0, ao: 0, glowAt: 2, bloom: 3, ssr: 0, blur: 0, crowd: .7,  far: 400, near: 50,  aniso: 4,  probes: 1, lamps: 2, coat: true,  normals: true,  rain: 320, particles: .8 },
  high:   { dpr: 1.5,  pixels: 1.9e6, cell: 9,  carNear: 30, people: 110, shadow: 2048, post: true,  msaa: 2, ao: 8, glowAt: 2, bloom: 4, ssr: 16, blur: 7, crowd: 1,  far: 650, near: 120, aniso: 8,  probes: 4, lamps: 3, coat: true,  normals: true,  rain: 520, particles: 1 },
  ultra:  { dpr: 2,    pixels: 5e6, cell: 9,  carNear: 70, people: 160, shadow: 4096, post: true,  msaa: 4, ao: 14, bloom: 6, ssr: 32, blur: 10, crowd: 1.25, far: 900, near: 190, aniso: 16, probes: 8, lamps: 3, coat: true, normals: true, rain: 800, particles: 1.3 },
};
export const ORDER = ['low', 'medium', 'high', 'ultra'];

// The graphics chip's name, read from a throwaway canvas before the real one is set up
export function probe(touch) {
  const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'low';
  const level = guess(gl, touch); gl.getExtension('WEBGL_lose_context')?.loseContext(); return level;
}

export function guess(gl, touch) {
  const info = gl.getExtension('WEBGL_debug_renderer_info'), name = String((info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || '');
  const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 4;
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'low';
  // Most phones start on Low, which holds a steady speed. Only chips known to be quick start higher.
  if (touch) return mem > 3 && cores > 4 && /apple|adreno.*(6[5-9]\d|7[3-9]\d|8\d\d)|mali-g(7[7-9]|[67]1\d|[89]\d\d)|immortalis|xclipse/i.test(name) ? 'medium' : 'low';
  if (/intel/i.test(name) && !/iris|arc/i.test(name)) return 'low';
  if (/rtx|apple m\d|radeon rx|radeon pro (w|v|5[5-9]00|vega)|geforce gtx 1[06]/i.test(name)) return 'high';
  return 'medium'; // older and laptop graphics cards
}

export const levelFor = (setting, auto) => LEVELS[setting] ? setting : auto;
