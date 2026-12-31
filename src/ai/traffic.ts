import * as THREE from 'three';
import { angleDelta, approach, blocked, clamp, forward, type Solid } from '../engine/math';
import { RoadGraph } from '../world/roadGraph';
import { Vehicle } from '../vehicles/vehicle';
import { Fleet } from './fleet';

export const TRAFFIC_CONFIG = { count: 10, spawnMin: 45, spawnMax: 120, recycleRadius: 155, decisionInterval: .12 };
export interface TrafficAgent {
  car: Vehicle; from: number; to: number; next: number; speed: number; targetSpeed: number;
  cruiseSpeed: number; passOffset: number; stuckTime: number; reverseTime: number; hornCooldown: number;
  decision: number; shove: THREE.Vector3; impactDelay: number;
}

export function aheadSpeed(car: Vehicle, others: Vehicle[], player: THREE.Vector3, playerCar?: Vehicle) {
  const f = forward(car.yaw), r = new THREE.Vector3(-f.z, 0, f.x);
  let speed = Infinity;
  const consider = (p: THREE.Vector3, clearance: number) => {
    const gap = p.clone().sub(car.position); gap.y = 0;
    const along = gap.dot(f), lateral = Math.abs(gap.dot(r));
    if (along > 0 && lateral < clearance) {
      speed = Math.min(speed, Math.sqrt(Math.max(0, 2 * 8.5 * (along - clearance - 1.5))));
    }
  };
  for (const other of others) {
    if (other === car) continue;
    consider(other.position, 2.05);
    // Intersection cross-traffic yield: brake smoothly for moving cars crossing directly ahead.
    const gap = other.position.clone().sub(car.position); gap.y = 0;
    const along = gap.dot(f), lat = gap.dot(r);
    if (along > 2.5 && along < 14 && Math.abs(lat) < 7 && Math.abs(other.speed) > 1.8) {
      const of = forward(other.yaw);
      if (Math.abs(of.dot(f)) < .45) {
        const closing = lat * of.dot(r) < 0;
        if (closing) speed = Math.min(speed, Math.max(0, along * .35 - 1.2));
      }
    }
  }
  if (!playerCar) consider(player, 1.55);
  return speed;
}

export function moveAgent(car: Vehicle, speed: number, dt: number, solids: Solid[], shove?: THREE.Vector3) {
  const f = forward(car.yaw);
  const next = car.position.clone().addScaledVector(f, speed * dt);
  if (shove) next.addScaledVector(shove, dt);
  const clear = [-1.2, 0, 1.2].every(offset =>
    !blocked(next.clone().addScaledVector(f, offset), .78, 1.4, solids));
  if (clear && next.x >= -182 && next.x <= 181 && Math.abs(next.z) <= 239) car.position.copy(next);
  else speed = 0;
  car.speed = speed; car.velocity.copy(f).multiplyScalar(speed);
  if (shove) car.velocity.add(shove);
  car.sync(dt);
  return speed;
}

export class Traffic {
  readonly agents: TrafficAgent[] = [];
  onHonk?: (position: THREE.Vector3, urgent: boolean) => void;
  constructor(private graph: RoadGraph, private fleet: Fleet, private solids: Solid[], private random: () => number) {}
  populate(player: THREE.Vector3, others: Vehicle[]) {
    while (this.agents.length < TRAFFIC_CONFIG.count) {
      let spawn: { from: number; to: number; p: THREE.Vector3; yaw: number } | undefined;
      for (let attempt = 0; attempt < 40; attempt++) {
        const edge = this.graph.edges[Math.floor(this.random() * this.graph.edges.length)];
        const [from, to] = this.random() < .5 ? edge : [edge[1], edge[0]];
        const a = this.graph.nodes[from].position, b = this.graph.nodes[to].position;
        const dir = b.clone().sub(a).normalize();
        const p = a.clone().lerp(b, .12 + this.random() * .76).add(new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(3));
        const distance = p.distanceTo(player);
        if (distance < TRAFFIC_CONFIG.spawnMin || distance > TRAFFIC_CONFIG.spawnMax ||
          others.some(c => c.position.distanceTo(p) < 8) || this.agents.some(c => c.car.position.distanceTo(p) < 8)) continue;
        spawn = { from, to, p, yaw: Math.atan2(dir.x, -dir.z) }; break;
      }
      if (!spawn) break;
      const car = this.fleet.acquire(spawn.p, spawn.yaw);
      if (!car) break;
      car.aiDriver = true;
      const cruiseSpeed = 7.4 + this.random() * 4.1;
      this.agents.push({
        car, from: spawn.from, to: spawn.to,
        next: this.graph.chooseTurn(spawn.from, spawn.to, this.random),
        speed: cruiseSpeed * .75, targetSpeed: cruiseSpeed, cruiseSpeed,
        passOffset: 0, stuckTime: 0, reverseTime: 0, hornCooldown: 0,
        decision: 0, shove: new THREE.Vector3(), impactDelay: 0,
      });
    }
  }
  update(dt: number, player: THREE.Vector3, playerCar: Vehicle | undefined, others: Vehicle[]) {
    for (let i = this.agents.length - 1; i >= 0; i--) {
      const a = this.agents[i];
      if (a.car.position.distanceTo(player) > TRAFFIC_CONFIG.recycleRadius) {
        this.fleet.release(a.car); this.agents.splice(i, 1);
      }
    }
    this.populate(player, others);
    for (const a of this.agents) {
      a.impactDelay = Math.max(0, a.impactDelay - dt);
      a.hornCooldown = Math.max(0, a.hornCooldown - dt);
      a.shove.multiplyScalar(Math.exp(-4 * dt));
      if (a.car.health <= 0) { a.car.steer = approach(a.car.steer, 0, 5, dt); a.car.sync(dt); continue; }

      // Reverse-and-turn unstuck maneuver if wedged against another car or building.
      if (a.reverseTime > 0) {
        a.reverseTime -= dt;
        a.car.steer = approach(a.car.steer, -.85, 9, dt);
        a.car.yaw += dt * .95;
        a.speed = moveAgent(a.car, -2.6, dt, this.solids, a.shove);
        continue;
      }

      let target = this.graph.lanePoint(a.from, a.to, a.next);
      const gap = target.clone().sub(a.car.position); gap.y = 0;
      if (gap.length() < 6.4) {
        a.from = a.to; a.to = a.next; a.next = this.graph.chooseTurn(a.from, a.to, this.random);
        target = this.graph.lanePoint(a.from, a.to, a.next);
        a.passOffset = 0;
      }

      const f = forward(a.car.yaw), r = new THREE.Vector3(-f.z, 0, f.x);
      let desiredOffset = 0;
      let cutOff = false;
      for (const other of others) {
        if (other === a.car) continue;
        const d = other.position.clone().sub(a.car.position); d.y = 0;
        const along = d.dot(f), lat = d.dot(r);
        if (along > 1.5 && along < 12 && Math.abs(lat) < 2.2) {
          // Smoothly weave around slow/parked/wrecked vehicles if left lane looks open.
          if (Math.abs(other.speed) < 2.2 || other.health <= 0) {
            const leftClear = !others.some(o => o !== a.car && o !== other && o.position.distanceTo(a.car.position.clone().addScaledVector(f, 5).addScaledVector(r, -2.5)) < 3.2);
            if (leftClear) desiredOffset = -2.4;
          }
          if (along < 6.5 && other === playerCar && Math.abs(a.speed) > 1.5) cutOff = true;
        }
      }
      if (!playerCar) {
        const pd = player.clone().sub(a.car.position); pd.y = 0;
        if (pd.dot(f) > 1 && pd.dot(f) < 7 && Math.abs(pd.dot(r)) < 1.9 && a.speed > 1.2) cutOff = true;
      }
      if (cutOff && a.hornCooldown <= 0) {
        a.hornCooldown = 4.2 + this.random() * 2;
        this.onHonk?.(a.car.position, true);
      }

      a.passOffset = approach(a.passOffset, desiredOffset, 3.2, dt);
      const steerTarget = target.clone().addScaledVector(r, a.passOffset);
      const aim = steerTarget.sub(a.car.position);
      const desired = Math.atan2(aim.x, -aim.z), turn = angleDelta(a.car.yaw, desired);
      a.car.steer = approach(a.car.steer, clamp(turn * 1.6, -1, 1), 8, dt);
      a.car.yaw += clamp(turn, -dt * 1.65, dt * 1.65);

      a.decision -= dt;
      if (a.decision <= 0) {
        const limit = aheadSpeed(a.car, others, player, playerCar);
        const cornerCap = a.cruiseSpeed - Math.min(6.2, Math.abs(turn) * 4.4);
        a.targetSpeed = Math.max(0, Math.min(cornerCap, limit));
        a.decision = TRAFFIC_CONFIG.decisionInterval;
      }
      a.speed += clamp(a.targetSpeed - a.speed, -dt * 10.5, dt * 4.2);
      a.speed = moveAgent(a.car, Math.max(0, a.speed), dt, this.solids, a.shove);

      if (a.targetSpeed > 2.5 && Math.abs(a.speed) < .35) {
        a.stuckTime += dt;
        if (a.stuckTime > 1.6) { a.stuckTime = 0; a.reverseTime = .75; }
      } else {
        a.stuckTime = Math.max(0, a.stuckTime - dt * .5);
      }
    }
  }
  claim(car: Vehicle) {
    const index = this.agents.findIndex(a => a.car === car);
    if (index < 0) return false;
    this.agents.splice(index, 1); return true;
  }
  impact(car: Vehicle, impulse: THREE.Vector3, damage: number) {
    const a = this.agents.find(a => a.car === car);
    if (!a || a.impactDelay > 0) return;
    a.shove.add(impulse); a.speed *= .55; a.car.damage(damage); a.impactDelay = .7;
    if (a.hornCooldown <= 0 && damage > 0) {
      a.hornCooldown = 4.5;
      this.onHonk?.(a.car.position, true);
    }
  }
}
