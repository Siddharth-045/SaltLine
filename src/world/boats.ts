import * as THREE from 'three';
import { clamp, forward, right } from '../engine/math';
import { Coast, SEA_LEVEL } from './coast';

const hullMat = new THREE.MeshStandardMaterial({ color: 0xe5ddd0, roughness: .42, metalness: .12, side: THREE.DoubleSide });
const trimMat = new THREE.MeshStandardMaterial({ color: 0x237c85, roughness: .35, metalness: .25 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x24485a, roughness: .22, metalness: .4 });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x99714e, roughness: .78 });
const railMat = new THREE.MeshStandardMaterial({ color: 0xb7c3c3, roughness: .3, metalness: .7 });
const box = new THREE.BoxGeometry(1, 1, 1);
function panel(parent: THREE.Group, size: number[], pos: number[], material: THREE.Material) {
  const mesh = new THREE.Mesh(box, material); mesh.scale.set(size[0], size[1], size[2]);
  mesh.position.set(pos[0], pos[1], pos[2]); mesh.castShadow = true; parent.add(mesh); return mesh;
}
function hullGeometry() {
  const sections = [[-3.6, .025], [-2.8, .68], [-1.3, 1.15], [.7, 1.24], [2.7, 1.08]];
  const v: number[] = [], ix: number[] = [];
  for (const [z, w] of sections) {
    v.push(-w, .65, z, -w * .86, .04, z, 0, -.47, z, w * .86, .04, z, w, .65, z);
  }
  for (let i = 0; i < sections.length - 1; i++) for (let j = 0; j < 4; j++) {
    const a = i * 5 + j, b = a + 5; ix.push(a, b, a + 1, a + 1, b, b + 1);
  }
  ix.push(20, 21, 22, 20, 22, 23, 20, 23, 24);
  for (let i = 0; i < sections.length - 1; i++) {
    const a = i * 5, b = a + 5; ix.push(a, a + 4, b, a + 4, b + 4, b);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(ix); g.computeVertexNormals(); return g;
}
const hull = hullGeometry();
function tube(parent: THREE.Group, points: THREE.Vector3[], radius: number, mat: THREE.Material) {
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 20, radius, 5, false);
  const m = new THREE.Mesh(g, mat); parent.add(m);
}
export class Boat {
  readonly group = new THREE.Group();
  readonly visual = new THREE.Group();
  readonly position = new THREE.Vector3();
  yaw = 0;
  speed = 0;
  occupied = false;
  private wake: THREE.Mesh;
  private bob = 0;
  constructor(scene: THREE.Scene, x: number, z: number, yaw: number) {
    this.position.set(x, 0, z); this.yaw = yaw;
    scene.add(this.group); this.group.add(this.visual);
    const body = new THREE.Mesh(hull, hullMat); body.castShadow = true; this.visual.add(body);
    panel(this.visual, [1.75, .08, 2.0], [0, .69, 1.4], woodMat);
    panel(this.visual, [1.65, .55, 2.1], [0, .91, -.45], hullMat);
    const screen = panel(this.visual, [1.53, .65, 1.55], [0, 1.45, -.5], glassMat);
    screen.rotation.x = -.12;
    panel(this.visual, [1.83, .12, 1.83], [0, 1.82, -.49], hullMat);
    panel(this.visual, [1.68, .09, .08], [0, 1.22, -1.46], trimMat);
    panel(this.visual, [.045, .62, .045], [0, 2.14, -.3], railMat);
    for (const side of [-1, 1]) {
      tube(this.visual, [new THREE.Vector3(side * .08, .48, -3.48), new THREE.Vector3(side * .8, .48, -2.65),
        new THREE.Vector3(side * 1.21, .48, -.5), new THREE.Vector3(side * 1.09, .48, 2.65)], .055, trimMat);
      tube(this.visual, [new THREE.Vector3(side * .1, 1.02, -3.4), new THREE.Vector3(side * .83, 1.06, -2.55),
        new THREE.Vector3(side * 1.08, 1.06, -1.6)], .027, railMat);
      for (const z of [-2.55, -1.6]) panel(this.visual, [.04, .42, .04], [side * (z < -2 ? .83 : 1.08), .84, z], railMat);
    }
    const nav = new THREE.Mesh(new THREE.SphereGeometry(.08, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0x98f2d3, emissive: 0x40b997, emissiveIntensity: 1.5 }));
    nav.position.set(0, 2.46, -.3); this.visual.add(nav);
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute([
      -.9, 0, 2.6, -.2, 0, 2.6, -2.7, 0, 8, -.2, 0, 2.6, -1.8, 0, 7.2, -2.7, 0, 8,
      .9, 0, 2.6, 2.7, 0, 8, .2, 0, 2.6, .2, 0, 2.6, 2.7, 0, 8, 1.8, 0, 7.2
    ], 3));
    wg.computeVertexNormals();
    this.wake = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: 0xc9ece5, transparent: true,
      opacity: .45, depthWrite: false, side: THREE.DoubleSide }));
    this.group.add(this.wake); this.sync(0);
  }
  drive(dt: number, throttle: number, steer: number, coast: Coast) {
    this.speed += throttle * dt * 4.5;
    this.speed *= Math.exp(-.36 * dt);
    this.speed = clamp(this.speed, -3.5, 14);
    const yaw = this.yaw + steer * clamp(this.speed * .085, -1.1, 1.1) * dt;
    const f = forward(yaw), r = right(yaw);
    const next = this.position.clone().addScaledVector(f, this.speed * dt);
    const clear = [-2.8, 0, 2.2].every(z => [-.95, .95].every(x => {
      const p = next.clone().addScaledVector(f, z).addScaledVector(r, x);
      return coast.canNavigate(p.x, p.z);
    }));
    if (clear) { this.yaw = yaw; this.position.copy(next); }
    else { this.speed *= -.18; }
  }
  sync(dt: number) {
    this.bob += dt;
    this.group.position.set(this.position.x, SEA_LEVEL + Math.sin(this.bob * 1.7 + this.position.x * .05) * .035, this.position.z);
    this.group.rotation.y = -this.yaw;
    this.visual.rotation.z = Math.sin(this.bob * 1.3) * .025;
    this.visual.rotation.x = Math.cos(this.bob * 1.5) * .018;
    this.wake.position.y = .14; this.wake.visible = Math.abs(this.speed) > 1.5;
    this.wake.scale.set(1, 1, Math.min(1.5, Math.abs(this.speed) / 8));
  }
}
export class Boats {
  readonly boats: Boat[];
  constructor(scene: THREE.Scene) {
    this.boats = [
      new Boat(scene, -218, 20, -Math.PI / 2),
      new Boat(scene, -235, -65, .2),
      new Boat(scene, -465, 72, Math.PI / 3)
    ];
  }
  nearest(position: THREE.Vector3) {
    let result: Boat | undefined, distance = 7.5;
    for (const boat of this.boats) {
      const d = Math.hypot(boat.position.x - position.x, boat.position.z - position.z);
      if (d < distance) { result = boat; distance = d; }
    }
    return result;
  }
  update(dt: number) { this.boats.forEach(b => b.sync(dt)); }
}
