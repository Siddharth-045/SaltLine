import * as THREE from 'three';
import { blocked, clamp, seeded, type Solid } from '../engine/math';
import { CITY_GRID } from './grid';

export interface Island { x: number; z: number; rx: number; rz: number; height: number }
export const ISLANDS: Island[] = [
  { x: -263, z: -102, rx: 25, rz: 37, height: 10 },
  { x: -291, z: 57, rx: 23, rz: 32, height: 8 },
  { x: -415, z: -148, rx: 48, rz: 63, height: 19 },
  { x: -421, z: 137, rx: 35, rz: 46, height: 12 }
];
export const SEA_LEVEL = -.22;
function shore(z: number) { return -199 + Math.sin(z * .035) * 3 + Math.sin(z * .1) * 1.2; }
function outline(angle: number) { return 1 + Math.sin(angle * 3 + .7) * .085 + Math.sin(angle * 7) * .045; }
function islandRadius(island: Island, x: number, z: number) {
  const dx = (x - island.x) / island.rx, dz = (z - island.z) / island.rz;
  return Math.hypot(dx, dz) / outline(Math.atan2(dz, dx));
}
function islandY(island: Island, radius: number) {
  return SEA_LEVEL + Math.pow(Math.max(0, 1 - radius), .68) * island.height;
}
function geometry(vertices: number[], indices: number[], colors?: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); g.setIndex(indices);
  if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals(); return g;
}
function palmLeaf() {
  const v: number[] = [], ix: number[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, x = t * 2.7, y = Math.sin(t * Math.PI) * .6 - t * .75;
    const w = Math.sin(t * Math.PI) * .44 + .008;
    v.push(x, y - w * .3, -w, x, y, 0, x, y - w * .3, w);
    if (i < 8) { const a = i * 3; ix.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); }
  }
  return geometry(v, ix);
}

export class Coast {
  readonly islands = ISLANDS;
  readonly facility = new THREE.Vector3();
  private seaTime = { value: 0 };
  private foam = new THREE.Group();
  private random = seeded(7123);
  constructor(private scene: THREE.Scene, water: THREE.Mesh, private solids: Solid[]) {
    this.ocean(water); this.beach(); this.makeIslands(); this.surveyStation(); this.pier(); this.beachProps(); scene.add(this.foam);
  }
  private ocean(water: THREE.Mesh) {
    water.geometry.dispose();
    const old = water.material;
    if (Array.isArray(old)) old.forEach(m => m.dispose()); else old.dispose();
    water.geometry = new THREE.PlaneGeometry(900, 950, 180, 190);
    water.rotation.x = -Math.PI / 2; water.position.set(-560, SEA_LEVEL, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x267f90, roughness: .24, metalness: .18 });
    const time = this.seaTime;
    mat.onBeforeCompile = shader => {
      shader.uniforms.uSeaTime = time;
      shader.vertexShader = shader.vertexShader.replace('#include <common>',
        '#include <common>\nuniform float uSeaTime; varying vec2 vSea;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vSea = position.xy;
          transformed.z += sin(position.x * .22 + uSeaTime * .8 + sin(position.y * .09)) * .045
            + sin(position.y * .31 + position.x * .08 + uSeaTime * .55) * .025;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
        '#include <common>\nuniform float uSeaTime; varying vec2 vSea;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float ripple = sin(vSea.x * .48 + sin(vSea.y * .19) + uSeaTime * .7)
            * sin(vSea.y * .34 - uSeaTime * .45);
          float shallow = smoothstep(-270.0, -197.0, vSea.x - 560.0);
          diffuseColor.rgb *= mix(vec3(.70, .85, 1.0), vec3(1.18, 1.38, 1.18), shallow)
            * (1.0 + ripple * .10);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          normal = normalize(normal + vec3(sin(vSea.x * .7 + uSeaTime) * .09,
            cos(vSea.y * .55 + uSeaTime * .7) * .09, 0.0));`);
    };
    mat.customProgramCacheKey = () => 'saltline-ocean-v1';
    water.material = mat; water.receiveShadow = false;
  }
  private beach() {
    const vertices: number[] = [], indices: number[] = [], colors: number[] = [], nx = 36, nz = 220;
    const wet = new THREE.Color(0xa88a72), dry = new THREE.Color(0xd1b28d);
    for (let j = 0; j <= nz; j++) {
      const z = -275 + j / nz * 550;
      for (let i = 0; i <= nx; i++) {
        const x = -211 + i / nx * 64;
        const distance = x - shore(z);
        vertices.push(x, clamp(SEA_LEVEL + distance * .036, -.78, .13), z);
        const c = wet.clone().lerp(dry, clamp(distance / 12, 0, 1));
        c.multiplyScalar(1 + Math.sin(x * 1.7 + z * .9) * .018); colors.push(c.r, c.g, c.b);
        if (i < nx && j < nz) {
          const a = j * (nx + 1) + i;
          indices.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
        }
      }
    }
    const sand = new THREE.Mesh(geometry(vertices, indices, colors),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .94, side: THREE.DoubleSide }));
    sand.receiveShadow = true; this.scene.add(sand);
    const foamMat = new THREE.MeshBasicMaterial({ color: 0xbfe4db, transparent: true, opacity: .65,
      depthWrite: false, side: THREE.DoubleSide });
    for (const offset of [2, 5, 10]) {
      const v: number[] = [], ix: number[] = [];
      for (let j = 0; j <= 220; j++) {
        const z = -275 + j * 2.5, x = shore(z) - offset + Math.sin(z * .19 + offset) * .45;
        const width = .06 + Math.max(0, Math.sin(z * .21 + offset)) * .20;
        v.push(x - width, -.115, z, x + width, -.115, z);
        if (j < 220) { const a = j * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      this.foam.add(new THREE.Mesh(geometry(v, ix), foamMat));
    }
  }
  private makeIslands() {
    const sand = new THREE.Color(0xc9aa81), grass = new THREE.Color(0x537d5a), rock = new THREE.Color(0x69705e);
    const landMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .94, side: THREE.DoubleSide });
    const trunkMatrices: THREE.Matrix4[] = [], leafMatrices: THREE.Matrix4[] = [], rockMatrices: THREE.Matrix4[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (const island of this.islands) {
      const v: number[] = [], ix: number[] = [], colors: number[] = [], rings = 18, segments = 64;
      for (let j = 0; j <= rings; j++) for (let i = 0; i <= segments; i++) {
        const r = Math.max(.0001, j / rings), angle = i / segments * Math.PI * 2, shape = outline(angle);
        const x = island.x + Math.cos(angle) * island.rx * r * shape;
        const z = island.z + Math.sin(angle) * island.rz * r * shape;
        v.push(x, islandY(island, r), z);
        const c = sand.clone().lerp(grass, clamp((.82 - r) * 7, 0, 1));
        if (r < .34) c.lerp(rock, (.34 - r) * 1.8);
        c.multiplyScalar(.92 + this.random() * .13); colors.push(c.r, c.g, c.b);
        if (j < rings && i < segments) {
          const a = j * (segments + 1) + i, b = a + segments + 1;
          ix.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
      const mesh = new THREE.Mesh(geometry(v, ix, colors), landMat);
      mesh.castShadow = true; mesh.receiveShadow = true; this.scene.add(mesh);
      for (let n = 0; n < 16; n++) {
        const a = this.random() * Math.PI * 2, r = .12 + this.random() * .64;
        const x = island.x + Math.cos(a) * island.rx * r * outline(a);
        const z = island.z + Math.sin(a) * island.rz * r * outline(a), y = islandY(island, r);
        if (island === ISLANDS[0] && r < .38) continue;
        if (n % 3 === 0) {
          const scale = .7 + this.random() * 1.7;
          this.solids.push({ kind: 'prop', box: new THREE.Box3(
            new THREE.Vector3(x - scale * .75, y - scale * .6, z - scale * .65),
            new THREE.Vector3(x + scale * .75, y + scale * .65, z + scale * .65)) });
          rockMatrices.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
            new THREE.Quaternion().setFromAxisAngle(up, a), new THREE.Vector3(scale, scale * .8, scale * .8)));
        } else {
          const h = 3.7 + this.random() * 2.7;
          this.solids.push({ kind: 'prop', box: new THREE.Box3(
            new THREE.Vector3(x - .2, y, z - .2), new THREE.Vector3(x + .3, y + h, z + .2)) });
          trunkMatrices.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + h / 2, z),
            new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -.08), new THREE.Vector3(1, h, 1)));
          for (let k = 0; k < 7; k++) {
            const rot = new THREE.Quaternion().setFromAxisAngle(up, k * Math.PI * 2 / 7 + a);
            const center = new THREE.Vector3(x + .2, y + h, z);
            leafMatrices.push(new THREE.Matrix4().compose(center, rot, new THREE.Vector3(1, 1, 1)));
          }
        }
      }
    }
    this.instances(new THREE.CylinderGeometry(.13, .24, 1, 7), new THREE.MeshStandardMaterial({ color: 0x78583f }), trunkMatrices);
    this.instances(palmLeaf(), new THREE.MeshStandardMaterial({ color: 0x39846a, side: THREE.DoubleSide }), leafMatrices);
    this.instances(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x70766e, flatShading: true }), rockMatrices);
  }
  private surveyStation() {
    const island=ISLANDS[0], x=island.x,z=island.z, y=this.heightAt(x,z);
    const concrete=new THREE.MeshStandardMaterial({color:0x657371,roughness:.9});
    const roof=new THREE.MeshStandardMaterial({color:0x344c53,metalness:.3,roughness:.7});
    const light=new THREE.MeshStandardMaterial({color:0x87d8ce,emissive:0x317f78,emissiveIntensity:.7});
    const wall=(px:number,py:number,pz:number,w:number,h:number,d:number,mat:THREE.Material,solid=true)=>{
      const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat); m.position.set(px,py,pz); m.castShadow=m.receiveShadow=true; this.scene.add(m);
      if(solid) this.solids.push({kind:'building',box:new THREE.Box3(new THREE.Vector3(px-w/2,py-h/2,pz-d/2),new THREE.Vector3(px+w/2,py+h/2,pz+d/2))});
    };
    wall(x-3,y+.4,z,.3,6,5,concrete); wall(x+3,y+.4,z,.3,6,5,concrete);
    wall(x,y+.4,z-2.5,6,.6+5.4,.3,concrete);
    for(const s of [-1,1]) wall(x+s*1.9,y+.4,z+2.5,2.2,6,.3,concrete);
    wall(x,y+2.75,z+2.5,1.7,.7,.3,concrete);
    wall(x,y+3.5,z,6.8,.3,5.8,roof);
    wall(x,y+2.23,z+2.68,1.25,.11,.1,light,false);
    wall(x+1.9,y+3.95,z-.8,.08,1.1,.08,roof,false);
    this.facility.set(x,this.heightAt(x,z+3.6),z+3.6);
  }
  private instances(g: THREE.BufferGeometry, m: THREE.Material, matrices: THREE.Matrix4[]) {
    const mesh = new THREE.InstancedMesh(g, m, matrices.length);
    matrices.forEach((v, i) => mesh.setMatrixAt(i, v));
    mesh.castShadow = true; mesh.receiveShadow = true; this.scene.add(mesh);
  }
  private pier() {
    const wood = new THREE.MeshStandardMaterial({ color: 0x9a7655, roughness: .85 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x3c4c52, roughness: .6 });
    const planks: THREE.Matrix4[] = [], posts: THREE.Matrix4[] = [];
    for (let x = -211; x <= -189; x += .55) {
      const m = new THREE.Matrix4().makeScale(.51, .13, 2.8); m.setPosition(x, .215, 20); planks.push(m);
    }
    for (let x = -210; x <= -190; x += 4) for (const z of [18.65, 21.35]) {
      const m = new THREE.Matrix4().makeScale(.19, 2, .19); m.setPosition(x, -.55, z); posts.push(m);
    }
    this.instances(new THREE.BoxGeometry(1, 1, 1), wood, planks);
    this.instances(new THREE.BoxGeometry(1, 1, 1), metal, posts);
  }
  private beachProps() {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xe6c69c });
    const colors = [0xe36b5f, 0x39a9b1, 0xf0bb62];
    for (let i = 0; i < 9; i++) {
      const x = -165 - this.random() * 15, z = -215 + i * 51 + this.random() * 6;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 2.1, 7), poleMat);
      pole.position.set(x, 1.15, z); pole.castShadow = true; this.scene.add(pole);
      const umbrella = new THREE.ConeGeometry(1.5, .65, 12, 1, true);
      const pos = umbrella.getAttribute('position'), c = new THREE.Color(colors[i % 3]), white = new THREE.Color(0xf1d5a7);
      const col: number[] = [];
      for (let j = 0; j < pos.count; j++) {
        const angle = Math.atan2(pos.getZ(j), pos.getX(j));
        const t = Math.floor((angle + Math.PI) / (Math.PI * 2) * 12 + .01) % 2 ? c : white;
        col.push(t.r, t.g, t.b);
      }
      umbrella.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const canopy = new THREE.Mesh(umbrella, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      canopy.position.set(x, 2.17, z); canopy.castShadow = true; this.scene.add(canopy);
      const towel = new THREE.Mesh(new THREE.BoxGeometry(.85, .025, 1.8),
        new THREE.MeshStandardMaterial({ color: colors[i % 3] }));
      towel.position.set(x + 1.4, .15, z); this.scene.add(towel);
    }
    const tower = new THREE.Group(); tower.position.set(-171, .13, -35); this.scene.add(tower);
    const wood = new THREE.MeshStandardMaterial({ color: 0xb08a60, roughness: .9 });
    const roof = new THREE.MeshStandardMaterial({ color: 0xd16a50, roughness: .8 });
    const board = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; tower.add(mesh); return mesh;
    };
    for (const x of [-1.15, 1.15]) for (const z of [-1.15, 1.15]) {
      board(x, 1.1, z, .16, 2.2, .16, wood); board(x, 3.05, z, .12, 1.65, .12, wood);
    }
    board(0, 2.18, 0, 3.1, .20, 3.1, wood);
    for (const x of [-1.25, 1.25]) board(x, 2.8, 0, .10, .1, 2.6, wood);
    board(0, 2.8, -1.25, 2.6, .1, .10, wood);
    for (const side of [-1, 1]) {
      const slope = board(0, 4.02, side * .84, 3.4, .13, 1.85, roof); slope.rotation.x = side * .18;
    }
    for (let i = 0; i < 8; i++) board(0, .16 + i * .27, 4.25 - i * .38, 1.1, .12, .43, wood);
    const float = new THREE.Mesh(new THREE.TorusGeometry(.39, .10, 8, 24), roof);
    float.position.set(-1.3, 2.76, .15); float.rotation.y = Math.PI / 2; tower.add(float);
    this.solids.push({ kind: 'prop', box: new THREE.Box3(
      new THREE.Vector3(-172.5, .13, -36.5), new THREE.Vector3(-169.5, 4.4, -33.5)) });
  }
  update(dt: number) {
    this.seaTime.value += dt; this.foam.position.x = Math.sin(this.seaTime.value * .6) * .35;
  }
  heightAt(x: number, z: number) {
    for (const island of this.islands) {
      const r = islandRadius(island, x, z);
      if (r <= 1) return islandY(island, r);
    }
    if (x >= -211.4 && x <= -188.6 && Math.abs(z - 20) <= 1.4) return .28;
    if (x < -148) return clamp(SEA_LEVEL + (x - shore(z)) * .036, -.78, .13);
    if ((x >= -148 && x <= -136) || (x >= -131 && x <= -123)) return .14;
    const { minX, maxX, minZ, maxZ, spacing } = CITY_GRID;
    if (x >= minX && x < maxX && z >= minZ && z < maxZ) {
      const bx = minX + Math.floor((x - minX) / spacing) * spacing + spacing / 2;
      const bz = minZ + Math.floor((z - minZ) / spacing) * spacing + spacing / 2;
      if (Math.abs(x - bx) < 21.6 && Math.abs(z - bz) < 21.6) return .20;
    }
    return 0;
  }
  canWalk(x: number, z: number) {
    if (x < -550 || x > 184 || Math.abs(z) > 241) return false;
    if (x >= shore(z) + .7 || (x >= -211.4 && x <= -188.6 && Math.abs(z - 20) <= 1.4)) return true;
    return this.islands.some(i => islandRadius(i, x, z) <= .96);
  }
  canNavigate(x: number, z: number) {
    if (x < -550 || x > shore(z) - 4 || Math.abs(z) > 240) return false;
    if (x > -214 && x < -187 && Math.abs(z - 20) < 4) return false;
    return this.islands.every(i => islandRadius(i, x, z) > 1.04);
  }
  landing(position: THREE.Vector3) {
    for (let radius = 2; radius <= 12; radius += 1) for (let i = 0; i < 32; i++) {
      const a = i / 32 * Math.PI * 2, x = position.x + Math.cos(a) * radius, z = position.z + Math.sin(a) * radius;
      if (!this.canWalk(x, z)) continue;
      const p = new THREE.Vector3(x, this.heightAt(x, z), z);
      if (!blocked(p, .35, 1.8, this.solids)) return p;
    }
    return undefined;
  }
}
