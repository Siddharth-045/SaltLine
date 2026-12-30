import * as THREE from 'three';

const cube = new THREE.BoxGeometry(1, 1, 1);
const materials = new Map<number, THREE.MeshStandardMaterial>();
function material(color: number) {
  if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: .73 }));
  return materials.get(color)!;
}
function part(parent: THREE.Object3D, size: number[], pos: number[], color: number) {
  const mesh = new THREE.Mesh(cube, material(color));
  mesh.scale.set(size[0], size[1], size[2]); mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.castShadow = true; parent.add(mesh); return mesh;
}
export class ActorModel {
  group = new THREE.Group();
  private legs: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private torso = new THREE.Group();
  constructor(jacket = 0x167e87, accent = 0xf1ae62, skin = 0xb77958) {
    const g = this.group;
    this.torso.position.y = .89; g.add(this.torso);
    part(this.torso, [.47, .56, .27], [0, .29, 0], jacket);
    part(this.torso, [.48, .11, .28], [0, .04, 0], 0x26323d);
    part(this.torso, [.35, .39, .14], [0, .28, .18], 0x253c4a);
    part(this.torso, [.27, .045, .025], [0, .39, .26], accent);
    part(this.torso, [.43, .055, .29], [0, .49, 0], accent);
    part(this.torso, [.17, .12, .17], [0, .6, 0], skin);
    part(this.torso, [.28, .3, .27], [0, .78, -.015], skin);
    part(this.torso, [.3, .13, .29], [0, .91, 0], 0x26303a);
    part(this.torso, [.29, .085, .045], [0, .79, -.16], 0x244452);
    for (const side of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(side * .13, .9, 0); g.add(leg); this.legs.push(leg);
      part(leg, [.19, .43, .22], [0, -.21, 0], 0x354558);
      part(leg, [.17, .38, .19], [0, -.61, .015], 0x283849);
      part(leg, [.19, .13, .34], [0, -.83, -.06], 0x29313b);
      part(leg, [.19, .035, .33], [0, -.89, -.06], accent);
      const arm = new THREE.Group(); arm.position.set(side * .31, .49, 0); this.torso.add(arm); this.arms.push(arm);
      part(arm, [.18, .34, .23], [0, -.15, 0], jacket);
      part(arm, [.16, .26, .19], [0, -.43, 0], jacket);
      part(arm, [.14, .16, .16], [0, -.61, 0], skin);
    }
  }
  animate(phase: number, movement: number, aiming = false, crouch = false) {
    const swing = Math.sin(phase) * .72 * movement;
    this.legs[0].rotation.x = swing; this.legs[1].rotation.x = -swing;
    this.arms[0].rotation.x = aiming ? 1.18 : -swing * .75;
    this.arms[1].rotation.x = aiming ? 1.35 : swing * .75;
    this.torso.rotation.z = crouch ? .13 : 0;
    this.torso.position.y = crouch ? .76 : .89;
    this.group.scale.y = crouch ? .92 : 1;
  }
}
