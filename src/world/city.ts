import * as THREE from 'three';
import { seeded, type Solid } from '../engine/math';
import { CITY_GRID } from './grid';

const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
const up = new THREE.Vector3(0, 1, 0);

function asphalt() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!, data = ctx.createImageData(256, 256), random = seeded(921);
  for (let i = 0; i < data.data.length; i += 4) {
    const n = (random() - .5) * 23;
    data.data[i] = 54 + n; data.data[i + 1] = 67 + n; data.data[i + 2] = 77 + n; data.data[i + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(90, 105); map.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map, roughness: .48, metalness: .12 });
}
function signMaterial(name: string, color: string) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 72;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#1a2936'; c.fillRect(0, 0, 512, 72);
  c.strokeStyle = color; c.lineWidth = 3; c.strokeRect(3, 3, 506, 66);
  c.fillStyle = color; c.font = 'bold 39px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(name, 256, 37, 475);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 1.1 });
}
function lightPool(color: number) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d')!, gradient = c.createRadialGradient(32, 32, 1, 32, 32, 31);
  gradient.addColorStop(0, 'rgba(255,255,255,.65)'); gradient.addColorStop(.4, 'rgba(255,255,255,.22)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gradient; c.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), color, transparent: true,
    opacity: .38, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
}

function facade(seed: number, tint: string) {
  const random = seeded(seed);
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 512;
  const c = canvas.getContext('2d')!;
  c.fillStyle = tint; c.fillRect(0, 0, 256, 512);
  for (let row = 0; row < 16; row++) {
    c.fillStyle = 'rgba(6,15,25,.6)'; c.fillRect(0, row * 32 + 28, 256, 4);
    for (let col = 0; col < 8; col++) {
      const x = col * 32 + 5, y = row * 32 + 5;
      c.fillStyle = '#101d2b'; c.fillRect(x - 1, y - 1, 24, 22);
      const lit = random();
      c.fillStyle = lit > .64 ? ['#f4bc83', '#78c8cb', '#dc879f'][Math.floor(random() * 3)]
        : ['#233849', '#304b59', '#344452'][Math.floor(random() * 3)];
      c.fillRect(x + 1, y + 1, 20, 18);
      c.fillStyle = 'rgba(10,20,30,.5)'; c.fillRect(x + 10, y, 2, 20);
      if (lit > .8) { c.fillStyle = 'rgba(255,224,180,.35)'; c.fillRect(x + 2, y + 2, 8, 3); }
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .42, roughness: .72 });
}

function frondGeometry() {
  const vertices: number[] = [], indices: number[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, x = t * 3.2, y = Math.sin(t * Math.PI) * .85 - t * .9;
    const w = Math.sin(Math.PI * t) * .53 + .015;
    vertices.push(x, y - w * .35, -w, x, y, 0, x, y - w * .35, w);
    if (i < 8) {
      const a = i * 3;
      indices.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setIndex(indices); g.computeVertexNormals(); return g;
}

export class City {
  solids: Solid[] = [];
  water: THREE.Mesh;
  private batches = new Map<THREE.Material, THREE.Matrix4[]>();
  private materials = new Map<string, THREE.MeshStandardMaterial>();
  private random = seeded(1847);
  private trunkMatrices: THREE.Matrix4[] = [];
  private leafMatrices: THREE.Matrix4[] = [];
  constructor(public scene: THREE.Scene) {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 560), asphalt());
    ground.rotation.x = -Math.PI / 2; ground.position.set(62, -.06, 0); ground.receiveShadow = true; scene.add(ground);
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(650, 850, 32, 32),
      new THREE.MeshStandardMaterial({ color: 0x176879, roughness: .27, metalness: .3 }));
    this.water.rotation.x = -Math.PI / 2; this.water.position.set(-490, -.22, 0); scene.add(this.water);
    this.box(-166, -.05, 0, 43, .18, 550, this.mat('sand', 0xc6a485, .95));
    this.box(-142, .03, 0, 12, .22, 550, this.mat('walk', 0x9c9890));
    this.box(-127, .03, 0, 8, .22, 490, this.mat('walk', 0x9c9890));
    this.box(-149, .12, 0, .4, .16, 550, this.mat('edge', 0xd5b79b));
    this.box(-136, .06, 0, .35, .2, 550, this.mat('edge', 0xd5b79b));
    const paint = this.mat('paint', 0xb4b7a9);
    const amber = this.mat('amber', 0xb89557);
    const curb = this.mat('curb', 0x777f80);
    const pavement = this.mat('pavement', 0x606b70);
    const steel = this.mat('steel', 0x263a43, .5);
    const light = this.glow('warm', 0xffce88, 2.1);
    const pink = this.glow('pink', 0xff427d, 1.8);
    const cyan = this.glow('cyan', 0x32d5dc, 1.7);
    const facades = [facade(13, '#354451'), facade(82, '#4d4350'), facade(29, '#344b52'), facade(54, '#57515a')];
    const signs = [signMaterial('TIDEWORKS', '#67e3d7'), signMaterial('MARINA HOTEL', '#ff9eab'),
      signMaterial('COASTAL MARKET', '#ffd095'), signMaterial('NORTH PIER', '#81c9ff')];
    const roof = this.mat('roof', 0x3c4850);
    for (let x = CITY_GRID.minX; x < CITY_GRID.maxX; x += CITY_GRID.spacing) {
      for (let z = CITY_GRID.minZ; z < CITY_GRID.maxZ; z += CITY_GRID.spacing) {
        const bx = x + 29, bz = z + 29;
        this.box(bx, .015, bz, 44, .22, 44, curb);
        this.box(bx, .14, bz, 43.2, .12, 43.2, pavement);
        const split = this.random() > .53;
        const count = split ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const px = bx + (split ? (k ? 10 : -10) : 0);
          const w = split ? 17 : 33, d = 30 + this.random() * 5;
          const h = 9 + this.random() ** 1.3 * 48 + (z < -90 ? this.random() * 24 : 0);
          this.box(px, .23 + h / 2, bz, w, h, d, facades[Math.floor(this.random() * facades.length)], true);
          this.solids.push({ box: new THREE.Box3(new THREE.Vector3(px - w / 2, 0, bz - d / 2),
            new THREE.Vector3(px + w / 2, h + .3, bz + d / 2)), kind: 'building' });
          this.box(px, h + .35, bz, w + .7, .55, d + .7, roof);
          this.box(px, h + 1.4, bz, w * .36, 2, d * .38, roof);
          const neon = this.random() > .5 ? pink : cyan;
          if (this.random() > .4) {
            this.box(px - w / 2 - .16, 4.8, bz, .25, 1.65, d * .52, signs[Math.floor(this.random() * signs.length)]);
          }
          this.box(px, h + .72, bz + d / 2 + .38, w + .6, .15, .18, neon);
          this.box(px - w / 2 - .38, h + .72, bz, .18, .15, d, neon);
          if (this.random() > .35) {
            this.box(px - w / 2 + .5, 3.2, bz + d / 2 + .16, .32, 4.5, .25, neon);
            this.box(px + w * .12, 3.7, bz + d / 2 + .19, w * .45, .45, .32, neon);
            this.box(px, 1.5, bz + d / 2 + .08, w * .55, 2.4, .12, steel);
          }
        }
        if (this.random() > .23) this.palm(x + 9, z + 9);
        this.box(x + 9, .62, z + 18, 1.2, .95, 2.1, steel);
        this.box(x + 9, 1.13, z + 18, 1.05, .13, 1.95, this.mat('planter', 0x376958));
        this.solids.push({ box: new THREE.Box3(new THREE.Vector3(x + 8.4, .1, z + 16.95),
          new THREE.Vector3(x + 9.6, 1.2, z + 19.05)), kind: 'prop' });
      }
    }
    for (let x = CITY_GRID.minX; x <= CITY_GRID.maxX; x += CITY_GRID.spacing) {
      for (let z = CITY_GRID.minZ; z <= CITY_GRID.maxZ; z += CITY_GRID.spacing) {
        for (let i = 12; i <= 46; i += 7) {
          this.box(x, .012, z + i, .16, .025, 3.2, amber);
          if (x < 174) this.box(x + i, .013, z, 3.2, .025, .16, amber);
        }
        for (let i = -5; i <= 5; i += 2) {
          this.box(x + i, .025, z + 8.7, 1, .025, 2.2, paint);
          this.box(x + 8.7, .025, z + i, 2.2, .025, 1, paint);
        }
        const lx = x + 8.3, lz = z + 12;
        this.box(lx, 2.8, lz, .15, 5.6, .15, steel);
        this.box(lx - .65, 5.5, lz, 1.5, .14, .17, steel);
        this.box(lx - 1.1, 5.39, lz, .75, .13, .34, light);
      }
    }
    for (let z = -250; z <= 250; z += 13) {
      this.palm(-141, z);
      this.box(-148, .63, z, .13, 1, .13, steel);
      this.box(-148, 1.06, z + 6.5, .1, .12, 13, steel);
      this.box(-136.7, .35, z, .28, .6, .28, light);
      this.box(-162 - this.random() * 13, .065, z, 1 + this.random() * 3, .025, .13, this.mat('foam', 0xd9b699));
    }
    for (let z = -230; z <= 230; z += 22) {
      this.palm(-127, z);
      this.box(-123.2, .13, z, .28, .22, 22, curb);
    }
    for (let i = 0; i < 240; i++) {
      this.box(-190 - this.random() * 240, -.19, -310 + this.random() * 620,
        .1 + this.random() * .2, .012, 1 + this.random() * 5, this.mat('glint', 0x72a6aa, .35));
    }
    this.flush();
    const pools = [lightPool(0xe79587), lightPool(0x4bc4c8), lightPool(0xf1b77c)];
    const poolGeo = new THREE.PlaneGeometry(1, 1);
    for (let z = -218; z < 230; z += 29) {
      const pool = new THREE.Mesh(poolGeo, pools[Math.floor(this.random() * pools.length)]);
      pool.rotation.x = -Math.PI / 2; pool.position.set(-112, .055, z);
      pool.scale.set(7, 15, 1); scene.add(pool);
    }
    this.makeInstances(new THREE.CylinderGeometry(.16, .25, 1, 7), this.mat('trunk', 0x796046), this.trunkMatrices);
    const leaves = new THREE.MeshStandardMaterial({ color: 0x39766b, roughness: .85, side: THREE.DoubleSide });
    this.makeInstances(frondGeometry(), leaves, this.leafMatrices);
    this.addLocalLights();
  }
  private mat(name: string, color: number, roughness = .85) {
    if (!this.materials.has(name)) this.materials.set(name, new THREE.MeshStandardMaterial({ color, roughness }));
    return this.materials.get(name)!;
  }
  private glow(name: string, color: number, intensity: number) {
    const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity });
    this.materials.set(name, m); return m;
  }
  private box(x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material, _building = false) {
    const matrix = new THREE.Matrix4().makeScale(w, h, d);
    matrix.setPosition(x, y, z);
    const list = this.batches.get(material) ?? [];
    list.push(matrix); this.batches.set(material, list);
  }
  private palm(x: number, z: number) {
    const h = 5.4 + this.random() * 2.8;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -.07);
    this.trunkMatrices.push(new THREE.Matrix4().compose(new THREE.Vector3(x + .2, h / 2, z), q, new THREE.Vector3(1, h, 1)));
    for (let j = 0; j < 8; j++) {
      const rot = new THREE.Quaternion().setFromAxisAngle(up, j * Math.PI / 4 + this.random() * .18);
      const scale = .78 + this.random() * .3;
      this.leafMatrices.push(new THREE.Matrix4().compose(new THREE.Vector3(x + .4, h, z), rot, new THREE.Vector3(scale, scale, scale)));
    }
  }
  private makeInstances(g: THREE.BufferGeometry, m: THREE.Material, matrices: THREE.Matrix4[]) {
    const mesh = new THREE.InstancedMesh(g, m, matrices.length);
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.castShadow = true; mesh.receiveShadow = true; this.scene.add(mesh);
  }
  private flush() {
    for (const [material, matrices] of this.batches) this.makeInstances(boxGeometry, material, matrices);
  }
  private addLocalLights() {
    for (const [x, z, color] of [[-108, 12, 0xffb777], [-108, -46, 0x55d9e0], [-58, -46, 0xff629c], [-50, 12, 0xffc17e]]) {
      const light = new THREE.PointLight(color, 38, 19, 2);
      light.position.set(x, 5, z); this.scene.add(light);
    }
  }
}
