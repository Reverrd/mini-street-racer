// Shared lighting add-ons for the built-in PBR materials: street lamps, the player's headlights,
// haze that glows toward the sun, and baked shading. Every material in a race goes through light().
import * as THREE from 'three';

const C = THREE.ShaderChunk;
// Haze has to go on before tone mapping, or it would not match the sky
C.opaque_fragment += `
#ifdef USE_FOG
  float hazeAmount = smoothstep( fogNear, fogFar, vFogDepth ); hazeAmount = 1. - ( 1. - hazeAmount ) * exp( - vFogDepth * .55 / fogFar );
  vec3 haze = fogColor;
  #ifdef KIT
    haze += uSunHaze * pow( max( dot( normalize( vWorld - cameraPosition ), uSunDir ), 0. ), 6. );
    haze *= mix( 1., .8, smoothstep( 0., 60., vWorld.y - uSunHazeY ) );
    hazeAmount *= mix( 1., .5, smoothstep( 8., 80., vWorld.y - uSunHazeY ) ); // fog settles in the low ground
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, haze, hazeAmount );
#endif`;
C.fog_fragment = '';

// Soft random patches, read from one small picture: far cheaper than working them out for every pixel
const cells = new Uint8Array(256 * 256 * 4); for (let i = 0, x = 7; i < 65536; i++) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; cells.fill(x >>> 24, i * 4, i * 4 + 4); }
const noise = new THREE.DataTexture(cells, 256, 256); Object.assign(noise, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true });

export const shared = {
  uNoise: { value: noise },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunHaze: { value: new THREE.Color(0) }, uSunHazeY: { value: 0 },
  uHead: { value: new THREE.Vector3() }, uHeadDir: { value: new THREE.Vector3(0, 0, 1) }, uHeadCol: { value: new THREE.Color(0) },
  uLampCol: { value: new THREE.Color(0) }, uTime: { value: 0 }, uWet: { value: 0 },
};

const NOISE = `
float kh( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float kn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); return texture2D( uNoise, ( i + f * f * ( 3. - 2. * f ) + .5 ) / 256. ).r; }`;

const LAMP = (v) => `{ vec3 lv = ${v} - vWorld; float d2 = dot( lv, lv ), dl = sqrt( d2 ); vec3 lw = lv / dl; float down = max( lw.y, 0. );
  directLight.direction = normalize( ( viewMatrix * vec4( lw, 0. ) ).xyz ); directLight.color = uLampCol * smoothstep( .22, .75, down ) * 60. / ( d2 + 6. ); directLight.visible = true;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }`;
const HEAD = `{ vec3 lv = uHead - vWorld; float d2 = dot( lv, lv ), dl = sqrt( d2 ); vec3 lw = lv / dl; float along = dot( -lw, uHeadDir ); vec3 off = -lw - uHeadDir * along;
  float cone = smoothstep( .80, .985, along ) * smoothstep( .05, -.03, off.y ) + smoothstep( .3, .9, along ) * .05;
  if ( cone > .001 && d2 < 14000. ) { // aimed slightly from above, or a road lit this flat would stay black
  directLight.direction = normalize( ( viewMatrix * vec4( lw + vec3( 0., .16, 0. ), 0. ) ).xyz ); directLight.color = uHeadCol * cone * 520. / ( d2 + 60. ); directLight.visible = true;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); } }`;

// The picture's alpha marks wet road for reflections. See-through things must blend without touching it.
export function keepMask(m) {
  const add = m.blending === THREE.AdditiveBlending;
  return Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
}

/* opts.lamps: 0 none, 'road' three lamps stored on the mesh, 'car' two lamps given as uniforms (uCarLamp)
   opts.ao: vertex attribute `ao` darkens reflected and bounced light. opts.head: lit by the player's headlights.
   opts.uniforms, opts.vert, opts.vertMain, opts.frag, opts.color, opts.surface, opts.normal, opts.glow, opts.end: extra GLSL */
// While `mode.lite` is on, light() swaps realistic materials for simple ones that cost a fraction as much.
// Cars keep theirs (they are small on screen), and so does anything passing `full`.
export const mode = { lite: false };
function simple(m) {
  const keep = {}; for (const k of ['color', 'map', 'transparent', 'opacity', 'alphaTest', 'side', 'vertexColors', 'depthWrite', 'emissive', 'emissiveMap', 'emissiveIntensity', 'polygonOffset', 'polygonOffsetFactor']) if (m[k] != null) keep[k] = m[k];
  const out = new THREE.MeshLambertMaterial(keep); out.name = m.name; return out;
}

export function light(mat, opts = {}) {
  const o = { head: true, ...opts };
  if (mode.lite && !o.ao && !o.full && mat.isMeshStandardMaterial) mat = simple(mat);
  mat.defines = { ...mat.defines, KIT: '' };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, o.uniforms);
    const road = o.lamps === 'road', car = o.lamps === 'car', n = o.lampCount ?? 3;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vWorld; ${o.ao ? 'attribute float ao; varying float vAo;' : ''} ${road ? 'attribute vec3 lampA, lampB, lampC; flat varying vec3 vLA, vLB, vLC;' : ''} uniform float uTime; ${o.vert || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n ${o.ao ? 'vAo = ao;' : ''} ${road ? 'vLA = lampA; vLB = lampB; vLC = lampC;' : ''} ${o.vertMain || ''}`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
      { vec4 wp = vec4( transformed, 1. );
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
      #endif
      vWorld = ( modelMatrix * wp ).xyz; }`);
    const lamps = road ? ['vLA', 'vLB', 'vLC'].slice(0, n).map(LAMP).join('\n') : car ? LAMP('uCarLamp[0]') + (n > 1 ? LAMP('uCarLamp[1]') : '') : '';
    let f = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWorld; ${o.ao ? 'varying float vAo;' : ''} ${road ? 'flat varying vec3 vLA, vLB, vLC;' : ''} ${car ? 'uniform vec3 uCarLamp[2];' : ''}
      uniform vec3 uSunDir, uSunHaze, uHead, uHeadDir, uHeadCol, uLampCol; uniform float uSunHazeY, uTime, uWet; uniform sampler2D uNoise; ${NOISE} ${o.frag || ''}`);
    if (o.color) f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${o.color}`);
    if (o.surface) f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${o.surface}`);
    if (o.normal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.normal}`);
    if (o.glow) f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.glow}`);
    f = f.replace('#include <lights_fragment_maps>', `${lamps}\n${o.head ? HEAD : ''}\n#include <lights_fragment_maps>`);
    if (o.ao) f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      { float a = vAo * vAo; reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= mix( .15, 1., a ); reflectedLight.directDiffuse *= mix( .5, 1., vAo );
      #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect *= mix( .1, 1., a );
      #endif
      }`);
    if (o.end) f = f.replace('#include <tonemapping_fragment>', `${o.end}\n#include <tonemapping_fragment>`);
    s.fragmentShader = f;
  };
  const key = JSON.stringify([o.lamps, o.lampCount, o.ao, o.head, o.vert, o.vertMain, o.frag, o.color, o.surface, o.normal, o.glow, o.end]);
  mat.customProgramCacheKey = () => key;
  return mat;
}
