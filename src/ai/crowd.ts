import * as THREE from 'three';
import { forward, seeded, type Solid } from '../engine/math';
import { RoadGraph } from '../world/roadGraph';
import { Vehicle } from '../vehicles/vehicle';
import { Fleet } from './fleet';
import { Heat } from './heat';
import { Traffic } from './traffic';
import { Pursuit } from './pursuit';
import { Pedestrians } from './pedestrians';

export interface HitTarget { distance: number; apply: () => void }
export interface ImpactEvent { position: THREE.Vector3; strength: number }

// Distance between the centerlines of two short vehicle capsules.
function separation(a: Vehicle, b: Vehicle) {
  const af = forward(a.yaw), bf = forward(b.yaw);
  let best = Infinity;
  for (const x of [-1.25, 0, 1.25]) for (const z of [-1.25, 0, 1.25]) {
    const p = a.position.clone().addScaledVector(af, x);
    const q = b.position.clone().addScaledVector(bf, z);
    best = Math.min(best, p.distanceTo(q));
  }
  return best;
}

export class Crowd {
  readonly graph = new RoadGraph();
  readonly heatSystem: Heat;
  readonly traffic: Traffic;
  readonly pursuit: Pursuit;
  readonly pedestrians: Pedestrians;
  readonly parked: Vehicle[] = [];
  private claimed: Vehicle[] = [];
  private fleet: Fleet;
  private events: ImpactEvent[] = [];
  private impactDelay = 0;
  private npcImpactDelay = 0;
  private time = 0;
  constructor(scene: THREE.Scene, private solids: Solid[]) {
    const random = seeded(8891);
    this.fleet = new Fleet(scene, random);
    this.heatSystem = new Heat(solids);
    this.traffic = new Traffic(this.graph, this.fleet, solids, random);
    this.pursuit = new Pursuit(this.graph, this.fleet, this.heatSystem, solids, random);
    this.pedestrians = new Pedestrians(scene, this.graph, solids, random);
    for (const [x, z, yaw] of [[-110, 16, 0], [-6, -25, Math.PI], [64, 36, 0], [-51, -85, 0], [116, -60, Math.PI]]) {
      const car = this.fleet.acquire(new THREE.Vector3(x, 0, z), yaw);
      if (car) this.parked.push(car);
    }
    this.traffic.populate(new THREE.Vector3(-113.3, 0, 30), this.parked);
  }
  get heat() { return this.heatSystem.stars; }
  get vehicles() {
    return [...this.parked, ...this.claimed, ...this.traffic.agents.map(a => a.car), ...this.pursuit.units.map(a => a.car)];
  }
  get walkers() { return this.pedestrians.walkers; }
  get aiCount() { return this.traffic.agents.length + this.pursuit.units.length + this.pedestrians.activeCount; }
  crime(amount: number, position: THREE.Vector3) { this.heatSystem.offense(amount, position); }
  startle(position: THREE.Vector3) { return this.pedestrians.startle(position); }
  private impact(position: THREE.Vector3, strength: number) {
    if (this.events.length < 8) this.events.push({ position: position.clone(), strength });
  }
  takeImpacts() { const events = this.events; this.events = []; return events; }
  claim(car: Vehicle) {
    const occupied = this.traffic.claim(car) || this.pursuit.claim(car);
    if (occupied) {
      if (this.claimed.length >= 4) {
        const old = this.claimed.find(c => !c.occupied);
        if (old) { this.claimed.splice(this.claimed.indexOf(old), 1); this.fleet.release(old); }
      }
      this.claimed.push(car);
    }
    car.occupied = true;
    return occupied;
  }
  // The driving controller retains ownership of player physics.
  resolvePlayerCollision(car: Vehicle) {
    if (this.impactDelay > 0) return 0;
    for (const other of this.vehicles) {
      if (other === car || separation(car, other) > 1.75) continue;
      const relative = car.velocity.clone().sub(other.velocity).length();
      if (relative < 2) continue;
      const normal = car.position.clone().sub(other.position); normal.y = 0;
      if (normal.lengthSq() < .01) normal.copy(forward(car.yaw)).negate();
      normal.normalize();
      car.velocity.addScaledVector(normal, relative * .45);
      car.damage(relative * .65); other.damage(relative * .4);
      const shove = normal.clone().multiplyScalar(-relative * .55);
      this.traffic.impact(other, shove, 0);
      this.pursuit.impact(other, shove, 0);
      // Parked vehicles can be pushed without changing the driving controller.
      if (this.parked.includes(other) || this.claimed.includes(other)) other.velocity.copy(shove);
      this.impactDelay = .65;
      this.crime(8, car.position); this.startle(car.position); this.impact(other.position, relative);
      return relative;
    }
    return 0;
  }
  footImpact(player: THREE.Vector3) {
    for (const v of this.vehicles) {
      if (Math.abs(v.speed) < 2) continue;
      const f = forward(v.yaw);
      for (const offset of [-1.25, 0, 1.25]) {
        if (v.position.clone().addScaledVector(f, offset).distanceTo(player) < 1.05) {
          this.impact(player, Math.abs(v.speed)); return Math.abs(v.speed);
        }
      }
    }
    return 0;
  }
  private npcCollisions(player: THREE.Vector3, playerCar?: Vehicle) {
    const cars = this.vehicles.filter(c => c !== playerCar);
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      if (a.position.distanceToSquared(b.position) > 30 || separation(a, b) > 1.7) continue;
      const relative = a.velocity.clone().sub(b.velocity).length();
      if (relative < 2) continue;
      const normal = a.position.clone().sub(b.position); normal.y = 0;
      if (normal.lengthSq() < .01) normal.copy(forward(a.yaw));
      normal.normalize();
      const shoveA = normal.clone().multiplyScalar(relative * .32), shoveB = shoveA.clone().negate();
      a.damage(relative * .2); b.damage(relative * .2);
      this.traffic.impact(a, shoveA, 0); this.traffic.impact(b, shoveB, 0);
      this.pursuit.impact(a, shoveA, 0); this.pursuit.impact(b, shoveB, 0);
      for (const [c, shove] of [[a, shoveA], [b, shoveB]] as const) {
        if (this.parked.includes(c) || this.claimed.includes(c)) c.velocity.copy(shove);
      }
      const p = a.position.clone().lerp(b.position, .5);
      this.startle(p);
      if (p.distanceTo(player) < 14) this.impact(p, relative);
      this.npcImpactDelay = .45; return;
    }
  }
  update(rawDt: number, player: THREE.Vector3, playerCar?: Vehicle) {
    const dt = Math.min(.05, Math.max(0, rawDt));
    this.time += dt; this.impactDelay = Math.max(0, this.impactDelay - dt);
    this.npcImpactDelay = Math.max(0, this.npcImpactDelay - dt);
    for (let i = this.claimed.length - 1; i >= 0; i--) {
      const c = this.claimed[i];
      if (!c.occupied && c.position.distanceTo(player) > 165) { this.fleet.release(c); this.claimed.splice(i, 1); }
    }
    // Passive parked cars coast briefly after an impact.
    for (const c of [...this.parked, ...this.claimed]) {
      if (c.occupied || c.velocity.lengthSq() < .01) continue;
      c.position.addScaledVector(c.velocity, dt); c.velocity.multiplyScalar(Math.exp(-4 * dt));
      c.speed = c.velocity.length(); c.sync(dt);
    }
    this.fleet.flash(this.time);
    this.pursuit.update(dt, player, playerCar, this.vehicles);
    this.traffic.update(dt, player, playerCar, this.vehicles);
    if (this.npcImpactDelay === 0) this.npcCollisions(player, playerCar);
    this.pedestrians.update(dt, this.vehicles, playerCar, p => {
      this.crime(15, p); this.impact(p, Math.abs(playerCar?.speed ?? 8));
    });
  }
  raycast(origin: THREE.Vector3, direction: THREE.Vector3, max: number, playerCar?: Vehicle): HitTarget | undefined {
    const ray = new THREE.Ray(origin, direction), hit = new THREE.Vector3();
    let nearest = max, result: HitTarget | undefined;
    for (const car of this.vehicles) {
      if (car === playerCar) continue;
      const localRay = ray.clone(), inverse = new THREE.Matrix4().makeRotationY(car.yaw);
      localRay.origin.sub(car.position).applyMatrix4(inverse); localRay.direction.transformDirection(inverse);
      const box = new THREE.Box3(new THREE.Vector3(-1, 0, -2.15), new THREE.Vector3(1, 1.7, 2.15));
      if (localRay.intersectBox(box, hit)) {
        hit.applyAxisAngle(new THREE.Vector3(0, 1, 0), -car.yaw).add(car.position);
        const distance = origin.distanceTo(hit);
        if (distance < nearest) {
          nearest = distance; result = { distance, apply: () => { car.damage(22); this.crime(9, car.position); } };
        }
      }
    }
    const pedestrian = this.pedestrians.raycast(ray, nearest, (n, p) => this.crime(n, p));
    return pedestrian ?? result;
  }
}
