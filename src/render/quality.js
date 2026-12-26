// What each graphics level really switches on. `auto` picks a level for the device, then main.js
// trims resolution if frames still run long. `pixels` caps the picture on very large screens.
export const LEVELS = {
  //        sharpness  shadows     post effects                                         scenery           light
  low:    { dpr: 1,    pixels: 1.0e6,  shadow: 0,    post: false, msaa: 0, ao: 0, bloom: 0, ssr: 0, blur: 0, crowd: .45, far: 260, near: 45,   aniso: 2,  probes: 0, lamps: 1, coat: false, normals: false, rain: 160, particles: .5 },
  medium: { dpr: 1.25, pixels: 1.4e6, shadow: 1024, post: true,  msaa: 2, ao: 0, bloom: 4, ssr: 0, blur: 0, crowd: .7,  far: 420, near: 80,  aniso: 4,  probes: 1, lamps: 2, coat: true,  normals: true,  rain: 320, particles: .8 },
  high:   { dpr: 1.5,  pixels: 1.9e6, shadow: 2048, post: true,  msaa: 2, ao: 8, bloom: 5, ssr: 16, blur: 7, crowd: 1,  far: 650, near: 120, aniso: 8,  probes: 4, lamps: 3, coat: true,  normals: true,  rain: 520, particles: 1 },
  ultra:  { dpr: 2,    pixels: 5e6, shadow: 4096, post: true,  msaa: 4, ao: 14, bloom: 6, ssr: 32, blur: 10, crowd: 1.25, far: 900, near: 190, aniso: 16, probes: 8, lamps: 3, coat: true, normals: true, rain: 800, particles: 1.3 },
};
export const ORDER = ['low', 'medium', 'high', 'ultra'];

export function guess(gl, touch) {
  const info = gl.getExtension('WEBGL_debug_renderer_info'), name = String((info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || '');
  const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 4;
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'low';
  if (touch) return mem <= 3 || cores <= 4 ? 'low' : 'medium';
  if (/rtx|apple m\d|radeon rx|radeon pro (5[3-9]|w|v)|geforce gtx 1[06]/i.test(name)) return 'high';
  return /geforce|radeon|quadro|arc|apple/i.test(name) ? 'high' : 'medium';
}

export const levelFor = (setting, auto) => LEVELS[setting] ? setting : auto;
