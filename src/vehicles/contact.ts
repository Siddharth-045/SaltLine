import * as THREE from 'three';
import { forward, right, type Solid, blocked } from '../engine/math';
import type { Vehicle } from './vehicle';

export const CAR_HALF_WIDTH = .94;
export const CAR_HALF_LENGTH = 2.13;
export interface Contact { normal: THREE.Vector3; depth: number; point: THREE.Vector3 }

// Separating axes of the two oriented chassis, in the horizontal plane.
export function carContact(a: Pick<Vehicle, 'position' | 'yaw'>, b: Pick<Vehicle, 'position' | 'yaw'>): Contact | undefined {
  if (Math.abs(a.position.y - b.position.y) > 1.5) return;
  const delta = a.position.clone().sub(b.position); delta.y = 0;
  if (delta.lengthSq() > 26) return;
  const af = forward(a.yaw), ar = right(a.yaw), bf = forward(b.yaw), br = right(b.yaw);
  const extent = (axis: THREE.Vector3, f: THREE.Vector3, r: THREE.Vector3) =>
    Math.abs(axis.dot(f)) * CAR_HALF_LENGTH + Math.abs(axis.dot(r)) * CAR_HALF_WIDTH;
  let depth = Infinity, normal = new THREE.Vector3();
  for (const axis of [af, ar, bf, br]) {
    const overlap = extent(axis, af, ar) + extent(axis, bf, br) - Math.abs(delta.dot(axis));
    if (overlap <= 0) return;
    if (overlap < depth) { depth = overlap; normal.copy(axis).multiplyScalar(delta.dot(axis) < 0 ? -1 : 1); }
  }
  return { normal, depth, point: a.position.clone().lerp(b.position, .5) };
}

// Closest point on the oriented chassis to the pedestrian's horizontal capsule.
export function personContact(car: Pick<Vehicle, 'position' | 'yaw'>, person: THREE.Vector3, radius = .34): Contact | undefined {
  if (person.y > car.position.y + 1.5 || person.y + 1.8 < car.position.y + .15) return;
  const f = forward(car.yaw), r = right(car.yaw), d = person.clone().sub(car.position); d.y = 0;
  const x = d.dot(r), z = d.dot(f);
  const cx = THREE.MathUtils.clamp(x, -CAR_HALF_WIDTH, CAR_HALF_WIDTH);
  const cz = THREE.MathUtils.clamp(z, -CAR_HALF_LENGTH, CAR_HALF_LENGTH);
  const normal = r.clone().multiplyScalar(x - cx).addScaledVector(f, z - cz);
  const distance = normal.length();
  let depth: number;
  if (distance > 0) { if (distance >= radius) return; normal.divideScalar(distance); depth = radius - distance; }
  else {
    const side = CAR_HALF_WIDTH - Math.abs(x), end = CAR_HALF_LENGTH - Math.abs(z);
    if (side < end) { normal.copy(r).multiplyScalar(x < 0 ? -1 : 1); depth = radius + side; }
    else { normal.copy(f).multiplyScalar(z < 0 ? -1 : 1); depth = radius + end; }
  }
  return { normal, depth, point: person.clone() };
}

// Move in small axis steps so contact correction cannot push a chassis into a building.
export function displaceCar(car: Vehicle, displacement: THREE.Vector3, solids: Solid[]) {
  const f = forward(car.yaw);
  for (const axis of ['x', 'z'] as const) {
    const next = car.position.clone(); next[axis] += displacement[axis];
    if (next.x < -182 || next.x > 181 || Math.abs(next.z) > 239) continue;
    if ([-1.25, 0, 1.25].every(o => !blocked(next.clone().addScaledVector(f, o), .82, 1.4, solids))) car.position[axis] = next[axis];
  }
}

export function solveCarContact(a: Vehicle, b: Vehicle, solids: Solid[]) {
  const contact = carContact(a, b); if (!contact) return 0;
  const { normal, depth } = contact;
  const relative = a.velocity.clone().sub(b.velocity).dot(normal);
  // Equal mass, low restitution. Tangential friction damps scraping along a side.
  const impulse = relative < 0 ? -(1 + .12) * relative / 2 : 0;
  if (impulse > 0) {
    a.velocity.addScaledVector(normal, impulse); b.velocity.addScaledVector(normal, -impulse);
    const tangent = a.velocity.clone().sub(b.velocity); tangent.y = 0;
    tangent.addScaledVector(normal, -tangent.dot(normal));
    if (tangent.lengthSq() > 1e-6) {
      tangent.normalize(); const friction = Math.min(impulse * .28, Math.abs(a.velocity.clone().sub(b.velocity).dot(tangent)) / 2);
      a.velocity.addScaledVector(tangent, -friction); b.velocity.addScaledVector(tangent, friction);
    }
  }
  const correction = Math.max(0, depth - .008) * .52;
  displaceCar(a, normal.clone().multiplyScalar(correction), solids);
  displaceCar(b, normal.clone().multiplyScalar(-correction), solids);
  a.sync(0); b.sync(0);
  return Math.max(0, -relative);
}
