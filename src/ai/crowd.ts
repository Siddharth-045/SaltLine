import * as THREE from 'three';
import { moveBody, seeded, type Solid } from '../engine/math';
import { personContact, solveCarContact, displaceCar } from '../vehicles/contact';
import { RoadGraph } from '../world/roadGraph';
import { Vehicle } from '../vehicles/vehicle';
import { Fleet } from './fleet';
import { Heat } from './heat';
import { Traffic } from './traffic';
import { Pursuit } from './pursuit';
import { Pedestrians } from './pedestrians';

export interface HitTarget { distance: number; apply: () => void }
export interface ImpactEvent { position: THREE.Vector3; strength: number; normal?: THREE.Vector3; kind: 'metal' | 'body' }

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
  private contactTimes = new WeakMap<Vehicle, WeakMap<Vehicle, number>>();
  private footEffectTimes = new WeakMap<Vehicle, number>();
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
  private impact(position: THREE.Vector3, strength: number, kind: 'metal' | 'body' = 'metal', normal?: THREE.Vector3) {
    if (this.events.length < 8) this.events.push({ position: position.clone(), strength, kind, normal: normal?.clone() });
  }
  takeImpacts() { const events = this.events; this.events = []; return events; }
  claim(car: Vehicle) {
    const occupied = this.traffic.claim(car) || this.pursuit.claim(car);
    if (occupied) {
      car.aiDriver = false;
      if (this.claimed.length >= 4) {
        const old = this.claimed.find(c => !c.occupied);
        if (old) { this.claimed.splice(this.claimed.indexOf(old), 1); this.fleet.release(old); }
      }
      this.claimed.push(car);
    }
    car.occupied = true;
    return occupied;
  }
  private notifyDriveImpulse(car: Vehicle, change: THREE.Vector3) {
    this.traffic.impact(car, change, 0); this.pursuit.impact(car, change, 0);
  }
  private carCollisions(player: THREE.Vector3, playerCar?: Vehicle) {
    const cars = this.vehicles;
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      if (a.position.distanceToSquared(b.position) > 26) continue;
      const av = a.velocity.clone(), bv = b.velocity.clone();
      const speed = solveCarContact(a, b, this.solids);
      if (speed <= 0) continue;
      if (a !== playerCar) this.notifyDriveImpulse(a, a.velocity.clone().sub(av));
      if (b !== playerCar) this.notifyDriveImpulse(b, b.velocity.clone().sub(bv));
      let times = this.contactTimes.get(a);
      if (!times) { times = new WeakMap(); this.contactTimes.set(a, times); }
      if (speed < 2 || this.time < (times.get(b) ?? 0)) continue;
      times.set(b, this.time + .65);
      a.damage(speed * .45); b.damage(speed * .45);
      const p = a.position.clone().lerp(b.position, .5);
      this.startle(p);
      if (a === playerCar || b === playerCar) this.crime(8, p);
      p.y += .65;
      if (p.distanceTo(player) < 18) this.impact(p, speed, 'metal', a.position.clone().sub(b.position).normalize());
    }
  }
  // The player is a capsule while on foot. Resolve even slow contacts to prevent overlap.
  footImpact(player: THREE.Vector3) {
    let strength = 0;
    for (const car of this.vehicles) {
      const c = personContact(car, player); if (!c) continue;
      const before = player.clone(), push = c.normal.clone().multiplyScalar(c.depth + .015);
      moveBody(player, push.x, push.z, .34, 1.8, this.solids);
      if (player.distanceTo(before) < c.depth * .5) displaceCar(car, push.clone().negate(), this.solids);
      const speed = Math.max(0, car.velocity.dot(c.normal));
      if (speed > 2) {
        strength = Math.max(strength, speed);
        if (this.time >= (this.footEffectTimes.get(car) ?? 0)) {
          this.impact(player, speed, 'body', c.normal); this.footEffectTimes.set(car, this.time + .7);
        }
      }
    }
    return strength;
  }
  update(rawDt: number, player: THREE.Vector3, playerCar?: Vehicle) {
    const dt = Math.min(.05, Math.max(0, rawDt));
    this.time += dt;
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
    this.carCollisions(player, playerCar);
    this.pedestrians.update(dt, this.vehicles, playerCar, (p, speed, byPlayer) => {
      if (byPlayer) this.crime(15, p);
      if (p.distanceTo(player) < 22) this.impact(p, speed, 'body');
    }, player);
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
