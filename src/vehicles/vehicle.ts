import * as THREE from 'three';
import { angleDelta, approach, clamp, forward, right, blocked, type Solid } from '../engine/math';
import { buildSupercar, makeSeatedDriver } from './supercar';
export class Vehicle {
  readonly group = new THREE.Group();
  readonly visual = new THREE.Group();
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  speed = 0;
  health = 100;
  occupied = false;
  aiDriver = false;
  police = false;
  parked = false;
  steer = 0;
  headlights = true;
  private wheels: THREE.Group[] = [];
  private driver = makeSeatedDriver();
  private lights: THREE.SpotLight[] = [];
  private roll = 0;
  private pitch = 0;
  private pitchRate = 0;
  private rollRate = 0;
  private smoke: THREE.Mesh[] = [];
  private smokeTime = 0;
  private impactCooldown = 0;
  private worldImpact?: { position: THREE.Vector3; normal: THREE.Vector3; strength: number };
  constructor(scene: THREE.Scene, color: number, position: THREE.Vector3, yaw = 0, police = false) {
    this.position.copy(position); this.yaw = yaw; this.police = police;
    this.group.add(this.visual); scene.add(this.group);
    this.wheels = buildSupercar(this.visual, color, police);
    this.visual.add(this.driver);
    const smokeMaterial = new THREE.MeshBasicMaterial({ color: 0x647078, transparent: true, opacity: .25, depthWrite: false });
    for (let i = 0; i < 5; i++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), smokeMaterial);
      puff.visible = false; this.visual.add(puff); this.smoke.push(puff);
    }
    this.sync(0);
  }
  drive(dt: number, throttle: number, steering: number, brake: boolean, handbrake: boolean, solids: Solid[]) {
    this.impactCooldown = Math.max(0, this.impactCooldown - dt);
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
      if (impact > 3 && this.impactCooldown === 0) {
        const normal = this.velocity.clone().normalize().negate(); normal.y = 0;
        this.worldImpact = { position: this.position.clone().addScaledVector(normal, -1.8).add(new THREE.Vector3(0,.65,0)),
          normal, strength: impact };
        this.impactCooldown = .22;
      }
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
    this.driver.visible = this.occupied || this.aiDriver;
    this.group.position.copy(this.position); this.group.rotation.y = -this.yaw;
    this.visual.rotation.z = this.roll; this.visual.rotation.x = this.pitch;
    this.visual.position.y = Math.sin(this.position.x * 1.9 + this.position.z * 1.3) * Math.min(Math.abs(this.speed) * .0009, .025);
    this.wheels.forEach(w => {
      w.children[0].rotation.x -= this.speed * dt / .37;
      w.rotation.y = w.userData.front ? -this.steer * .3 : 0;
    });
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
  suspensionBounce(side = 1) { this.rollRate += side * .55; this.pitchRate += .32; }
  takeWorldImpact() { const event = this.worldImpact; this.worldImpact = undefined; return event; }
  damage(amount: number) { this.health = Math.max(0, this.health - amount); }
  dispose(scene: THREE.Scene) { scene.remove(this.group); }
}
