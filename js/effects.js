'use strict';
/* ===== Effects: sprites (flame / smoke), foam (CarrierWallpaper's effects.js) ===== */

/* Camera-facing particles: the whole pool is one instanced sprite (Sprite.count instances). Same look as
   SpriteMaterial (quad of `scale` world units rotated in screen space, color × texture, alpha = opacity, scene fog).
   Normal-blended pools are sorted back to front on the CPU each update (needs the camera).                        */
const _sfxFwd = new V3(), farFirst = (a, b) => b.depth - a.depth;
class SpriteFX {
  constructor(scene, tex, blending, n, fog) {
    this.n = n; this.sorted = blending !== THREE.AdditiveBlending;   // additive blending is order independent
    this.items = []; this.live = [];
    for (let i = 0; i < n; i++) this.items.push({ on: false, p: new V3(), v: new V3(), col: new THREE.Color(), rot: 0, life: 0, max: 1, s0: 1, s1: 1, a0: 1, drag: 0, rise: 0, sc: 1, a: 0, depth: 0 });
    const attr = size => new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
    this.aPos = attr(3); this.aCol = attr(4); this.aSR = attr(2); this.attrs = [this.aPos, this.aCol, this.aSR];
    const { instancedBufferAttribute, texture } = THREE.TSL, sr = instancedBufferAttribute(this.aSR);
    const mat = new THREE.SpriteNodeMaterial({ blending, transparent: true, depthWrite: false, fog: !!fog });
    mat.positionNode = instancedBufferAttribute(this.aPos);
    mat.colorNode = texture(tex).mul(instancedBufferAttribute(this.aCol));
    mat.scaleNode = sr.x; mat.rotationNode = sr.y;
    this.mesh = new THREE.Sprite(mat); this.mesh.count = 1; this.mesh.frustumCulled = false; this.mesh.visible = false;
    this.mesh.renderOrder = blending === THREE.AdditiveBlending ? 7 : 3; scene.add(this.mesh);
    this.next = 0;
  }
  spawn(p, o) {
    const it = this.items[this.next]; this.next = (this.next + 1) % this.n;
    it.on = true; it.p.copy(p);
    it.life = it.max = o.life || 1; it.s0 = o.s0 || 1; it.s1 = o.s1 || it.s0; it.a0 = o.a0 != null ? o.a0 : 1;
    if (o.v) it.v.copy(o.v); else it.v.set(0, 0, 0);
    it.drag = o.drag || 0; it.rise = o.rise || 0;
    it.col.set(o.color != null ? o.color : 0xffffff); it.rot = Math.random() * 6.28;
    it.tintWithSmoke = !!o.smoke;
    return it;
  }
  update(dt, smokeTint, cam) {
    const live = this.live; live.length = 0;
    for (const it of this.items) {
      if (!it.on) continue;
      it.life -= dt;
      if (it.life <= 0) { it.on = false; continue; }
      const t = 1 - it.life / it.max;
      it.v.multiplyScalar(Math.max(0, 1 - it.drag * dt)); it.v.y += it.rise * dt;
      it.p.addScaledVector(it.v, dt);
      it.sc = lerp(it.s0, it.s1, Math.sqrt(t));
      it.a = it.a0 * (1 - t) * (t < 0.08 ? t / 0.08 : 1);
      if (it.tintWithSmoke && smokeTint) it.col.copy(smokeTint);
      live.push(it);
    }
    if (this.sorted && cam && live.length > 1) {
      cam.getWorldDirection(_sfxFwd);
      for (const it of live) it.depth = it.p.dot(_sfxFwd);
      live.sort(farFirst);
    }
    const P = this.aPos.array, C = this.aCol.array, S = this.aSR.array;
    for (let i = 0; i < live.length; i++) {
      const it = live[i];
      P[i * 3] = it.p.x; P[i * 3 + 1] = it.p.y; P[i * 3 + 2] = it.p.z;
      C[i * 4] = it.col.r; C[i * 4 + 1] = it.col.g; C[i * 4 + 2] = it.col.b; C[i * 4 + 3] = it.a;
      S[i * 2] = it.sc; S[i * 2 + 1] = it.rot;
    }
    if (live.length) for (const a of this.attrs) { a.needsUpdate = true; a.clearUpdateRanges(); a.addUpdateRange(0, live.length * a.itemSize); }   // upload only the live part
    this.mesh.count = Math.max(1, live.length); this.mesh.visible = live.length > 0;
  }
}

/* Foam flecks riding the waves: whitecaps and the wash round the platform's legs (a ring buffer of point sprites) */
class Foam {
  constructor(scene, n) {
    this.n = n; this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    this.v = new Float32Array(n * 2); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1);
    this.aPos = new THREE.InstancedBufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    this.pts = pointSprites(this.aPos, this.aCol, { size: 10, map: TEX.soft }); this.mat = this.pts.material;
    this.pts.renderOrder = 2; scene.add(this.pts);
    this.next = 0; this.bright = 0.5;
  }
  emit(x, z, vx, vz, life) {
    const i = this.next; this.next = (this.next + 1) % this.n;
    this.pos[i * 3] = x; this.pos[i * 3 + 2] = z; this.v[i * 2] = vx; this.v[i * 2 + 1] = vz; this.life[i] = this.max[i] = life;
  }
  update(dt, flow) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.col[i * 3] = this.col[i * 3 + 1] = this.col[i * 3 + 2] = 0; continue; }
      this.life[i] -= dt;
      const damp = Math.max(0, 1 - dt * 0.35); this.v[i * 2] *= damp; this.v[i * 2 + 1] *= damp;
      const x = this.pos[i * 3] += (this.v[i * 2] - flow) * dt;
      const z = this.pos[i * 3 + 2] += this.v[i * 2 + 1] * dt;
      this.pos[i * 3 + 1] = waveH(x, z) + 0.3;
      const t = this.life[i] / this.max[i];
      const a = this.bright * Math.min(1, t * 1.4) * Math.min(1, (1 - t) * 8 + 0.3);
      this.col[i * 3] = a; this.col[i * 3 + 1] = a; this.col[i * 3 + 2] = a;
    }
    this.aPos.needsUpdate = true; this.aCol.needsUpdate = true;
  }
}
const flicker = s => 0.78 + 0.22 * Math.sin(T * 17 + s) * Math.sin(T * 6.1 + s * 1.7);   // fire light, s = a seed
