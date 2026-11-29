import * as THREE from "three";

/** Soft round sprite texture made at runtime (no image file). */
function dotTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.85)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Pooled additive particles for sparkles, bursts and dust. One draw call.
 * Particles live in world space; the pool size caps cost on weak phones.
 */
export class Particles {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private gravity: Float32Array;
  private next = 0;

  constructor(private capacity: number, additive = true) {
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(capacity * 3);
    this.col = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.vel = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.gravity = new Float32Array(capacity);
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    geo.setAttribute("size", new THREE.BufferAttribute(this.size, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: dotTexture() }, scale: { value: 420 } },
      vertexShader: `attribute float size; attribute vec3 color; varying vec3 vColor; uniform float scale;
        void main(){ vColor = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vColor; void main(){ vec4 t = texture2D(map, gl_PointCoord); if (t.a < 0.02) discard; gl_FragColor = vec4(vColor * t.rgb, t.a); }`,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
  }

  emit(at: THREE.Vector3, color: THREE.Color, count: number, opts: { speed?: number; up?: number; size?: number; life?: number; gravity?: number; spread?: number } = {}) {
    const speed = opts.speed ?? 4;
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % this.capacity;
      const a = Math.random() * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      const r = Math.sqrt(1 - u * u);
      const spread = opts.spread ?? 0.15;
      this.pos[i * 3] = at.x + (Math.random() - 0.5) * spread;
      this.pos[i * 3 + 1] = at.y + (Math.random() - 0.5) * spread;
      this.pos[i * 3 + 2] = at.z + (Math.random() - 0.5) * spread;
      const s = speed * (0.4 + Math.random() * 0.6);
      this.vel[i * 3] = Math.cos(a) * r * s;
      this.vel[i * 3 + 1] = Math.abs(u) * s + (opts.up ?? 1.5);
      this.vel[i * 3 + 2] = Math.sin(a) * r * s;
      this.col[i * 3] = color.r;
      this.col[i * 3 + 1] = color.g;
      this.col[i * 3 + 2] = color.b;
      this.size[i] = (opts.size ?? 0.35) * (0.6 + Math.random() * 0.8);
      this.maxLife[i] = this.life[i] = (opts.life ?? 0.6) * (0.7 + Math.random() * 0.6);
      this.gravity[i] = opts.gravity ?? 9;
    }
  }

  update(dt: number) {
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i]! <= 0) {
        this.size[i] = 0;
        continue;
      }
      this.life[i]! -= dt;
      const k = Math.max(0, this.life[i]! / this.maxLife[i]!);
      this.vel[i * 3 + 1]! -= this.gravity[i]! * dt;
      this.pos[i * 3]! += this.vel[i * 3]! * dt;
      this.pos[i * 3 + 1]! += this.vel[i * 3 + 1]! * dt;
      this.pos[i * 3 + 2]! += this.vel[i * 3 + 2]! * dt;
      this.size[i]! *= 0.985;
      if (k <= 0) this.size[i] = 0;
      // fade by shrinking colour toward black (additive) without a per-particle alpha attribute
      this.col[i * 3]! *= 0.97 + 0.03 * k;
      this.col[i * 3 + 1]! *= 0.97 + 0.03 * k;
      this.col[i * 3 + 2]! *= 0.97 + 0.03 * k;
    }
    const g = this.points.geometry;
    g.attributes.position!.needsUpdate = true;
    g.attributes.size!.needsUpdate = true;
    g.attributes.color!.needsUpdate = true;
  }

  dispose() {
    this.points.geometry.dispose();
    (this.points.material as THREE.ShaderMaterial).dispose();
  }
}

/** Leaves and petals drifting through the air around the player (instanced, one draw call). */
export class Drifters {
  readonly mesh: THREE.InstancedMesh;
  private data: { x: number; y: number; z: number; phase: number; spin: number; fall: number }[] = [];
  private dummy = new THREE.Object3D();
  constructor(private count: number) {
    const geo = new THREE.PlaneGeometry(0.22, 0.14);
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    const colors = [0x9bd36b, 0xf2b84b, 0xe5675a, 0xf6e7b0, 0x6fc3a5];
    for (let i = 0; i < count; i++) {
      this.data.push({ x: (Math.random() - 0.5) * 30, y: Math.random() * 10, z: Math.random() * 60, phase: Math.random() * 6, spin: 1 + Math.random() * 2, fall: 0.4 + Math.random() * 0.6 });
      this.mesh.setColorAt(i, new THREE.Color(colors[i % colors.length]!));
    }
    this.mesh.frustumCulled = false;
  }
  update(dt: number, t: number, playerZ: number) {
    for (let i = 0; i < this.count; i++) {
      const d = this.data[i]!;
      d.y -= d.fall * dt;
      d.x += Math.sin(t * 0.8 + d.phase) * 0.6 * dt;
      if (d.y < -1 || d.z < playerZ - 10) {
        d.y = 6 + Math.random() * 6;
        d.z = playerZ + 10 + Math.random() * 60;
        d.x = (Math.random() - 0.5) * 30;
      }
      this.dummy.position.set(d.x, d.y, d.z);
      this.dummy.rotation.set(t * d.spin + d.phase, t * d.spin * 0.7, d.phase);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Thin streaks that rush past at high speed. */
export class SpeedLines {
  readonly mesh: THREE.InstancedMesh;
  private data: { x: number; y: number; z: number }[] = [];
  private dummy = new THREE.Object3D();
  private mat: THREE.MeshBasicMaterial;
  constructor(private count: number) {
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.03, 2.2), this.mat, count);
    for (let i = 0; i < count; i++) this.data.push({ x: (Math.random() - 0.5) * 12, y: 0.5 + Math.random() * 5, z: Math.random() * 30 });
    this.mesh.frustumCulled = false;
  }
  update(dt: number, playerZ: number, speed: number, boost: boolean) {
    const intensity = Math.min(1, Math.max(0, (speed - 15) / 10)) * 0.35 + (boost ? 0.3 : 0);
    this.mat.opacity = intensity;
    this.mesh.visible = intensity > 0.01;
    if (!this.mesh.visible) return;
    for (let i = 0; i < this.count; i++) {
      const d = this.data[i]!;
      d.z -= speed * 1.6 * dt;
      if (d.z < -6) {
        d.z = 26 + Math.random() * 10;
        d.x = (Math.random() - 0.5) * 12;
        if (Math.abs(d.x) < 1.2) d.x += Math.sign(d.x || 1) * 1.5;
        d.y = 0.5 + Math.random() * 5;
      }
      this.dummy.position.set(d.x, d.y, playerZ + d.z);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
