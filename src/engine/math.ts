import * as THREE from 'three';

export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export const approach = (a: number, b: number, rate: number, dt: number) =>
  THREE.MathUtils.lerp(a, b, 1 - Math.exp(-rate * dt));
export const forward = (yaw: number) => new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
export const right = (yaw: number) => new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
export const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export interface Solid { box: THREE.Box3; kind: 'building' | 'prop' }
export function blocked(position: THREE.Vector3, radius: number, height: number, solids: Solid[]) {
  const box = new THREE.Box3(
    new THREE.Vector3(position.x - radius, position.y + 0.08, position.z - radius),
    new THREE.Vector3(position.x + radius, position.y + height, position.z + radius)
  );
  return solids.some(s => s.box.intersectsBox(box));
}
export function moveBody(position: THREE.Vector3, dx: number, dz: number, radius: number, height: number, solids: Solid[]) {
  const next = position.clone();
  next.x += dx;
  if (!blocked(next, radius, height, solids)) position.x = next.x;
  next.copy(position);
  next.z += dz;
  if (!blocked(next, radius, height, solids)) position.z = next.z;
}
export function raySolidDistance(origin: THREE.Vector3, direction: THREE.Vector3, solids: Solid[], max: number) {
  const ray = new THREE.Ray(origin, direction);
  const hit = new THREE.Vector3();
  let distance = max;
  for (const solid of solids) {
    if (ray.intersectBox(solid.box, hit)) distance = Math.min(distance, origin.distanceTo(hit));
  }
  return distance;
}
