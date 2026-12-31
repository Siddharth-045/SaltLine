import * as THREE from 'three';
import { forward, right } from '../engine/math';

interface Particle {
  life: number; max: number; position: THREE.Vector3; velocity: THREE.Vector3;
  scale: THREE.Vector3; yaw: number;
}
interface Burst extends Particle { spin: THREE.Vector3; }
export class ImpactFx {
  private readonly skids: Particle[] = [];
  private readonly dust: Particle[] = [];
  private skidMesh: THREE.InstancedMesh;
  private dustMesh: THREE.InstancedMesh;
  private skidIndex = 0;
  private dustIndex = 0;
  private sparks: Burst[];
  private shards: Burst[];
  private flashes: Burst[];
  private sparkMesh: THREE.InstancedMesh;
  private shardMesh: THREE.InstancedMesh;
  private flashMesh: THREE.InstancedMesh;
  private sparkIndex = 0;
  private shardIndex = 0;
  private flashIndex = 0;
  private color = new THREE.Color();
  private up = new THREE.Vector3(0, 1, 0);
  private direction = new THREE.Vector3();
  private euler = new THREE.Euler();
  private matrix = new THREE.Matrix4();
  private rotation = new THREE.Quaternion();
  private axis = new THREE.Vector3(0, 1, 0);
  private size = new THREE.Vector3();
  shake = 0;
  constructor(scene: THREE.Scene) {
    const pool = (n: number) => Array.from({ length: n }, () => ({
      life: 0, max: 1, position: new THREE.Vector3(), velocity: new THREE.Vector3(),
      scale: new THREE.Vector3(), yaw: 0
    }));
    this.skids = pool(160); this.dust = pool(100);
    const burstPool = (n: number): Burst[] => pool(n).map(p => ({ ...p, spin: new THREE.Vector3() }));
    this.sparks = burstPool(180); this.shards = burstPool(90); this.flashes = burstPool(12);
    this.sparkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false }), 180);
    this.shardMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1),
      new THREE.MeshStandardMaterial({ color: 0x4b5158, roughness: .65, metalness: .4 }), 90);
    this.flashMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 12), new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      vertexShader: `
        varying vec3 vNormal; varying vec3 vView; varying float vFade;
        void main() {
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
          vView = -mv.xyz;
          vFade = 1.0;
          #ifdef USE_INSTANCING_COLOR
            vFade = instanceColor.r;
          #endif
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vNormal; varying vec3 vView; varying float vFade;
        void main() {
          float glow = pow(max(dot(normalize(vNormal), normalize(vView)), 0.0), 3.5);
          gl_FragColor = vec4(1.0, 0.48, 0.12, glow * vFade * 0.65);
          #include <colorspace_fragment>
        }`
    }), 12);
    this.skidMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: 0x20262a, transparent: true, opacity: .48, depthWrite: false }), 160);
    this.dustMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color: 0xb49f8b, transparent: true, opacity: .45, depthWrite: false }), 100);
    for (const mesh of [this.skidMesh, this.dustMesh, this.sparkMesh, this.shardMesh, this.flashMesh]) {
      mesh.count = 0; mesh.frustumCulled = false; scene.add(mesh);
    }
  }
  skid(position: THREE.Vector3, yaw: number, speed: number) {
    if (Math.abs(speed) < 7) return;
    const f = forward(yaw), r = right(yaw);
    for (const side of [-1, 1]) {
      const p = this.skids[this.skidIndex++ % this.skids.length];
      p.position.copy(position).addScaledVector(f, -1.3).addScaledVector(r, side * .84); p.position.y = .045;
      p.scale.set(.17, .012, .5); p.yaw = yaw; p.life = p.max = 5; p.velocity.set(0, 0, 0);
    }
  }
  impact(position: THREE.Vector3, strength: number, shake = true) {
    if (shake) this.shake = Math.min(.17, Math.max(this.shake, Math.abs(strength) * .007));
    const count = Math.min(14, Math.ceil(Math.abs(strength) * .7 + 3));
    for (let i = 0; i < count; i++) {
      const p = this.dust[this.dustIndex++ % this.dust.length];
      p.position.copy(position); p.position.y = .2;
      p.velocity.set((Math.random() - .5) * 4, .7 + Math.random() * 2.5, (Math.random() - .5) * 4);
      p.scale.setScalar(.1 + Math.random() * .17); p.yaw = Math.random() * Math.PI;
      p.life = p.max = .45 + Math.random() * .4;
    }
  }

  collision(position: THREE.Vector3, strength: number, kind: 'metal' | 'body' = 'metal', normal?: THREE.Vector3) {
    const power = Math.min(1, Math.max(.12, Math.abs(strength) / 22));
    this.impact(position, strength);
    if (kind === 'body') return;
    const n = normal?.clone() ?? new THREE.Vector3(0, 0, 1); n.y = 0;
    if (n.lengthSq() < .01) n.set(0, 0, 1); else n.normalize();
    const count = Math.round(12 + power * 34);
    for (let i = 0; i < count; i++) {
      const p = this.sparks[this.sparkIndex++ % this.sparks.length];
      p.position.copy(position); p.position.y = Math.max(.45, p.position.y);
      p.velocity.copy(n).multiplyScalar(1 + Math.random() * (3 + power * 6));
      p.velocity.x += (Math.random() - .5) * 6; p.velocity.z += (Math.random() - .5) * 6;
      p.velocity.y = .5 + Math.random() * (2 + power * 5);
      p.scale.set(.014 + Math.random() * .012, .12 + Math.random() * .22, .014 + Math.random() * .012);
      p.yaw = Math.random(); p.life = p.max = .22 + Math.random() * .45;
    }
    for (let i = 0; i < Math.round(3 + power * 11); i++) {
      const p = this.shards[this.shardIndex++ % this.shards.length];
      p.position.copy(position); p.position.y = Math.max(.35, p.position.y);
      p.velocity.copy(n).multiplyScalar(Math.random() * 3);
      p.velocity.x += (Math.random() - .5) * 4; p.velocity.z += (Math.random() - .5) * 4;
      p.velocity.y = 1 + Math.random() * 3;
      p.scale.set(.035 + Math.random() * .06, .02 + Math.random() * .03, .05 + Math.random() * .08);
      p.spin.set(Math.random()*12, Math.random()*12, Math.random()*12);
      p.yaw = Math.random() * 6; p.life = p.max = .7 + Math.random() * .8;
    }
    const flash = this.flashes[this.flashIndex++ % this.flashes.length];
    flash.position.copy(position); flash.position.y = Math.max(.55, flash.position.y);
    flash.scale.setScalar(.16 + power * .38); flash.life = flash.max = .12;
  }
  update(dt: number) {
    this.shake *= Math.exp(-dt * 8);
    for (const [pool, mesh, isDust] of [[this.skids, this.skidMesh, false], [this.dust, this.dustMesh, true]] as const) {
      let count = 0;
      for (const p of pool) {
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) continue;
        if (isDust) { p.position.addScaledVector(p.velocity, dt); p.velocity.y -= dt * 2; }
        const fade = Math.min(1, p.life / p.max * 3);
        this.size.copy(p.scale).multiplyScalar(fade);
        this.rotation.setFromAxisAngle(this.axis, -p.yaw);
        this.matrix.compose(p.position, this.rotation, this.size); mesh.setMatrixAt(count++, this.matrix);
      }
      mesh.count = count; mesh.instanceMatrix.needsUpdate = true;
    }
    for (const [pool, mesh, kind] of [[this.sparks, this.sparkMesh, 'spark'], [this.shards, this.shardMesh, 'shard'],
      [this.flashes, this.flashMesh, 'flash']] as const) {
      let count = 0;
      for (const p of pool) {
        if (p.life <= 0) continue;
        p.life -= dt; if (p.life <= 0) continue;
        const fade = p.life / p.max;
        this.size.copy(p.scale);
        if (kind === 'spark') {
          p.position.addScaledVector(p.velocity, dt); p.velocity.y -= 9 * dt;
          this.direction.copy(p.velocity).normalize();
          this.rotation.setFromUnitVectors(this.up, this.direction);
          this.size.multiplyScalar(Math.sqrt(fade));
          this.color.setRGB(1, .28 + .65 * fade, .06 + .3 * fade);
          mesh.setColorAt(count, this.color);
        } else if (kind === 'shard') {
          p.position.addScaledVector(p.velocity, dt); p.velocity.y -= 12 * dt;
          if (p.position.y < .04) { p.position.y = .04; p.velocity.y = Math.abs(p.velocity.y) * .3; p.velocity.x *= .7; p.velocity.z *= .7; }
          this.euler.set(p.spin.x * (p.max - p.life), p.yaw + p.spin.y * (p.max - p.life), p.spin.z * (p.max - p.life));
          this.rotation.setFromEuler(this.euler); this.size.multiplyScalar(Math.min(1, fade * 3));
        } else {
          this.rotation.identity(); this.size.multiplyScalar(.3 + (1 - fade) * 1.4);
          this.color.setRGB(fade, fade, fade); mesh.setColorAt(count, this.color);
        }
        this.matrix.compose(p.position, this.rotation, this.size); mesh.setMatrixAt(count++, this.matrix);
      }
      mesh.count = count; mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
