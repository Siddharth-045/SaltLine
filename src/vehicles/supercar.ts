import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const sphere = new THREE.SphereGeometry(1, 12, 8);
const tire = new THREE.CylinderGeometry(.37, .37, .24, 24);
const rim = new THREE.CylinderGeometry(.255, .255, .245, 20);
const disc = new THREE.CylinderGeometry(.19, .19, .25, 20);
const ring = new THREE.TorusGeometry(.257, .022, 6, 24);
const dark = new THREE.MeshStandardMaterial({ color: 0x172027, roughness: .65, side: THREE.DoubleSide });
const rubber = new THREE.MeshStandardMaterial({ color: 0x11151a, roughness: .92 });
const alloy = new THREE.MeshStandardMaterial({ color: 0x9da9b3, metalness: .8, roughness: .26 });
const brake = new THREE.MeshStandardMaterial({ color: 0xa65b37, metalness: .55 });
const trim = new THREE.MeshStandardMaterial({ color: 0x34383e, metalness: .55, roughness: .45, side: THREE.DoubleSide });
const glass = new THREE.MeshPhysicalMaterial({ color: 0x93c6d5, transparent: true, opacity: .26,
  roughness: .12, metalness: .12, side: THREE.DoubleSide, depthWrite: false });
const light = new THREE.MeshStandardMaterial({ color: 0xd4edff, emissive: 0x8adfff, emissiveIntensity: 2, side: THREE.DoubleSide });
const tail = new THREE.MeshStandardMaterial({ color: 0xff395b, emissive: 0xff1738, emissiveIntensity: 1.8, side: THREE.DoubleSide });
const paints = new Map<number, THREE.MeshPhysicalMaterial>();
const bodies = new Map<string, THREE.Group>();
const wheelTemplates = new Map<number, THREE.Group>();
function paintFor(color: number) {
  let paint = paints.get(color);
  if (!paint) {
    paint = new THREE.MeshPhysicalMaterial({ color, metalness: .48, roughness: .27, clearcoat: .8,
      clearcoatRoughness: .2, side: THREE.DoubleSide });
    paints.set(color, paint);
  }
  return paint;
}

function surface(points: number[][], indices?: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  const ix = indices ?? Array.from({ length: points.length - 2 }, (_, i) => [0, i + 1, i + 2]).flat();
  g.setIndex(ix); g.computeVertexNormals(); return g;
}

// Batch static panels by material to keep the traffic fleet inexpensive to draw.
class Parts {
  private batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geometry: THREE.BufferGeometry, material: THREE.Material, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0]) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const key of Object.keys(g.attributes)) if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));
    g.applyMatrix4(matrix);
    const batch = this.batches.get(material) ?? []; batch.push(g); this.batches.set(material, batch);
  }
  box(mat: THREE.Material, pos: number[], size: number[], rot = [0, 0, 0]) { this.add(box, mat, pos, size, rot); }
  panel(mat: THREE.Material, points: number[][], indices?: number[]) { this.add(surface(points, indices), mat); }
  curved(mat: THREE.Material, corners: number[][], bow: number[]) {
    const [a,b,c,d] = corners.map(p => new THREE.Vector3(...p));
    const bulge = new THREE.Vector3(...bow), points: number[][] = [], indices: number[] = [];
    const n = 6;
    for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) {
      const u = x / n, v = y / n;
      points.push(a.clone().lerp(b,u).lerp(d.clone().lerp(c,u),v)
        .addScaledVector(bulge, Math.sin(Math.PI*u) * Math.sin(Math.PI*v)).toArray());
      if (x < n && y < n) { const i = y*(n+1)+x; indices.push(i,i+1,i+n+2,i,i+n+2,i+n+1); }
    }
    this.panel(mat, points, indices);
  }
  beam(mat: THREE.Material, a: number[], b: number[], width: number) {
    const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p);
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    this.box(mat, p.lerp(q, .5).toArray(), [width, d.length(), width], [e.x, e.y, e.z]);
  }
  finish(parent: THREE.Object3D) {
    for (const [mat, geometries] of this.batches) {
      const g = mergeGeometries(geometries)!; const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = mat !== glass; mesh.receiveShadow = mat !== glass;
      if (mat === glass) mesh.renderOrder = 2;
      parent.add(mesh); geometries.forEach(part => part.dispose());
    }
  }
}

// Low nose, raised wheel shoulders, tapered tail and an open passenger compartment.
export function buildSupercar(parent: THREE.Group, color: number, police: boolean) {
  const key = `${color}:${police}`;
  let body = bodies.get(key);
  if (!body) {
  body = new THREE.Group();
  const p = new Parts(), paint = paintFor(color);
  const sections = [
    [-2.2, .72, .40, .57, .60], [-1.88, .93, .35, .79, .72], [-1.35, .98, .34, .89, .76],
    [-.7, .88, .34, .79, .74], [.48, .88, .34, .78, .73], [1.35, .99, .34, .90, .78],
    [1.9, .93, .36, .79, .72], [2.18, .78, .39, .68, .66]
  ];
  const points: number[][] = [];
  const sample = (z: number, column: number) => {
    let i = 0; while (i < sections.length - 2 && z > sections[i + 1][0]) i++;
    const a = sections[i], b = sections[i + 1], prev = sections[Math.max(0, i - 1)], next = sections[Math.min(sections.length - 1, i + 2)];
    const t = (z - a[0]) / (b[0] - a[0]), span = b[0] - a[0];
    const m0 = (b[column] - prev[column]) / (b[0] - prev[0]) * span;
    const m1 = (next[column] - a[column]) / (next[0] - a[0]) * span;
    return (2*t**3-3*t**2+1)*a[column] + (t**3-2*t**2+t)*m0 + (-2*t**3+3*t**2)*b[column] + (t**3-t**2)*m1;
  };
  const rows = 48, ringSize = 13;
  for (let i = 0; i <= rows; i++) {
    const z = -2.2 + 4.38 * i / rows, w = sample(z, 1), bottom = sample(z, 2), shoulder = sample(z, 3), top = sample(z, 4);
    const wheelDistance = Math.min(Math.abs(z + 1.35), Math.abs(z - 1.35));
    const arch = wheelDistance < .43 ? Math.max(bottom, .37 + Math.sqrt(.43**2 - wheelDistance**2)) : bottom;
    const side = Math.max(arch + .008, shoulder - .12);
    points.push([-w*.76,bottom,z],[-w*.99,arch,z],[-w,side,z],[-w*.91,shoulder,z],[-w*.63,top+.025,z],
      [-w*.28,top+.012,z],[0,top,z],[w*.28,top+.012,z],[w*.63,top+.025,z],[w*.91,shoulder,z],
      [w,side,z],[w*.99,arch,z],[w*.76,bottom,z]);
  }
  const ix: number[] = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < ringSize; j++) {
    const a = i * ringSize + j, b = i * ringSize + (j + 1) % ringSize;
    ix.push(a, b, b + ringSize, a, b + ringSize, a + ringSize);
  }
  for (let j = 1; j < ringSize - 1; j++) {
    const end = rows * ringSize; ix.push(0, j + 1, j, end, end + j, end + j + 1);
  }
  p.panel(paint, points, ix);
  p.box(dark, [0, .33, 0], [1.55, .10, 3.95]);
  // Splitter and angular front intakes.
  p.panel(trim, [[-.94,.365,-2.02],[-.75,.365,-2.29],[0,.365,-2.34],[.75,.365,-2.29],[.94,.365,-2.02],[0,.365,-1.98]]);
  p.box(trim, [0,.35,-2.16], [1.48,.04,.27]);
  p.panel(dark, [[-.57,.43,-2.217],[.57,.43,-2.217],[.46,.59,-2.217],[-.46,.59,-2.217]]);
  for (const s of [-1, 1]) {
    p.panel(dark, [[s*.58,.42,-2.21],[s*.88,.43,-2.0],[s*.82,.67,-2.0],[s*.62,.59,-2.21]]);
    p.panel(light, [[s*.39,.65,-2.12],[s*.76,.77,-1.94],[s*.83,.82,-1.78],[s*.49,.735,-1.94]]);
    p.panel(dark, [[s*.89,.48,-.42],[s*.96,.52,.78],[s*.94,.79,1.04],[s*.89,.72,-.12]]);
    for (let i = 0; i < 3; i++) p.box(trim, [s*(.913+i*.012), .61, .14+i*.19], [.018,.16,.035], [-.35,0,0]);
    p.box(trim, [s*.91,.36,0], [.12,.07,3.4]);
    p.panel(dark, [[s*.19,.77,-1.85],[s*.39,.77,-1.85],[s*.46,.82,-1.03],[s*.23,.82,-1.03]]);
    p.panel(tail, [[s*.12,.65,2.19],[s*.71,.66,2.19],[s*.76,.73,2.12],[s*.14,.72,2.16]]);
    p.box(paint, [s*.92,1.01,-.62], [.23,.12,.29]);
    p.box(trim, [s*.82,.93,-.62], [.18,.055,.07]);
  }
  p.box(trim, [0,.40,2.15], [1.55,.13,.16]);
  p.panel(dark, [[-.62,.49,2.19],[.62,.49,2.19],[.52,.63,2.19],[-.52,.63,2.19]]);
  // Glass is separate from the roof and pillars, so seats and the cabin remain visible.
  const fl = [-.78,.81,-1.13], fr = [.78,.81,-1.13], tl = [-.58,1.39,-.43], tr = [.58,1.39,-.43];
  const bl = [-.60,1.37,.50], br = [.60,1.37,.50], rl = [-.79,.83,1.18], rr = [.79,.83,1.18];
  p.curved(glass, [fl,fr,tr,tl], [0,.025,-.055]); p.curved(glass, [tl,bl,rl,fl], [-.035,0,0]);
  p.curved(glass, [fr,rr,br,tr], [.035,0,0]); p.curved(glass, [bl,br,rr,rl], [0,.02,.04]);
  p.curved(paint, [tl,tr,br,bl], [0,.045,0]);
  for (const [a,b] of [[fl,tl],[fr,tr],[tl,bl],[tr,br],[bl,rl],[br,rr]] as number[][][]) p.beam(paint,a,b,.065);
  p.beam(trim, fl, fr, .055); p.beam(trim, rl, rr, .055);
  p.box(dark, [0,.82,-.74], [1.38,.17,.32]);
  for (const s of [-1,1]) {
    p.box(trim, [s*.36,.81,.12], [.49,.12,.59]);
    p.box(dark, [s*.36,1.01,.39], [.47,.45,.16], [-.12,0,0]);
    p.box(trim, [s*.36,1.24,.41], [.25,.16,.15]);
  }
  p.add(new THREE.TorusGeometry(.15,.025,6,16), trim, [-.36,1.02,-.51], [1,1,1], [.45,0,0]);
  // Rear aero wing on selected track variants.
  if (!police && (color & 1) === 0) {
    for (const s of [-1,1]) p.box(trim, [s*.58,.91,1.68], [.07,.34,.10], [-.2,0,0]);
    p.box(paint, [0,1.10,1.72], [1.85,.065,.31], [.08,0,0]);
    for (const s of [-1,1]) p.box(trim, [s*.91,1.12,1.72], [.045,.19,.32]);
  }
  if (police) {
    p.box(trim, [0,1.47,.05], [1.05,.09,.26]);
    p.box(tail, [-.27,1.55,.05], [.44,.10,.23]); p.box(light, [.27,1.55,.05], [.44,.10,.23]);
  }
  p.finish(body); bodies.set(key, body);
  }
  parent.add(body.clone(true));
  const wheels: THREE.Group[] = [];
  for (const s of [-1,1]) for (const z of [-1.35,1.35]) {
    const steering = new THREE.Group(); steering.position.set(s*.91,.37,z); parent.add(steering);
    let template = wheelTemplates.get(s);
    if (!template) {
    const spin = new THREE.Group(); template = spin;
    const w = new Parts();
    w.add(tire, rubber, [0,0,0], [1,1,1], [0,0,Math.PI/2]);
    w.add(rim, trim, [0,0,0], [1,1,1], [0,0,Math.PI/2]);
    w.add(disc, brake, [0,0,0], [1,1,1], [0,0,Math.PI/2]);
    w.add(ring, alloy, [s*.13,0,0], [1,1,1], [0,Math.PI/2,0]);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      w.box(alloy, [s*.135, Math.cos(a)*.13, Math.sin(a)*.13], [.026,.25,.038], [a,0,0]);
    }
    w.add(sphere, alloy, [s*.14,0,0], [.035,.075,.075]); w.finish(spin);
    wheelTemplates.set(s, template);
    }
    steering.add(template.clone(true)); steering.userData.front = z < 0; wheels.push(steering);
  }
  return wheels;
}

let driverTemplate: THREE.Group | undefined;
export function makeSeatedDriver() {
  if (!driverTemplate) {
    driverTemplate = new THREE.Group();
    const p = new Parts();
    const skin = new THREE.MeshStandardMaterial({ color: 0xa46f53, roughness: .9 });
    const jacket = new THREE.MeshStandardMaterial({ color: 0x284756, roughness: .85 });
    p.add(sphere, jacket, [-.36,1.00,.20], [.20,.25,.14]);
    p.add(sphere, skin, [-.36,1.26,.12], [.12,.145,.12]);
    p.add(sphere, dark, [-.36,1.34,.14], [.125,.075,.125]);
    for (const s of [-1,1]) {
      const x = -.36 + s*.16;
      p.beam(jacket, [x,1.10,.15], [x,.99,-.25], .105);
      p.beam(jacket, [x,.99,-.25], [-.36+s*.10,1.04,-.48], .085);
      p.add(sphere, skin, [-.36+s*.10,1.04,-.48], [.055,.055,.055]);
    }
    p.finish(driverTemplate);
  }
  return driverTemplate.clone(true);
}
