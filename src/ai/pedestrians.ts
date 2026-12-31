import * as THREE from 'three';
import { angleDelta, moveBody, raySolidDistance, type Solid } from '../engine/math';
import { ActorModel } from '../player/actor';
import { RoadGraph } from '../world/roadGraph';
import { Vehicle } from '../vehicles/vehicle';
import { FarCrowd } from './farCrowd';
import { personContact } from '../vehicles/contact';

export interface Walker {
  model: ActorModel; position: THREE.Vector3; route: THREE.Vector3[]; next: number;
  yaw: number; phase: number; health: number; flee: number; absent: number;
  escape: THREE.Vector3; impactDelay: number;
  returnPoint?: THREE.Vector3;
  jacket: number; skin: number;
}
export const PEDESTRIAN_CONFIG = { count: 20, fleeSeconds: 7, senseInterval: .2, panicRadius: 18 };
const palette = [0x8a535d, 0x527b81, 0xb29b74, 0x536375, 0x78735c];
export class Pedestrians {
  readonly walkers: Walker[] = [];
  private sense = 0;
  private distant: FarCrowd;
  constructor(scene: THREE.Scene, private graph: RoadGraph, private solids: Solid[], private random: () => number) {
    this.distant = new FarCrowd(scene, PEDESTRIAN_CONFIG.count);
    // Include the waterfront paths in the initial population.
    const routes = graph.sidewalks;
    for (let i = 0; i < PEDESTRIAN_CONFIG.count; i++) {
      const route = i < 4 ? routes[routes.length - 2 + i % 2] : routes[Math.floor(random() * (routes.length - 2))];
      const index = Math.floor(random() * route.length);
      const jacket = palette[i % palette.length], skin = [0x9c624b, 0xc38c6a, 0x754936][i % 3];
      const model = new ActorModel(jacket, 0xc7a275, skin);
      scene.add(model.group);
      const position = route[index].clone().lerp(route[(index + 1) % route.length], random());
      this.walkers.push({ model, position, route, next: (index + 1) % route.length,
        yaw: 0, phase: i, health: 100, flee: 0, absent: 0, escape: new THREE.Vector3(), impactDelay: 0, jacket, skin });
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
  update(dt: number, vehicles: Vehicle[], playerCar?: Vehicle, onImpact?: (position: THREE.Vector3, speed: number, player: boolean) => void, viewer?: THREE.Vector3) {
    this.sense -= dt;
    const scan = this.sense <= 0;
    if (scan) this.sense = PEDESTRIAN_CONFIG.senseInterval;
    for (const w of this.walkers) {
      w.impactDelay = Math.max(0, w.impactDelay - dt);
      if (w.absent > 0) {
        w.absent -= dt; w.model.group.visible = false;
        if (w.absent <= 0) { w.health = 100; w.position.copy(w.route[0]); w.next = 1; }
        continue;
      }
      w.model.group.visible = !viewer || w.position.distanceTo(viewer) < 35;
      for (const car of vehicles) {
        const distance = car.position.distanceTo(w.position);
        if (distance > 10) continue;
        if (scan && Math.abs(car.speed) > 2) {
          const offRoad = this.graph.nearestRoadPoint(car.position).distance > 7.5;
          if (offRoad || distance < 2.3) this.panic(w, car.position);
        }
        const contact = personContact(car, w.position, .27);
        if (contact) {
          const push = contact.normal.clone().multiplyScalar(contact.depth + .015);
          moveBody(w.position, push.x, push.z, .27, 1.7, this.solids);
        }
        const impactSpeed = contact ? Math.max(0, car.velocity.dot(contact.normal)) : 0;
        if (contact && impactSpeed > 2 && w.impactDelay <= 0) {
          this.panic(w, car.position);
          w.health -= impactSpeed * 2; w.impactDelay = 1;
          car.damage(impactSpeed * .18); car.velocity.addScaledVector(contact.normal, -impactSpeed * .06);
          onImpact?.(w.position, impactSpeed, car === playerCar);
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
      w.phase += dt * (w.flee > 0 ? 11.5 : 6.2);
      w.model.group.position.copy(w.position); w.model.group.rotation.y = -w.yaw;
      if (w.model.group.visible) {
        w.model.animate(w.phase, w.flee > 0 ? 1.15 : .68, false, false, {
          dt, time: w.phase, sprint: w.flee > 0,
        });
      }
    }
    this.distant.update(this.walkers);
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
