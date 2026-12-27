// Draws the coins and power-ups. All coins are one draw call. Collected ones fly to the car.
import * as THREE from 'three';
import { light, keepMask, shared } from './kit.js';
import { canvasTexture, glowTexture } from './util.js';
import { POWERS } from '../data/powers.js';

const FLY = 0.32, FAR = 210, SHOWN = 5;
const coinFace = () => canvasTexture(128, 128, (g) => { g.fillStyle = '#f0a80c'; g.fillRect(0, 0, 128, 128); g.lineWidth = 9; g.strokeStyle = '#ffd964'; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke(); g.lineWidth = 4; g.strokeStyle = '#a86a00'; g.beginPath(); g.arc(64, 64, 44, 0, 7); g.stroke(); g.lineWidth = 13; g.strokeStyle = '#ffe28a'; g.beginPath(); g.moveTo(64, 32); g.lineTo(64, 96); g.moveTo(43, 52); g.lineTo(85, 52); g.moveTo(43, 76); g.lineTo(85, 76); g.stroke(); });
// The sign inside a power-up: its colour, a pale rim and the picture from powers.js
const badge = (p) => canvasTexture(256, 256, (g) => { const s = g.createRadialGradient(108, 92, 10, 128, 128, 120); s.addColorStop(0, '#ffffff'); s.addColorStop(0.16, p.color); s.addColorStop(1, p.color); g.beginPath(); g.arc(128, 128, 112, 0, 7); g.fillStyle = s; g.fill(); g.lineWidth = 13; g.strokeStyle = '#ffffff'; g.stroke(); g.translate(128 - 72, 128 - 72); g.scale(6, 6); g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 10; g.fill(new Path2D(p.icon)); });

export class PickupView {
  constructor(view) {
    this.view = view; this.P = view.race.pickups; const { world, q } = view, night = world.look.lampPow > 0 || world.look.head > 1; this.o = new THREE.Object3D(); this.group = new THREE.Group(); world.scene.add(this.group); this.fly = []; this.t = 0; this.trash = [];
    const keep = (x) => { this.trash.push(x); return x; }, face = keep(coinFace());
    this.max = 160; const rim = keep(light(new THREE.MeshStandardMaterial({ color: '#ffb81f', metalness: 0.55, roughness: 0.28, emissive: '#c07400', emissiveIntensity: night ? 0.75 : 0.4 }))), flat = keep(light(new THREE.MeshStandardMaterial({ map: face, metalness: 0.4, roughness: 0.32, emissiveMap: face, emissive: '#ffffff', emissiveIntensity: night ? 0.5 : 0.28 })));
    this.coins = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.58, 0.58, 0.13, 22).rotateX(Math.PI / 2)), [rim, flat, flat], this.max); this.coins.frustumCulled = false; this.coins.castShadow = q.shadow > 0; this.coins.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(this.coins);
    const glow = keep(glowTexture()), ball = keep(new THREE.IcosahedronGeometry(1.02, 3)), hoop = keep(new THREE.TorusGeometry(1.22, 0.055, 8, 40)); this.faces = {}; for (const k of Object.keys(POWERS)) this.faces[k] = keep(badge(POWERS[k]));
    this.orbs = Array.from({ length: SHOWN }, () => {
      const g = new THREE.Group(), col = { value: new THREE.Color() }, shell = new THREE.Mesh(ball, keep(keepMask(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { col, time: shared.uTime }, vertexShader: 'varying vec3 n, v, p; void main(){ p = position; n = normalize( mat3( modelMatrix ) * normal ); vec4 w = modelMatrix * vec4( position, 1. ); v = normalize( cameraPosition - w.xyz ); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform vec3 col; uniform float time; varying vec3 n, v, p; void main(){ float r = pow( 1. - abs( dot( normalize( n ), v ) ), 2.4 ), b = pow( .5 + .5 * sin( p.y * 7. - time * 4. ), 8. ); gl_FragColor = vec4( col * ( .7 + r * 1.6 ) + vec3( r * .35 ), .1 + r * .85 + b * .16 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` })))), icon = new THREE.Sprite(keep(keepMask(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false })))), halo = new THREE.Sprite(keep(keepMask(new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: night ? 0.5 : 0.32 })))), ring = new THREE.Mesh(hoop, keep(new THREE.MeshBasicMaterial()));
      icon.scale.setScalar(1.35); icon.renderOrder = 3; halo.scale.setScalar(5); shell.renderOrder = 4; g.add(halo, icon, shell, ring); g.visible = false; this.group.add(g); return { g, col, icon, halo, ring, shell }; });
    // The shield you are carrying: a faint bubble round the car
    this.bubble = new THREE.Mesh(ball, this.orbs[0].shell.material.clone()); keep(this.bubble.material); this.bubble.material.uniforms.time = shared.uTime; this.bubble.material.uniforms.col = { value: new THREE.Color(POWERS.shield.color) }; keepMask(this.bubble.material); this.bubble.scale.set(1.5, 1.05, 2.7); this.bubble.visible = false; this.bubble.renderOrder = 4; world.scene.add(this.bubble);
  }

  at(o, out) { const T = this.view.race.track, c = T.route(o.s, o.arm, out); return [c.x - c.tz * o.lat, c.y + o.high, c.z + c.tx * o.lat]; }
  take(o) { const [x, y, z] = this.at(o, {}); if (o.kind === 'coin') { this.fly.push({ x, y: y + 0.95, z, t: 0 }); this.view.fx.glint(x, y + 0.9, z, [6, 3.6, 0.5], 5); } else { const c = new THREE.Color(POWERS[o.kind].color); this.view.fx.glint(x, y + 1.3, z, [c.r * 7, c.g * 7, c.b * 7], 30); } }

  update(dt) {
    const { race, still } = this.view, p = race.player, T = race.track, O = this.o; this.t += dt; this.group.visible = !still; let n = 0; const tmp = this._c || (this._c = {}), near = [];
    for (const i of this.P.items) {
      if (i.gone) continue; const d = T.wrap(i.s - p.s + 12); if (d > FAR) continue; if (i.kind !== 'coin') { near.push([d, i]); continue; } if (n >= this.max) continue;
      const [x, y, z] = this.at(i, tmp), k = Math.min(1, (FAR - d) / 25); O.position.set(x, y + 0.95 + Math.sin(this.t * 3 + i.s * 0.35) * 0.09, z); O.rotation.set(0, this.t * 3.1 + i.s * 0.12, 0); O.scale.setScalar(k); O.updateMatrix(); this.coins.setMatrixAt(n++, O.matrix);
    }
    this.fly = this.fly.filter((f) => (f.t += dt) < FLY); for (const f of this.fly) { if (n >= this.max) break; const k = f.t / FLY, e = k * k; O.position.set(f.x + (p.x - f.x) * e, f.y + (p.y + 1.5 - f.y) * e + Math.sin(k * Math.PI) * 1.1, f.z + (p.z - f.z) * e); O.rotation.set(0, this.t * 20, 0); O.scale.setScalar(1 - k * 0.65); O.updateMatrix(); this.coins.setMatrixAt(n++, O.matrix); }
    this.coins.count = n; this.coins.instanceMatrix.needsUpdate = true;
    near.sort((a, b) => a[0] - b[0]); this.orbs.forEach((b, i) => { const it = near[i]; b.g.visible = !!it; if (!it) return; const [d, o] = it, P = POWERS[o.kind], [x, y, z] = this.at(o, tmp); if (b.kind !== o.kind) { b.kind = o.kind; b.col.value.set(P.color); b.icon.material.map = this.faces[o.kind]; b.icon.material.needsUpdate = true; b.halo.material.color.set(P.color); b.ring.material.color.set(P.color).multiplyScalar(1.8); }
      b.g.position.set(x, y + 1.35 + Math.sin(this.t * 2.1 + o.s) * 0.13, z); b.g.scale.setScalar(Math.min(1, (FAR - d) / 25)); b.ring.rotation.set(Math.PI / 2 + Math.sin(this.t * 1.3) * 0.35, this.t * 0.9, 0); });
    const s = this.P.on.shield || 0, B = this.bubble; B.visible = s > 0 && !still && !['bonnet', 'cockpit'].includes(this.view.mode) && !(s < 2 && Math.sin(this.t * 20) > 0.2); if (B.visible) { B.position.set(p.x, p.y + 0.72, p.z); B.rotation.y = p.h; }
  }
  dispose() { this.group.removeFromParent(); this.bubble.removeFromParent(); this.coins.dispose(); for (const x of this.trash) x.dispose(); }
}
