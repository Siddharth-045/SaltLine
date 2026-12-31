import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Shared rounded geometry keeps the articulated characters light enough for the crowd.
const sphere = new THREE.SphereGeometry(.5, 12, 9);
const taper = new THREE.CylinderGeometry(.5, .38, 1, 10);
const cap = new THREE.SphereGeometry(.5, 12, 7, 0, Math.PI * 2, 0, Math.PI * .54);
const materials = new Map<number, THREE.MeshStandardMaterial>();
function material(color: number) {
  if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: .8 }));
  return materials.get(color)!;
}
function part(parent: THREE.Group, geometry: THREE.BufferGeometry, size: number[], pos: number[], color: number) {
  const mesh = new THREE.Mesh(geometry, material(color));
  mesh.scale.set(size[0], size[1], size[2]); mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.castShadow = true; parent.add(mesh); return mesh;
}
function oval(parent: THREE.Group, size: number[], pos: number[], color: number) {
  return part(parent, sphere, size, pos, color);
}
function combine(group: THREE.Group) {
  // Merge only direct meshes. Joint groups remain independent for animation.
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const child of [...group.children]) {
    if (child instanceof THREE.Group) { combine(child); continue; }
    if (!(child instanceof THREE.Mesh) || Array.isArray(child.material)) continue;
    child.updateMatrix();
    const geo = child.geometry.clone().applyMatrix4(child.matrix);
    const list = batches.get(child.material) ?? [];
    list.push(geo); batches.set(child.material, list); group.remove(child);
  }
  for (const [mat, geos] of batches) {
    const merged = mergeGeometries(geos);
    geos.forEach(g => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = true; group.add(mesh);
  }
}
export class ActorModel {
  readonly age = 21;
  group = new THREE.Group();
  private legs: THREE.Group[] = [];
  private knees: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private elbows: THREE.Group[] = [];
  private torso = new THREE.Group();
  private head = new THREE.Group();
  constructor(jacket = 0x167e87, accent = 0xf1ae62, skin = 0xb77958) {
    const hero = jacket === 0x167e87;
    const hair = [0x241e20, 0x423029, 0x272529, 0x684635][(jacket + skin) % 4];
    const pants = hero ? 0x354558 : [0x354558, 0x494a51, 0x3b4947][jacket % 3];
    const g = this.group, torso = this.torso;
    torso.position.y = .91; g.add(torso);
    oval(torso, [.43, .22, .27], [0, .045, 0], pants);
    // Layered volumes form the waist, chest and shoulders.
    part(torso, taper, [.39, .23, .26], [0, .19, 0], jacket);
    oval(torso, [.49, .37, .29], [0, .39, 0], jacket);
    oval(torso, [.53, .17, .27], [0, .49, 0], jacket);
    oval(torso, [.37, .065, .27], [0, .10, 0], accent);
    oval(torso, [.24, .12, .23], [0, .55, 0], jacket);
    part(torso, taper, [.17, .15, .17], [0, .62, 0], skin);
    // Jacket zip and pockets face forward.
    oval(torso, [.025, .39, .025], [0, .33, -.145], accent);
    for (const side of [-1, 1]) {
      oval(torso, [.16, .055, .035], [side * .13, .23, -.13], accent);
    }
    if (hero) {
      // A casual collar and swept hair shape the young adult protagonist's silhouette.
      oval(torso, [.29, .12, .28], [0, .55, .025], 0x245f69);
      oval(torso, [.37, .47, .19], [0, .32, .17], 0x253c4a);
      oval(torso, [.29, .26, .10], [0, .26, .255], 0x365364);
      oval(torso, [.24, .043, .04], [0, .37, .30], accent);
      for (const side of [-1, 1]) {
        const strap = oval(torso, [.055, .44, .045], [side * .18, .35, .12], 0x334c59);
        strap.rotation.z = side * .10;
      }
    }
    this.head.position.set(0, .66, 0); torso.add(this.head);
    oval(this.head, [.245, .33, .25], [0, .145, -.008], skin);
    oval(this.head, [.19, .13, .19], [0, .055, -.025], skin);
    for (const side of [-1, 1]) {
      oval(this.head, [.055, .088, .061], [side * .123, .14, 0], skin);
      oval(this.head, [.07, .032, .025], [side * .052, .17, -.119], 0xd3b6a5);
      oval(this.head, [.028, .028, .02], [side * .052, .17, -.133], 0x29272a);
      const brow = oval(this.head, [.085, .022, .024], [side * .053, .206, -.119], hair);
      brow.rotation.z = side * -.08;
    }
    oval(this.head, [.045, .07, .055], [0, .13, -.133], skin);
    oval(this.head, [.073, .014, .017], [0, .079, -.12], 0x83564c);
    part(this.head, cap, [.26, .35, .27], [0, .15, -.005], hair);
    oval(this.head, [.23, .21, .11], [0, .15, .083], hair);
    if (hero) {
      const fringe = oval(this.head, [.21, .09, .16], [.035, .255, -.075], hair);
      fringe.rotation.z = -.22;
    }
    if (!hero && jacket % 3 === 0) oval(this.head, [.17, .20, .16], [0, .12, .15], hair);
    for (const side of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(side * .115, .91, 0); g.add(leg); this.legs.push(leg);
      part(leg, taper, [.205, .43, .23], [0, -.205, 0], pants);
      oval(leg, [.17, .17, .18], [0, -.415, 0], pants);
      const knee = new THREE.Group(); knee.position.y = -.43; leg.add(knee); this.knees.push(knee);
      part(knee, taper, [.17, .39, .18], [0, -.19, 0], pants);
      oval(knee, [.18, .13, .32], [0, -.435, -.067], 0x28333b);
      oval(knee, [.185, .045, .325], [0, -.495, -.067], hero ? accent : 0x777e80);
      const arm = new THREE.Group(); arm.position.set(side * .27, .48, 0); torso.add(arm); this.arms.push(arm);
      oval(arm, [.19, .18, .21], [0, -.025, 0], jacket);
      part(arm, taper, [.17, .31, .19], [0, -.17, 0], jacket);
      const elbow = new THREE.Group(); elbow.position.y = -.32; arm.add(elbow); this.elbows.push(elbow);
      oval(elbow, [.14, .14, .15], [0, 0, 0], jacket);
      part(elbow, taper, [.145, .25, .16], [0, -.12, 0], jacket);
      oval(elbow, [.11, .18, .12], [0, -.285, 0], skin);
    }
    combine(g);
  }
  animate(phase: number, movement: number, aiming = false, crouch = false) {
    const swing = Math.sin(phase) * .65 * movement;
    for (let i = 0; i < 2; i++) {
      const stride = i ? -swing : swing;
      this.legs[i].position.y = crouch ? .77 : .91;
      this.legs[i].rotation.x = stride + (crouch ? .58 : 0);
      this.knees[i].rotation.x = (crouch ? -1.16 : -Math.max(0, -stride) * .55);
      this.arms[i].rotation.x = aiming ? 1.22 : -stride * .8;
      this.arms[i].rotation.z = i ? -.08 : .08;
      this.elbows[i].rotation.x = aiming ? .22 : .16;
    }
    this.torso.position.y = crouch ? .77 : .91;
    this.torso.rotation.z = crouch ? .1 : 0;
    this.head.rotation.y = Math.sin(phase * .23) * .025 * movement;
  }
}
