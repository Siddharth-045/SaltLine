import * as THREE from 'three';
import { angleDelta, clamp, forward, right, type Solid } from '../engine/math';
import { RoadGraph } from '../world/roadGraph';
import { Vehicle } from '../vehicles/vehicle';
import { Fleet } from './fleet';
import { Heat } from './heat';
import { aheadSpeed, moveAgent } from './traffic';

export interface Patrol {
  car: Vehicle; slot: number; route: THREE.Vector3[]; index: number; replan: number;
  speed: number; stuckTime: number; reverseTime: number; shove: THREE.Vector3; impactDelay: number;
}
export class Pursuit {
  readonly units: Patrol[] = [];
  constructor(private graph: RoadGraph, private fleet: Fleet, private heat: Heat,
    private solids: Solid[], private random: () => number) {}
  private spawn(player: THREE.Vector3, others: Vehicle[]) {
    for (let attempt = 0; attempt < 60; attempt++) {
      const node = this.graph.nodes[Math.floor(this.random() * this.graph.nodes.length)];
      const p = node.position.clone().add(new THREE.Vector3(3, 0, 3));
      const distance = p.distanceTo(player);
      if (distance < 45 || distance > 95 || others.some(v => v.position.distanceTo(p) < 8)
        || this.units.some(u => u.car.position.distanceTo(p) < 8)) continue;
      const car = this.fleet.acquire(p, Math.atan2(player.x - p.x, -(player.z - p.z)), true);
      if (!car) return false;
      const slot = Array.from({ length: 5 }, (_, i) => i).find(i => !this.units.some(u => u.slot === i)) ?? 0;
      this.units.push({ car, slot, route: [], index: 0, replan: 0, speed: 0, stuckTime: 0, reverseTime: 0, shove: new THREE.Vector3(), impactDelay: 0 });
      return true;
    }
    return false;
  }
  update(dt: number, player: THREE.Vector3, playerCar: Vehicle | undefined, others: Vehicle[]) {
    this.heat.update(dt, player, this.units.filter(u => u.car.health > 0).map(u => u.car.position));
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (u.car.health <= 0 || u.car.position.distanceTo(player) > 170 || this.units.length > this.heat.desiredUnits) {
        this.fleet.release(u.car); this.units.splice(i, 1);
      }
    }
    while (this.units.length < this.heat.desiredUnits) if (!this.spawn(player, others)) break;
    for (const u of this.units) {
      u.impactDelay = Math.max(0, u.impactDelay - dt);
      u.shove.multiplyScalar(Math.exp(-4 * dt));
      if (u.reverseTime > 0) {
        u.reverseTime -= dt;
        u.car.steer = THREE.MathUtils.lerp(u.car.steer, u.slot % 2 ? .9 : -.9, Math.min(1, dt * 8));
        u.car.yaw += dt * (u.slot % 2 ? -1.1 : 1.1);
        u.speed = moveAgent(u.car, -3.2, dt, this.solids, u.shove);
        continue;
      }
      u.replan -= dt;
      const known = this.heat.lastKnown;
      const stars = this.heat.stars;
      // Offsets are projected onto the street graph for flanking and a forward roadblock.
      const travel = playerCar && this.heat.state === 'CHASE' && Math.abs(playerCar.speed) > 1
        ? forward(playerCar.yaw).multiplyScalar(Math.sign(playerCar.speed)) : new THREE.Vector3();
      const lateral = playerCar && this.heat.state === 'CHASE' ? right(playerCar.yaw) : new THREE.Vector3(1, 0, 0);
      const target = known.clone();
      if (stars >= 2) target.addScaledVector(lateral, (u.slot % 2 ? -1 : 1) * (stars === 3 ? 6 : 3));
      if (stars === 3 && u.slot === 0) target.addScaledVector(travel, 22);
      else if (stars >= 2) target.addScaledVector(travel, 8);
      if (u.replan <= 0 || !u.route.length) {
        u.route = this.graph.pursuitPath(u.car.position, target, u.car.yaw);
        u.index = 0; u.replan = .85 + u.slot * .07;
      }
      while (u.index < u.route.length - 1 && u.car.position.distanceTo(u.route[u.index]) < 6) u.index++;
      let waypoint = u.route[u.index] ?? known;
      const distance = u.car.position.distanceTo(known);
      // Close-range approach follows the observed position when the game geometry is clear.
      if (distance < 22 && this.heat.canSee(u.car.position, known) && this.heat.state === 'CHASE'
        && !(stars === 3 && u.slot === 0 && travel.lengthSq() > 0)) waypoint = known;
      const delta = waypoint.clone().sub(u.car.position);
      const turn = angleDelta(u.car.yaw, Math.atan2(delta.x, -delta.z));
      const rate = stars === 3 ? 2.35 : 1.8;
      u.car.steer = THREE.MathUtils.lerp(u.car.steer, clamp(turn * 1.6, -1, 1), Math.min(1, dt * 8));
      u.car.yaw += clamp(turn, -dt * rate, dt * rate);
      let targetSpeed = [0, 11, 17, 21][stars] - Math.min(8, Math.abs(turn) * 4);
      if (this.heat.state === 'EVADING' && u.car.position.distanceTo(waypoint) < 8) targetSpeed = 0;
      // Patrols can approach the player closely; civilian traffic still gets braking priority.
      const obstacles = stars >= 2 ? others.filter(v => v !== playerCar) : others;
      targetSpeed = Math.min(targetSpeed, aheadSpeed(u.car, obstacles, player, playerCar ?? u.car));
      u.speed += clamp(targetSpeed - u.speed, -dt * 12, dt * (stars >= 2 ? 8 : 5));
      u.speed = moveAgent(u.car, Math.max(0, u.speed), dt, this.solids, u.shove);
      if (u.speed === 0 && delta.lengthSq() > 4) {
        u.car.velocity.set(0, 0, 0);
        u.stuckTime += dt;
        if (u.stuckTime > 1.25) { u.stuckTime = 0; u.reverseTime = .7; u.replan = 0; }
      } else u.stuckTime = Math.max(0, u.stuckTime - dt * .5);
    }
  }
  claim(car: Vehicle) {
    const index = this.units.findIndex(u => u.car === car);
    if (index < 0) return false;
    this.units.splice(index, 1); return true;
  }
  impact(car: Vehicle, impulse: THREE.Vector3, damage: number) {
    const u = this.units.find(u => u.car === car);
    if (!u || u.impactDelay > 0) return;
    u.shove.add(impulse); u.speed *= .6; u.car.damage(damage); u.impactDelay = .7;
  }
  distanceTo(player: THREE.Vector3) {
    return this.units.reduce((d, u) => Math.min(d, u.car.position.distanceTo(player)), Infinity);
  }
}
