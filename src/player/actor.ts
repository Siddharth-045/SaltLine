import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Shared rounded geometry keeps the articulated characters light enough for the crowd.
const sphere = new THREE.SphereGeometry(.5, 12, 9);
const taper = new THREE.CylinderGeometry(.5, .38, 1, 10);
const cap = new THREE.SphereGeometry(.5, 12, 7, 0, Math.PI * 2, 0, Math.PI * .54);
const emitterBodyGeo = new THREE.BoxGeometry(.09, .11, .34);
const emitterRingGeo = new THREE.TorusGeometry(.055, .012, 6, 14);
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

export interface ActorPose {
  dt?: number;
  time?: number;
  sprint?: boolean;
  airborne?: boolean;
  vertical?: number;
  land?: number;
  recoil?: number;
  reload?: number;
  interact?: number;
  rest?: number;
  hurt?: number;
  talk?: number;
  wave?: number;
  bank?: number;
  pulseColor?: number;
}

const damp = THREE.MathUtils.damp;

export class ActorModel {
  readonly age = 21;
  group = new THREE.Group();
  private legs: THREE.Group[] = [];
  private knees: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private elbows: THREE.Group[] = [];
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private emitter = new THREE.Group();
  private emitterMat?: THREE.MeshStandardMaterial;
  private initialized = false;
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
    if (hero) {
      // Attach compact sci-fi pulse emitter to the right hand after combining static meshes.
      this.emitterMat = new THREE.MeshStandardMaterial({ color: 0x6cf2e8, emissive: 0x3ed9cf, emissiveIntensity: 2.2, roughness: .25 });
      const body = new THREE.Mesh(emitterBodyGeo, material(0x263845));
      body.position.set(0, -.32, -.12);
      const ring = new THREE.Mesh(emitterRingGeo, this.emitterMat);
      ring.position.set(0, -.32, -.29);
      this.emitter.add(body, ring);
      this.emitter.visible = false;
      this.elbows[1].add(this.emitter);
    }
  }
  getEmitterWorldPosition(target: THREE.Vector3) {
    if (!this.emitter.visible) return undefined;
    return this.emitter.getWorldPosition(target);
  }
  animate(phase: number, movement: number, aiming = false, crouch = false, pose?: ActorPose) {
    const dt = Math.min(.1, pose?.dt ?? (1 / 60));
    const t = pose?.time ?? phase;
    const sprint = !!pose?.sprint;
    const airborne = !!pose?.airborne;
    const vertical = pose?.vertical ?? 0;
    const land = pose?.land ?? 0;
    const recoil = pose?.recoil ?? 0;
    const reload = pose?.reload ?? 0;
    const interact = pose?.interact ?? 0;
    const rest = pose?.rest ?? 0;
    const hurt = pose?.hurt ?? 0;
    const talk = pose?.talk ?? 0;
    const wave = pose?.wave ?? 0;
    const bank = pose?.bank ?? 0;

    // Show & tint the hand pulse emitter during combat/reload actions.
    if (this.emitterMat) {
      this.emitter.visible = aiming || recoil > .02 || reload > .02;
      if (pose?.pulseColor !== undefined) {
        this.emitterMat.color.setHex(pose.pulseColor);
        this.emitterMat.emissive.setHex(pose.pulseColor);
      }
      this.emitterMat.emissiveIntensity = 1.6 + recoil * 5.0;
    }

    const moveAmt = Math.min(1.25, Math.max(0, movement));
    const swing = Math.sin(phase) * (sprint ? .95 : .66) * moveAmt;
    const bob = airborne ? 0 : Math.abs(Math.sin(phase)) * (sprint ? .068 : .034) * Math.min(1, moveAmt);
    const breath = Math.sin(t * 2.1) * .014;
    const landDip = Math.sin(land * Math.PI) * .16;
    const baseHipY = (crouch ? .75 : .91) + bob - landDip - rest * .12;

    let torsoRx = 0, torsoRy = 0, torsoRz = 0;
    let headRx = 0, headRy = 0, headRz = 0;

    if (airborne) {
      torsoRx = vertical > 0 ? .18 : -.12;
      headRx = vertical > 0 ? -.12 : .1;
    } else if (sprint) {
      torsoRx = .24;
      torsoRy = -Math.sin(phase) * .11;
      torsoRz = -bank * .18;
      headRx = -.14;
    } else if (moveAmt > .08) {
      torsoRx = .06 * moveAmt;
      torsoRy = -Math.sin(phase) * .07 * moveAmt;
      torsoRz = Math.sin(phase) * .025 * moveAmt - bank * .08;
      headRy = Math.sin(phase) * .04 * moveAmt;
    } else {
      // Subtle living idle sway.
      torsoRx = breath * .6;
      torsoRz = Math.sin(t * .9) * .016;
      headRy = Math.sin(t * .55) * .09;
      headRx = Math.sin(t * 1.1) * .025;
    }

    if (crouch) { torsoRx += .28; torsoRz += .06; headRx -= .18; }
    if (aiming) { torsoRy += .16; torsoRx += .05; headRy -= .16; headRz += .04; }
    if (recoil > .01) { torsoRx -= recoil * .22; headRx -= recoil * .12; }
    if (reload > .01) {
      const rArc = Math.sin(reload * Math.PI);
      torsoRx += rArc * .14; torsoRy += rArc * .12; headRx += rArc * .26; headRy -= rArc * .1;
    }
    if (interact > .01) {
      const iArc = Math.sin(interact * Math.PI);
      torsoRx += iArc * .22; headRx += iArc * .16;
    }
    if (rest > .01) {
      const rArc = Math.sin(rest * Math.PI);
      torsoRx -= rArc * .18; headRx -= rArc * .16;
    }
    if (hurt > .01) {
      torsoRx -= hurt * .36; torsoRz += Math.sin(hurt * 14) * hurt * .16; headRx -= hurt * .25;
    }
    if (talk > .01) {
      torsoRy += Math.sin(t * 2.4) * .07 * talk;
      headRx += Math.sin(t * 3.8) * .08 * talk;
      headRy += Math.cos(t * 1.9) * .12 * talk;
    }

    const blend = this.initialized ? 14 : 999;
    this.initialized = true;

    this.torso.position.y = damp(this.torso.position.y, baseHipY + breath * .5, blend, dt);
    this.torso.rotation.x = damp(this.torso.rotation.x, torsoRx, blend, dt);
    this.torso.rotation.y = damp(this.torso.rotation.y, torsoRy, blend, dt);
    this.torso.rotation.z = damp(this.torso.rotation.z, torsoRz, blend, dt);
    this.head.rotation.x = damp(this.head.rotation.x, headRx, blend, dt);
    this.head.rotation.y = damp(this.head.rotation.y, headRy, blend, dt);
    this.head.rotation.z = damp(this.head.rotation.z, headRz, blend, dt);

    for (let i = 0; i < 2; i++) {
      const isRight = i === 1;
      const side = isRight ? 1 : -1;
      let legX = i ? -swing : swing;
      let kneeX = -Math.max(0, -legX) * (sprint ? .95 : .58);
      let hipY = crouch ? .75 : .91;

      if (airborne) {
        if (vertical > 0) {
          legX = isRight ? .52 : -.24;
          kneeX = isRight ? -.92 : -.46;
        } else {
          legX = isRight ? -.14 : .18;
          kneeX = isRight ? -.32 : -.48;
        }
      } else if (crouch) {
        legX = legX * .4 + .6;
        kneeX = -1.16 - landDip * 1.5;
      } else if (land > .02) {
        const sq = Math.sin(land * Math.PI);
        legX += sq * .35;
        kneeX -= sq * .72;
        hipY -= sq * .14;
      }

      this.legs[i].position.y = damp(this.legs[i].position.y, hipY, blend, dt);
      this.legs[i].rotation.x = damp(this.legs[i].rotation.x, legX, blend, dt);
      this.knees[i].rotation.x = damp(this.knees[i].rotation.x, kneeX, blend, dt);

      let armX = -legX * (sprint ? .95 : .72) + Math.sin(t * 2.1 + i * Math.PI) * .025;
      let armZ = side * (.08 + (moveAmt < .08 ? .02 : 0));
      let elbowX = sprint ? .88 : .18 + Math.max(0, armX) * .35;

      if (airborne) {
        armX = vertical > 0 ? .65 + side * .12 : -.25;
        armZ = side * (vertical > 0 ? .26 : .48);
        elbowX = vertical > 0 ? .45 : .3;
      } else if (land > .02) {
        armZ = side * (.22 + Math.sin(land * Math.PI) * .25);
      }

      if (aiming) {
        armX = isRight ? 1.42 : 1.18;
        armZ = isRight ? .02 : -.26;
        elbowX = isRight ? .12 : .55;
      }
      if (recoil > .01 && isRight) {
        armX += recoil * .32;
        elbowX += recoil * .35;
      }
      if (reload > .01) {
        const rArc = Math.sin(reload * Math.PI);
        const snap = reload > .45 && reload < .7 ? Math.sin(((reload - .45) / .25) * Math.PI) : 0;
        if (isRight) {
          armX = .95 + rArc * .1;
          armZ = -.08;
          elbowX = .65 - snap * .18;
        } else {
          armX = .65 + rArc * .52;
          armZ = -.28 - snap * .18;
          elbowX = .85 + rArc * .32;
        }
      }
      if (interact > .01 && isRight) {
        const iArc = Math.sin(interact * Math.PI);
        armX = iArc * 1.18;
        elbowX = .25 + Math.sin(interact * Math.PI * 3) * .12 * iArc;
        armZ = -.08 * iArc;
      }
      if (rest > .01) {
        const rArc = Math.sin(rest * Math.PI);
        armX = rArc * 2.15;
        armZ = side * (.15 + rArc * .28);
        elbowX = .4 * rArc;
      }
      if (hurt > .01) {
        armX -= hurt * .75;
        armZ = side * (.24 + hurt * .45);
        elbowX = .65 * hurt;
      }
      if (talk > .01) {
        armX = (isRight ? .58 : .42) * talk + Math.sin(t * 4.2 + i * 2) * .24 * talk;
        armZ = side * (.14 + Math.cos(t * 2.6 + i) * .08 * talk);
        elbowX = .88 * talk + Math.sin(t * 4.2) * .18 * talk;
      }
      if (wave > .01 && isRight) {
        armX = 2.1 * wave;
        armZ = (.35 + Math.sin(t * 9.5) * .32) * wave;
        elbowX = .45 * wave;
      }

      this.arms[i].rotation.x = damp(this.arms[i].rotation.x, armX, blend, dt);
      this.arms[i].rotation.z = damp(this.arms[i].rotation.z, armZ, blend, dt);
      this.elbows[i].rotation.x = damp(this.elbows[i].rotation.x, elbowX, blend, dt);
    }
  }
}
