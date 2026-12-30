import * as THREE from 'three';
import { angleDelta, moveBody, raySolidDistance, type Solid } from '../engine/math';
import { ActorModel } from '../player/actor';
import { RoadGraph } from '../world/roadGraph';
import { Vehicle } from '../vehicles/vehicle';

interface Walker {
  model: ActorModel; position: THREE.Vector3; route: THREE.Vector3[]; next: number;
  yaw: number; phase: number; health: number; flee: number; absent: number;
  escape: THREE.Vector3; impactDelay: number;
  returnPoint?: THREE.Vector3;
}
export const PEDESTRIAN_CONFIG = { count: 20, fleeSeconds: 7, senseInterval: .2, panicRadius: 18 };
const palette = [0x8a535d, 0x527b81, 0xb29b74, 0x536375, 0x78735c];
export class Pedestrians {
  readonly walkers: Walker[] = [];
  private sense = 0;
  private previousCars = new Map<Vehicle, THREE.Vector3>();
  constructor(scene: THREE.Scene, private graph: RoadGraph, private solids: Solid[], private random: () => number) {
    // Include the waterfront paths in the initial population.
    const routes = graph.sidewalks;
    for (let i = 0; i < PEDESTRIAN_CONFIG.count; i++) {
      const route = i < 4 ? routes[routes.length - 2 + i % 2] : routes[Math.floor(random() * (routes.length - 2))];
      const index = Math.floor(random() * route.length);
      const model = new ActorModel(palette[i % palette.length], 0xc7a275, [0x9c624b, 0xc38c6a, 0x754936][i % 3]);
      scene.add(model.group);
      const position = route[index].clone().lerp(route[(index + 1) % route.length], random());
      this.walkers.push({ model, position, route, next: (index + 1) % route.length,
        yaw: 0, phase: i, health: 100, flee: 0, absent: 0, escape: new THREE.Vector3(), impactDelay: 0 });
    }
  }
  private panic(w: Walker, threat: THREE.Vector3) {
    const escape = w.position.clone().sub(threat); escape.y = 0;
    if (escape.lengthSq() < .1) escape.set(this.random() - .5, 0, this.random() - .5);
    w.escape.copy(escape.normalize()); w.flee = PEDESTRIAN_CONFIG.fleeSeconds; w.returnPoint = undefined;
  }
  private findReturn(w: Walker) {
    let best = Infinity, point: THREE.Vector3 | undefined;
    const origin = w.position.clone(); origin.y = 1;
    for (const route of this.graph.sidewalks) for (let i = 0; i < route.length; i++) {
      const line = new THREE.Line3(route[i], route[(i + 1) % route.length]);
      const p = line.closestPointToPoint(w.position, true, new THREE.Vector3());
      const dir = p.clone(); dir.y = 1; dir.sub(origin);
      const distance = dir.length();
      if (distance >= best || (distance > .1 && raySolidDistance(origin, dir.normalize(), this.solids, distance) < distance - .2)) continue;
      best = distance; point = p;
      w.route = route; w.next = (i + 1) % route.length;
    }
    return point;
  }
  startle(position: THREE.Vector3) {
    let count = 0;
    for (const w of this.walkers) if (w.absent <= 0 && w.position.distanceTo(position) < PEDESTRIAN_CONFIG.panicRadius) {
      this.panic(w, position); count++;
    }
    return count;
  }
  update(dt: number, vehicles: Vehicle[], playerCar?: Vehicle, onPlayerImpact?: (position: THREE.Vector3) => void) {
    this.sense -= dt;
    const scan = this.sense <= 0;
    if (scan) this.sense = PEDESTRIAN_CONFIG.senseInterval;
    const current = new Set(vehicles);
    for (const car of this.previousCars.keys()) if (!current.has(car)) this.previousCars.delete(car);
    for (const w of this.walkers) {
      w.impactDelay = Math.max(0, w.impactDelay - dt);
      if (w.absent > 0) {
        w.absent -= dt; w.model.group.visible = false;
        if (w.absent <= 0) { w.health = 100; w.position.copy(w.route[0]); w.next = 1; }
        continue;
      }
      w.model.group.visible = true;
      for (const car of vehicles) {
        if (Math.abs(car.speed) < 2) continue;
        const distance = car.position.distanceTo(w.position);
        if (distance > 10) continue;
        if (scan) {
          const offRoad = this.graph.nearestRoadPoint(car.position).distance > 7.5;
          if (offRoad || distance < 2.3) this.panic(w, car.position);
        }
        // Sweep the front, center and rear across the last fixed step.
        const previous = this.previousCars.get(car) ?? car.position;
        const start = previous.distanceTo(car.position) < 2.5 ? previous : car.position;
        const f = new THREE.Vector3(Math.sin(car.yaw), 0, -Math.cos(car.yaw));
        let contact = false;
        for (const offset of [-1.25, 0, 1.25]) {
          const a = start.clone().addScaledVector(f, offset); a.y = 0;
          const b = car.position.clone().addScaledVector(f, offset); b.y = 0;
          const p = w.position.clone(); p.y = 0;
          const nearest = a.distanceToSquared(b) < 1e-8 ? a :
            new THREE.Line3(a, b).closestPointToPoint(p, true, new THREE.Vector3());
          if (nearest.distanceTo(p) < 1.05) contact = true;
        }
        if (contact && w.impactDelay <= 0) {
          this.panic(w, car.position);
          w.health -= Math.abs(car.speed) * 2; w.impactDelay = 1;
          car.damage(Math.abs(car.speed) * .18); car.velocity.multiplyScalar(.94);
          if (car === playerCar) onPlayerImpact?.(w.position);
          if (w.health <= 0) w.absent = 25;
        }
      }
      const fleeing = w.flee > 0;
      w.flee = Math.max(0, w.flee - dt);
      if (fleeing && w.flee === 0) w.returnPoint = this.findReturn(w);
      let direction: THREE.Vector3;
      if (w.flee > 0) direction = w.escape.clone();
      else {
        if (w.returnPoint && w.position.distanceTo(w.returnPoint) < .75) w.returnPoint = undefined;
        const delta = w.route[w.next].clone().sub(w.position); delta.y = 0;
        if (!w.returnPoint && delta.length() < .75) w.next = (w.next + 1) % w.route.length;
        direction = (w.returnPoint ?? w.route[w.next]).clone().sub(w.position); direction.y = 0; direction.normalize();
      }
      const desired = Math.atan2(direction.x, -direction.z);
      w.yaw += angleDelta(w.yaw, desired) * Math.min(1, dt * 8);
      const old = w.position.clone(), speed = w.flee > 0 ? 4.2 : 1.5;
      moveBody(w.position, direction.x * speed * dt, direction.z * speed * dt, .27, 1.7, this.solids);
      w.position.x = Math.max(-180, Math.min(180, w.position.x));
      w.position.z = Math.max(-238, Math.min(238, w.position.z));
      if (w.position.distanceToSquared(old) < dt * dt * .1 && w.flee > 0) {
        const x = w.escape.x; w.escape.x = -w.escape.z; w.escape.z = x;
      }
      w.phase += dt * (w.flee > 0 ? 11 : 6);
      w.model.group.position.copy(w.position); w.model.group.rotation.y = -w.yaw;
      w.model.animate(w.phase, w.flee > 0 ? 1 : .65);
    }
    for (const car of vehicles) {
      const previous = this.previousCars.get(car);
      if (previous) previous.copy(car.position);
      else this.previousCars.set(car, car.position.clone());
    }
  }
  raycast(ray: THREE.Ray, max: number, offense: (amount: number, p: THREE.Vector3) => void) {
    const hit = new THREE.Vector3();
    let distance = max, apply: (() => void) | undefined;
    for (const w of this.walkers) {
      if (w.absent > 0) continue;
      const sphere = new THREE.Sphere(w.position.clone().add(new THREE.Vector3(0, 1.1, 0)), .65);
      if (ray.intersectSphere(sphere, hit)) {
        const d = ray.origin.distanceTo(hit);
        if (d < distance) {
          distance = d; apply = () => {
            w.health -= 34; this.panic(w, ray.origin); if (w.health <= 0) w.absent = 25;
            offense(12, w.position);
          };
        }
      }
    }
    return apply ? { distance, apply } : undefined;
  }
  get activeCount() { return this.walkers.filter(w => w.absent <= 0).length; }
}
