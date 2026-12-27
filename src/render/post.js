// The effects pass: soft contact shading, wet-road reflections, glow, motion blur, tone mapping.
// Written for this game because the common add-on library does not support this version of three.js.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0., 1. ); }';
const DEPTH = `uniform sampler2D tDepth; uniform vec4 cam; // near, far, tan(half fov) x and y
  float viewZ( vec2 uv ) { float d = texture2D( tDepth, uv ).x; return cam.x * cam.y / ( ( cam.y - cam.x ) * d - cam.y ); }
  vec3 viewPos( vec2 uv ) { float z = viewZ( uv ); return vec3( ( uv * 2. - 1. ) * cam.zw * -z, z ); }
  float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( .06711056, .00583715 ) ) ) ); }`;
const pass = (fragmentShader, uniforms, defines = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: `varying vec2 vUv;\n${fragmentShader}`, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false }));
const u = (value) => ({ value });

export class Post {
  constructor(q) { this.q = q; this.cam = u(new THREE.Vector4()); this.fade = 0; this.prev = new THREE.Matrix4(); this.build(); }

  build() {
    const q = this.q, H = { type: THREE.HalfFloatType, depthBuffer: false };
    const deep = q.ao || q.ssr || q.blur; // only these effects need to read distances
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.msaa, ...(deep && { depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }) });
    const depth = this.scene.depthTexture || null;
    if (q.ao) {
      this.aoRT = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }));
      this.ao = pass(`${DEPTH} void main(){
        vec3 p = viewPos( vUv ); if ( p.z < -90. ) { gl_FragColor = vec4( 1. ); return; }
        vec2 t = 1. / vec2( textureSize( tDepth, 0 ) );
        vec3 a = viewPos( vUv + vec2( t.x, 0. ) ) - p, b = p - viewPos( vUv - vec2( t.x, 0. ) ), c = viewPos( vUv + vec2( 0., t.y ) ) - p, d = p - viewPos( vUv - vec2( 0., t.y ) );
        vec3 n = normalize( cross( abs( a.z ) < abs( b.z ) ? a : b, abs( c.z ) < abs( d.z ) ? c : d ) );
        float r = .9, rot = ign( gl_FragCoord.xy ) * 6.2832, sum = 0.; vec2 k = min( vec2( .12 ), .5 * r / ( cam.zw * -p.z ) );
        for ( int i = 0; i < AO_N; i ++ ) { float f = ( float( i ) + .5 ) / float( AO_N ), w = rot + f * 14.; vec3 v = viewPos( vUv + vec2( cos( w ), sin( w ) ) * k * f ) - p; float vv = dot( v, v ); sum += max( 0., dot( v, n ) - .02 - p.z * -.0008 ) / ( vv + .06 ) * step( vv, r * r * 2. ); }
        gl_FragColor = vec4( mix( pow( max( 0., 1. - sum * .62 / float( AO_N ) * r * 2. ), 1.4 ), 1., smoothstep( 45., 90., -p.z ) ) ); }`, { tDepth: u(depth), cam: this.cam }, { AO_N: q.ao });
      this.aoBlur = pass(`${DEPTH} uniform sampler2D t; void main(){ vec2 s = 1. / vec2( textureSize( t, 0 ) ); float z = viewZ( vUv ), sum = 0., w = 0.;
        for ( int y = -2; y < 2; y ++ ) for ( int x = -2; x < 2; x ++ ) { vec2 q = vUv + ( vec2( x, y ) + .5 ) * s; float k = 1. / ( .02 + abs( viewZ( q ) - z ) ); sum += texture2D( t, q ).x * k; w += k; }
        gl_FragColor = vec4( sum / w ); }`, { t: u(this.aoRT[0].texture), tDepth: u(depth), cam: this.cam });
    }
    if (q.ssr) {
      this.ssrRT = new THREE.WebGLRenderTarget(4, 4, H);
      this.ssr = pass(`${DEPTH} uniform sampler2D t; uniform vec3 up; uniform float time;
        void main(){ float mask = 1. - texture2D( t, vUv ).a; vec3 p = viewPos( vUv ); gl_FragColor = vec4( 0. ); if ( mask < .04 || p.z < -160. ) return;
        float j = ign( gl_FragCoord.xy ); vec3 v = normalize( p ), n = normalize( up + vec3( ign( gl_FragCoord.yx + 9. ) - .5, 0., j - .5 ) * .05 ), r = reflect( v, n ); vec3 col = vec3( 0. ); float hit = 0., step0 = .35, l = step0 * ( .4 + j );
        for ( int i = 0; i < SSR_N; i ++ ) { vec3 s = p + r * l; if ( s.z > -.2 ) break; vec2 uv = s.xy / ( cam.zw * -s.z ) * .5 + .5; if ( uv.x < 0. || uv.x > 1. || uv.y > 1. || uv.y < 0. ) break;
          float z = viewZ( uv ), d = z - s.z; if ( d > 0. && d < .5 + l * .22 && texture2D( t, uv ).a > .5 ) { vec2 e = smoothstep( vec2( 0. ), vec2( .12 ), uv ) * smoothstep( vec2( 0. ), vec2( .12 ), 1. - uv ); hit = e.x * e.y; col = min( texture2D( t, uv ).rgb, vec3( 6. ) ); break; }
          l += step0 * ( 1. + j * .2 ); step0 *= SSR_N > 20 ? 1.17 : 1.36; }
        float fr = .06 + .94 * pow( 1. - max( dot( -v, n ), 0. ), 4. ); gl_FragColor = vec4( col, 1. ) * hit * mask * min( 1., fr * 1.5 + .08 ); }`, { t: u(this.scene.texture), tDepth: u(depth), cam: this.cam, up: u(new THREE.Vector3()), time: u(0) }, { SSR_N: q.ssr });
    }
    if (q.ao || q.ssr) {
      this.mixRT = new THREE.WebGLRenderTarget(4, 4, H);
      this.mix = pass(`uniform sampler2D t, tAo, tSsr; uniform float wet; void main(){ vec4 c = texture2D( t, vUv );
        #ifdef AO
          c.rgb *= texture2D( tAo, vUv ).x;
        #endif
        #ifdef SSR
          if ( wet > 0. ) { vec2 s = 1. / vec2( textureSize( tSsr, 0 ) ); vec4 r = vec4( 0. ); float w = 0.; for ( int i = -4; i <= 4; i ++ ) for ( int k = 0; k < 2; k ++ ) { float g = exp( -float( i * i ) * .12 ); r += texture2D( tSsr, vUv + vec2( float( k ) - .5, float( i ) * 1.5 ) * s ) * g; w += g; } r /= w; c.rgb = c.rgb * ( 1. - r.a ) + r.rgb; }
        #endif
        gl_FragColor = vec4( min( c.rgb, vec3( 60. ) ), 1. ); }`, { t: u(this.scene.texture), tAo: u(this.aoRT?.[1].texture), tSsr: u(this.ssrRT?.texture), wet: u(0) }, { ...(q.ao && { AO: 1 }), ...(q.ssr && { SSR: 1 }) });
    }
    this.source = this.mixRT || this.scene;
    this.mips = Array.from({ length: q.bloom }, () => new THREE.WebGLRenderTarget(4, 4, H));
    this.down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s( vec2 o ) { vec3 c = texture2D( t, vUv + o * px ).rgb; if ( first > .5 ) { c = min( c, vec3( 24. ) ); float l = max( c.r, max( c.g, c.b ) ); c *= smoothstep( .75, 2.2, l ) / ( 1. + l * .08 ); } return c; }
      void main(){ gl_FragColor = vec4( s( vec2( 0. ) ) * .5 + ( s( vec2( -1, -1 ) ) + s( vec2( 1, -1 ) ) + s( vec2( -1, 1 ) ) + s( vec2( 1, 1 ) ) ) * .125, 1. ); }`, { t: u(null), px: u(new THREE.Vector2()), first: u(0) });
    this.up = pass(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = texture2D( t, vUv ).rgb * 4.; c += ( texture2D( t, vUv + vec2( px.x, 0. ) ).rgb + texture2D( t, vUv - vec2( px.x, 0. ) ).rgb + texture2D( t, vUv + vec2( 0., px.y ) ).rgb + texture2D( t, vUv - vec2( 0., px.y ) ).rgb ) * 2.;
      c += texture2D( t, vUv + px ).rgb + texture2D( t, vUv - px ).rgb + texture2D( t, vUv + vec2( px.x, -px.y ) ).rgb + texture2D( t, vUv + vec2( -px.x, px.y ) ).rgb; gl_FragColor = vec4( c / 16. * .85, 1. ); }`, { t: u(null), px: u(new THREE.Vector2()) });
    this.up.material.blending = THREE.AdditiveBlending; this.up.material.transparent = true;
    const f = pass(`${DEPTH} uniform sampler2D t, tBloom; uniform mat4 back; uniform float glow, blur, keep, boost, flash; uniform vec3 dark, light; uniform vec2 rich; // colours for the shadows and the brights; how rich, how contrasty
      vec3 sq( vec2 uv ) { vec3 c = texture2D( t, uv ).rgb; return c / ( 1. + max( c.r, max( c.g, c.b ) ) ); } // brights squeezed, so edges against lamps smooth out too
      void main(){ vec3 c;
      #ifdef BLUR
        float d = texture2D( tDepth, vUv ).x; vec4 q = back * vec4( vUv * 2. - 1., d * 2. - 1., 1. ); vec2 vel = ( vUv - ( q.xy / q.w * .5 + .5 ) ) * blur; float z = -viewZ( vUv );
        vel *= smoothstep( keep, keep + 5., z ); float l = length( vel ); if ( l > .022 ) vel *= .022 / l;
        float j = ign( gl_FragCoord.xy ) - .5; c = vec3( 0. ); for ( int i = 0; i < BLUR; i ++ ) c += texture2D( t, vUv - vel * ( ( float( i ) + .5 + j ) / float( BLUR ) - .5 ) ).rgb; c /= float( BLUR );
      #elif defined( FXAA )
        // Smooths edges in the finished picture: a fraction of the cost of drawing every edge several times
        vec2 px = 1. / vec2( textureSize( t, 0 ) ); vec3 L = vec3( .299, .587, .114 ), m = sq( vUv );
        float a = dot( sq( vUv + vec2( -1., -1. ) * px ), L ), b = dot( sq( vUv + vec2( 1., -1. ) * px ), L ), d = dot( sq( vUv + vec2( -1., 1. ) * px ), L ), e2 = dot( sq( vUv + px ), L ), k = dot( m, L );
        float lo = min( k, min( min( a, b ), min( d, e2 ) ) ), hi = max( k, max( max( a, b ), max( d, e2 ) ) );
        if ( hi - lo > max( .02, hi * .09 ) ) {
          vec2 dir = vec2( ( d + e2 ) - ( a + b ), ( a + d ) - ( b + e2 ) ); dir = clamp( dir / ( min( abs( dir.x ), abs( dir.y ) ) + max( ( a + b + d + e2 ) * .03125, .0078 ) ), -6., 6. ) * px;
          vec3 n1 = .5 * ( sq( vUv - dir / 6. ) + sq( vUv + dir / 6. ) ), n2 = n1 * .5 + .25 * ( sq( vUv - dir * .5 ) + sq( vUv + dir * .5 ) ); float l2 = dot( n2, L ); m = l2 < lo || l2 > hi ? n1 : n2; }
        c = m / max( .02, 1. - max( m.r, max( m.g, m.b ) ) );
      #else
        c = texture2D( t, vUv ).rgb;
      #endif
        if ( boost > .01 ) { // boost: the edges of the picture stream towards you, the middle stays sharp
          vec2 o = vUv - vec2( .5, .54 ); float m = smoothstep( .16, .62, length( o * vec2( 1., .8 ) ) ) * boost; if ( m > .01 ) { float jj = ign( gl_FragCoord.xy + 7. ); vec3 a = vec3( 0. ); for ( int i = 0; i < 5; i ++ ) a += texture2D( t, vUv - o * m * .075 * ( ( float( i ) + jj ) / 5. ) ).rgb; c = mix( c, a * .2, min( 1., m * 3. ) ); } }
        c += texture2D( tBloom, vUv ).rgb * ( glow + flash * .5 );
        vec2 e = vUv - .5; c *= 1. - dot( e, e ) * .42;
        gl_FragColor = vec4( c, 1. );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // Grading, as a film is graded: cool or warm shadows against the light, deeper blacks, and colour lifted most where it is weak, so nothing turns garish
        vec3 g = gl_FragColor.rgb; float y = dot( g, vec3( .2126, .7152, .0722 ) ), top = max( g.r, max( g.g, g.b ) ), sat = ( top - min( g.r, min( g.g, g.b ) ) ) / max( top, .001 );
        g += dark * ( 1. - smoothstep( 0., .55, y ) ) * smoothstep( 0., .06, y ) + light * smoothstep( .35, 1., y ); g = mix( vec3( y ), g, 1. + rich.x * ( 1. - sat * .75 ) );
        g = mix( g, smoothstep( 0., 1., g ), rich.y ); gl_FragColor.rgb = clamp( g, 0., 1. );
        gl_FragColor.rgb += ( ign( gl_FragCoord.xy ) - .5 ) / 255.; }`, { t: u(this.source.texture), tBloom: u(this.mips[0]?.texture), tDepth: u(depth), cam: this.cam, back: u(new THREE.Matrix4()), glow: u(.16), blur: u(0), keep: u(9), boost: u(0), flash: u(0), dark: u(new THREE.Vector3()), light: u(new THREE.Vector3()), rich: u(new THREE.Vector2()) }, q.blur ? { BLUR: q.blur } : q.msaa ? {} : { FXAA: 1 });
    f.material.toneMapped = true; this.final = f;
  }

  size(w, h) {
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h;
    const half = [Math.max(2, w >> 1), Math.max(2, h >> 1)];
    this.scene.setSize(w, h); this.mixRT?.setSize(w, h); this.ssrRT?.setSize(...half); this.aoRT?.forEach((r) => r.setSize(...half));
    const s = this.q.glowAt || 1; this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + s)), Math.max(2, h >> (i + s))));
  }

  draw(r, quad, target) { r.setRenderTarget(target); quad.render(r); }

  // fx: { grade (from looks.js), boost 0..1 (streaming edges), flash 0..1 (lights flare for a moment), wet, blur (shutter 0..1), keep (metres in front of the camera that stay sharp) }
  render(r, scene, camera, fx = {}) {
    const v = (this._v ||= new THREE.Vector2()); r.getDrawingBufferSize(v); this.size(v.x, v.y);
    const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom; this.cam.value.set(camera.near, camera.far, ty * camera.aspect, ty);
    r.setRenderTarget(this.scene); r.clear(); r.render(scene, camera);
    const auto = r.autoClear; r.autoClear = false;
    if (this.ao) { this.draw(r, this.ao, this.aoRT[0]); this.draw(r, this.aoBlur, this.aoRT[1]); }
    if (this.ssr && fx.wet) { this.ssr.material.uniforms.up.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); this.draw(r, this.ssr, this.ssrRT); }
    if (this.mix) { this.mix.material.uniforms.wet.value = fx.wet || 0; this.draw(r, this.mix, this.mixRT); }
    const D = this.down.material.uniforms, U = this.up.material.uniforms; let src = this.source;
    this.mips.forEach((m, i) => { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.first.value = i ? 0 : 1; this.draw(r, this.down, m); src = m; });
    for (let i = this.mips.length - 1; i > 0; i--) { U.t.value = this.mips[i].texture; U.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.draw(r, this.up, this.mips[i - 1]); }
    const F = this.final.material.uniforms, now = (this._now ||= new THREE.Matrix4()).multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.q.blur) { F.back.value.copy(now).invert().premultiply(this.prev); F.blur.value = this.seen ? fx.blur || 0 : 0; F.keep.value = fx.keep ?? 9; }
    const gr = fx.grade; if (gr) { F.dark.value.fromArray(gr.dark); F.light.value.fromArray(gr.light); F.rich.value.fromArray(gr.rich); } else { F.dark.value.set(0, 0, 0); F.light.value.set(0, 0, 0); F.rich.value.set(0, 0); } F.boost.value = fx.boost || 0; F.flash.value = fx.flash || 0;
    this.prev.copy(now); this.seen = true;
    this.draw(r, this.final, null);
    r.autoClear = auto;
  }

  cut() { this.seen = false; } // the camera jumped: do not smear across the jump

  dispose() {
    for (const t of [this.scene, this.mixRT, this.ssrRT, ...(this.aoRT || []), ...this.mips]) t?.dispose();
    this.scene.depthTexture?.dispose();
    for (const p of [this.ao, this.aoBlur, this.ssr, this.mix, this.down, this.up, this.final]) { p?.material.dispose(); p?.dispose(); }
  }
}
