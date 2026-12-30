import * as THREE from 'three';
import { angleDelta, approach, clamp, forward, right, blocked, type Solid } from '../engine/math';

const box = new THREE.BoxGeometry(1, 1, 1);
const tire = new THREE.CylinderGeometry(.37, .37, .23, 14);
const hub = new THREE.CylinderGeometry(.2, .2, .245, 10);
const dark = new THREE.MeshStandardMaterial({ color: 0x17212a, roughness: .7 });
const glass = new THREE.MeshStandardMaterial({ color: 0x263d50, metalness: .5, roughness: .22, side: THREE.DoubleSide });
const chrome = new THREE.MeshStandardMaterial({ color: 0x9faeb2, metalness: .7, roughness: .3 });
const tail = new THREE.MeshStandardMaterial({ color: 0xff395b, emissive: 0xff1738, emissiveIntensity: 1.8 });
const lamp = new THREE.MeshStandardMaterial({ color: 0xbbeaff, emissive: 0x8adfff, emissiveIntensity: 2 });
function piece(parent: THREE.Object3D, size: number[], pos: number[], mat: THREE.Material) {
  const m = new THREE.Mesh(box, mat); m.scale.set(size[0], size[1], size[2]); m.position.set(pos[0], pos[1], pos[2]);
  m.castShadow = true; parent.add(m); return m;
}
function cabinGeometry() {
  const v = [
    -.84, .9, -1.12, .84, .9, -1.12, .7, 1.53, -.63, -.7, 1.53, -.63,
    -.84, .9, 1.25, .84, .9, 1.25, .7, 1.53, .79, -.7, 1.53, .79
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 7, 6, 4, 6, 5, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2, 3, 2, 6, 3, 6, 7]);
  g.computeVertexNormals(); return g;
}
const cabin = cabinGeometry();
export class Vehicle {
  readonly group = new THREE.Group();
  readonly visual = new THREE.Group();
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  speed = 0;
  health = 100;
  occupied = false;
  police = false;
  parked = false;
  steer = 0;
  headlights = true;
  private wheels: THREE.Group[] = [];
  private lights: THREE.SpotLight[] = [];
  private roll = 0;
  private pitch = 0;
  private pitchRate = 0;
  private rollRate = 0;
  private smoke: THREE.Mesh[] = [];
  private smokeTime = 0;
  constructor(scene: THREE.Scene, color: number, position: THREE.Vector3, yaw = 0, police = false) {
    this.position.copy(position); this.yaw = yaw; this.police = police;
    this.group.add(this.visual); scene.add(this.group);
    const paint = new THREE.MeshStandardMaterial({ color, metalness: .42, roughness: .3 });
    piece(this.visual, [1.82, .34, 4.25], [0, .61, 0], paint);
    piece(this.visual, [1.75, .18, 4.05], [0, .4, 0], dark);
    piece(this.visual, [1.78, .17, 1.15], [0, .85, -1.47], paint);
    piece(this.visual, [1.78, .15, .81], [0, .86, 1.65], paint);
    this.visual.add(new THREE.Mesh(cabin, glass));
    const smokeMaterial = new THREE.MeshBasicMaterial({ color: 0x647078, transparent: true, opacity: .25, depthWrite: false });
    for (let i = 0; i < 5; i++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), smokeMaterial);
      puff.visible = false; this.visual.add(puff); this.smoke.push(puff);
    }
    piece(this.visual, [1.43, .08, 1.46], [0, 1.55, .08], paint);
    for (const side of [-1, 1]) {
      piece(this.visual, [.045, .57, .09], [side * .78, 1.21, .15], paint);
      piece(this.visual, [.06, .055, 3.65], [side * .92, .59, 0], chrome);
      piece(this.visual, [.2, .12, .28], [side * .98, 1.05, -.72], paint);
      piece(this.visual, [.49, .16, .06], [side * .56, .72, -2.14], lamp);
      piece(this.visual, [.48, .16, .06], [side * .58, .73, 2.14], tail);
      for (const z of [-1.35, 1.35]) {
        const wheel = new THREE.Group(); wheel.position.set(side * .88, .38, z);
        const t = new THREE.Mesh(tire, dark); t.rotation.z = Math.PI / 2; t.castShadow = true; wheel.add(t);
        const h = new THREE.Mesh(hub, chrome); h.rotation.z = Math.PI / 2; wheel.add(h);
        this.visual.add(wheel); this.wheels.push(wheel);
      }
    }
    if (police) {
      piece(this.visual, [1.1, .14, .26], [0, 1.67, .05], dark);
      piece(this.visual, [.45, .15, .24], [-.28, 1.75, .05], tail);
      piece(this.visual, [.45, .15, .24], [.28, 1.75, .05], lamp);
      for (const s of [-1, 1]) piece(this.visual, [.035, .25, 1.3], [s * .925, .76, .2], chrome);
    }
    this.sync(0);
  }
  drive(dt: number, throttle: number, steering: number, brake: boolean, handbrake: boolean, solids: Solid[]) {
    if (this.health <= 0) { throttle = 0; brake = true; }
    const f = forward(this.yaw), r = right(this.yaw);
    let longitudinal = this.velocity.dot(f);
    let lateral = this.velocity.dot(r);
    const acceleration = throttle * (longitudinal < -1 && throttle > 0 ? 20 : 14);
    longitudinal += acceleration * dt;
    longitudinal *= Math.exp(-(brake ? 8 : handbrake ? 2.4 : .65) * dt);
    longitudinal = clamp(longitudinal, -10, this.health < 35 ? 19 : 34);
    lateral *= Math.exp(-(handbrake ? 1.7 : 8) * dt);
    this.steer = approach(this.steer, steering, 8, dt);
    this.yaw += this.steer * clamp(longitudinal * .047, -1.4, 1.4) * (handbrake ? 1.35 : 1) * dt;
    this.velocity.copy(f).multiplyScalar(longitudinal).addScaledVector(r, lateral);
    const next = this.position.clone().addScaledVector(this.velocity, dt);
    const nf = forward(this.yaw);
    const obstructed = [-1.25, 0, 1.25].some(d => blocked(next.clone().addScaledVector(nf, d), .83, 1.4, solids))
      || next.x < -182 || next.x > 181 || Math.abs(next.z) > 239;
    if (obstructed) {
      const impact = this.velocity.length();
      this.health = Math.max(0, this.health - impact * 1.8);
      this.velocity.multiplyScalar(-.22);
    } else this.position.copy(next);
    this.speed = longitudinal;
    // Damped chassis springs respond to steering and acceleration.
    const rollTarget = -this.steer * longitudinal * .006;
    const pitchTarget = throttle * .045;
    this.rollRate += ((rollTarget - this.roll) * 75 - this.rollRate * 13) * dt;
    this.pitchRate += ((pitchTarget - this.pitch) * 75 - this.pitchRate * 13) * dt;
    this.roll += this.rollRate * dt; this.pitch += this.pitchRate * dt;
    this.sync(dt);
  }
  sync(dt: number) {
    this.group.position.copy(this.position); this.group.rotation.y = -this.yaw;
    this.visual.rotation.z = this.roll; this.visual.rotation.x = this.pitch;
    this.visual.position.y = Math.sin(this.position.x * 1.9 + this.position.z * 1.3) * Math.min(Math.abs(this.speed) * .0009, .025);
    this.wheels.forEach((w, i) => { w.rotation.x -= this.speed * dt / .37; w.rotation.y = i % 2 === 0 ? this.steer * .3 : 0; });
    if (this.occupied && this.lights.length === 0) {
      const spot = new THREE.SpotLight(0xb9e6ff, 45, 27, .38, .65, 1.5);
      spot.position.set(0, .85, -2.1);
      const target = new THREE.Object3D(); target.position.set(0, .05, -19);
      this.visual.add(spot, target); spot.target = target; this.lights.push(spot);
    }
    this.lights.forEach(l => l.intensity = this.headlights && this.occupied ? 45 : 0);
    this.smokeTime += dt;
    this.smoke.forEach((puff, i) => {
      puff.visible = this.health < 35;
      if (!puff.visible) return;
      const t = (this.smokeTime * .42 + i / this.smoke.length) % 1;
      puff.position.set(Math.sin(i * 2 + t * 3) * t * .45, 1 + t * 2.1, -1.35 + t * .5);
      puff.scale.setScalar(.08 + t * .37);
    });
  }
  align(yaw: number, dt: number) { this.yaw += angleDelta(this.yaw, yaw) * Math.min(1, dt * 3); }
  damage(amount: number) { this.health = Math.max(0, this.health - amount); }
  dispose(scene: THREE.Scene) { scene.remove(this.group); }
}
