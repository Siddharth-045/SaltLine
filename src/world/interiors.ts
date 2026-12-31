import * as THREE from 'three';
import type { Solid } from '../engine/math';

type AddBox = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material) => void;
export type BuildingUse = 'home' | 'mission' | 'office' | 'market';
export interface Building {
  center: THREE.Vector3; width: number; depth: number; entrance: THREE.Vector3; interaction: THREE.Vector3; use: BuildingUse;
}

interface AnimatedFan { hub: THREE.Group; pos: THREE.Vector3; speed: number; }
interface AnimatedDoor { pivot: THREE.Group; pos: THREE.Vector3; side: -1 | 1; open: number; }
interface AnimatedClock { minute: THREE.Mesh; hour: THREE.Mesh; pos: THREE.Vector3; }

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const fanHubGeo = new THREE.CylinderGeometry(.14, .18, .09, 10);
const fanBladeGeo = new THREE.BoxGeometry(.95, .022, .16);
const clockFaceGeo = new THREE.CylinderGeometry(.32, .32, .035, 16);
clockFaceGeo.rotateX(Math.PI / 2);
const clockHandGeo = new THREE.BoxGeometry(.024, .22, .015);
clockHandGeo.translate(0, .09, 0);

const standardMat = (color: number, roughness = .78, metalness = .05, emissive = 0, intensity = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity: intensity });

function makeCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return { canvas, c: canvas.getContext('2d')! };
}

function makeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(repeatX, repeatY);
  }
  map.anisotropy = 4;
  return map;
}

function signMaterial(label: string, color: string, bg = '#182b35') {
  const { canvas, c } = makeCanvas(512, 80);
  c.fillStyle = bg; c.fillRect(0, 0, 512, 80);
  c.strokeStyle = color; c.lineWidth = 3; c.strokeRect(3, 3, 506, 74);
  c.fillStyle = color; c.font = 'bold 38px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(label, 256, 41, 480);
  const map = makeTexture(canvas);
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .7 });
}

function woodFloorTexture(base: string, grainA: string, grainB: string, repeatX = 4, repeatY = 6) {
  const { canvas, c } = makeCanvas(256, 256);
  c.fillStyle = base; c.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    c.fillStyle = row % 2 === 0 ? grainA : grainB;
    c.fillRect(0, y + 1, 256, 30);
    c.fillStyle = 'rgba(20,12,6,0.22)';
    c.fillRect(0, y, 256, 2);
    const offset = (row * 73) % 128;
    c.fillRect(offset, y, 2, 32);
    c.fillRect((offset + 128) % 256, y, 2, 32);
  }
  return new THREE.MeshStandardMaterial({ map: makeTexture(canvas, repeatX, repeatY), roughness: .52, metalness: .08 });
}

function tileFloorTexture(a: string, b: string, grout: string, repeatX = 5, repeatY = 7) {
  const { canvas, c } = makeCanvas(256, 256);
  c.fillStyle = grout; c.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 4; r++) for (let col = 0; col < 4; col++) {
    c.fillStyle = (r + col) % 2 === 0 ? a : b;
    c.fillRect(col * 64 + 2, r * 64 + 2, 60, 60);
  }
  return new THREE.MeshStandardMaterial({ map: makeTexture(canvas, repeatX, repeatY), roughness: .32, metalness: .12 });
}

function rugMaterial(primary: string, border: string, stripe: string) {
  const { canvas, c } = makeCanvas(256, 256);
  c.fillStyle = primary; c.fillRect(0, 0, 256, 256);
  c.strokeStyle = border; c.lineWidth = 14; c.strokeRect(14, 14, 228, 228);
  c.strokeStyle = stripe; c.lineWidth = 4; c.strokeRect(32, 32, 192, 192);
  for (let i = 54; i < 210; i += 28) {
    c.fillStyle = i % 56 === 0 ? border : stripe;
    c.fillRect(48, i, 160, 8);
  }
  return new THREE.MeshStandardMaterial({ map: makeTexture(canvas), roughness: .94, metalness: 0 });
}

function artworkMaterial(theme: 'coast' | 'abstract' | 'intel' | 'menu') {
  const { canvas, c } = makeCanvas(256, 160);
  if (theme === 'coast') {
    c.fillStyle = '#335d78'; c.fillRect(0, 0, 256, 95);
    c.fillStyle = '#e89d72'; c.fillRect(0, 62, 256, 33);
    c.fillStyle = '#256c78'; c.fillRect(0, 95, 256, 40);
    c.fillStyle = '#d8b790'; c.fillRect(0, 135, 256, 25);
    c.fillStyle = '#ffdfb0'; c.fillRect(178, 36, 26, 26);
  } else if (theme === 'abstract') {
    c.fillStyle = '#20313d'; c.fillRect(0, 0, 256, 160);
    c.fillStyle = '#53b8b2'; c.fillRect(18, 24, 90, 112);
    c.fillStyle = '#e89b6d'; c.fillRect(118, 18, 118, 56);
    c.fillStyle = '#e6d7bd'; c.fillRect(118, 86, 62, 54);
    c.fillStyle = '#387687'; c.fillRect(190, 86, 46, 54);
  } else if (theme === 'intel') {
    c.fillStyle = '#6c5138'; c.fillRect(0, 0, 256, 160);
    c.strokeStyle = '#3f2e1f'; c.lineWidth = 8; c.strokeRect(4, 4, 248, 152);
    const cards = [[18, 18, 66, 50, '#ece3d2'], [102, 22, 60, 44, '#cfe6e3'], [178, 28, 60, 54, '#f0d8bd'],
      [30, 86, 72, 54, '#d9d0c1'], [128, 92, 92, 46, '#e9e5dc']] as const;
    for (const [x, y, w, h, col] of cards) { c.fillStyle = col; c.fillRect(x, y, w, h); }
    if (typeof c.beginPath === 'function' && typeof c.moveTo === 'function' && typeof c.lineTo === 'function' && typeof c.stroke === 'function') {
      c.strokeStyle = '#df4f5c'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(51, 43); c.lineTo(132, 44); c.lineTo(208, 55); c.lineTo(174, 115); c.lineTo(66, 113); c.stroke();
    }
    return new THREE.MeshStandardMaterial({ map: makeTexture(canvas), roughness: .88 });
  } else {
    c.fillStyle = '#1b2626'; c.fillRect(0, 0, 256, 160);
    c.strokeStyle = '#c89b6e'; c.lineWidth = 8; c.strokeRect(4, 4, 248, 152);
    c.fillStyle = '#f2e1c4'; c.font = 'bold 20px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('MARINA SPECIALS', 128, 34, 220);
    c.font = '15px sans-serif';
    c.fillText('ESPRESSO  $4   TACO  $9', 128, 72, 220);
    c.fillText('CITRUS SODA  $3   BOWL  $12', 128, 102, 220);
    c.fillStyle = '#8ee6d5';
    c.fillText('OPEN 24 HOURS', 128, 132, 220);
  }
  return new THREE.MeshStandardMaterial({ map: makeTexture(canvas), roughness: .65 });
}

function screenMaterial(color: number, accent: number) {
  const { canvas, c } = makeCanvas(256, 160);
  c.fillStyle = '#10202b'; c.fillRect(0, 0, 256, 160);
  const hex = '#' + accent.toString(16).padStart(6, '0');
  c.fillStyle = hex; c.fillRect(14, 16, 90, 12);
  c.fillStyle = 'rgba(255,255,255,0.28)';
  for (let i = 0; i < 6; i++) c.fillRect(14, 42 + i * 16, 110 + (i % 3) * 30, 7);
  c.strokeStyle = hex; c.lineWidth = 3; c.strokeRect(156, 20, 84, 70);
  c.fillStyle = '#' + color.toString(16).padStart(6, '0');
  c.fillRect(166, 62, 14, 22); c.fillRect(186, 46, 14, 38); c.fillRect(206, 36, 14, 48);
  const map = makeTexture(canvas);
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 1.15, roughness: .22, metalness: .15 });
}

export class Interiors {
  readonly buildings: Building[] = [];
  readonly missions: Building[] = [];
  home!: Building;
  private plaster = standardMat(0x9b9285, .86, 0);
  private plasterCool = standardMat(0x8899a2, .84, 0);
  private plasterWarm = standardMat(0xaba092, .86, 0);
  private plasterDark = standardMat(0x3a4852, .82, .08);
  private trim = standardMat(0x2a3640, .48, .28);
  private brass = standardMat(0xc59a5b, .28, .82);
  private wood = standardMat(0x78523d, .62, .05);
  private woodDark = standardMat(0x4c3528, .58, .08);
  private woodLight = standardMat(0xa87e5c, .65, .04);
  private dark = standardMat(0x24323d, .42, .35);
  private steel = standardMat(0x64747e, .32, .75);
  private fabricTeal = standardMat(0x396c73, .92, 0);
  private fabricCoral = standardMat(0xb66d5e, .92, 0);
  private fabricCream = standardMat(0xdcd3c3, .94, 0);
  private fabricSlate = standardMat(0x455869, .9, 0);
  private leaf = standardMat(0x2f6d52, .82, 0);
  private pot = standardMat(0x3e3a38, .68, .12);
  private soil = standardMat(0x3b2c22, .96, 0);
  private fridgeGlow = standardMat(0xc8eef2, .2, .1, 0x8de2ed, 1.0);
  private glowWarm = standardMat(0xffe7c2, .3, 0, 0xffc684, 1.65);
  private glowCool = standardMat(0xc9f3ee, .3, 0, 0x73cfc5, 1.55);
  private glowCoral = standardMat(0xffd7c2, .3, 0, 0xff9369, 1.45);
  private window = new THREE.MeshStandardMaterial({ color: 0x628c99, metalness: .35, roughness: .18, emissive: 0x233d46, emissiveIntensity: .35 });
  private windowGlass = new THREE.MeshStandardMaterial({ color: 0x89bfc9, metalness: .2, roughness: .12, transparent: true, opacity: .34, depthWrite: false });
  private screenTeal: THREE.Material;
  private screenAmber: THREE.Material;
  private floorHome: THREE.Material;
  private floorMission: THREE.Material;
  private floorOffice: THREE.Material;
  private floorMarket: THREE.Material;
  private rugHome: THREE.Material;
  private rugOffice: THREE.Material;
  private artCoast: THREE.Material;
  private artAbstract: THREE.Material;
  private artIntel: THREE.Material;
  private artMenu: THREE.Material;
  private productMats: THREE.Material[];
  private signs: Record<BuildingUse, THREE.Material>;
  private light = new THREE.PointLight(0xffd6a0, 0, 26, 1.7);
  private fillLight = new THREE.PointLight(0xaadce8, 0, 22, 1.8);
  private lightColor = new THREE.Color(0xffd6a0);
  private targetColor = new THREE.Color(0xffd6a0);
  private fans: AnimatedFan[] = [];
  private doors: AnimatedDoor[] = [];
  private clocks: AnimatedClock[] = [];
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene, private solids: Solid[], private box: AddBox) {
    this.scene = scene;
    this.signs = {
      home: signMaterial('HARBOR RESIDENCE', '#8cf0dd'),
      mission: signMaterial('FIELD OFFICE', '#ffc28a'),
      office: signMaterial('COASTAL OFFICES', '#8ecddd'),
      market: signMaterial('MARINA MARKET', '#efb496'),
    };
    this.floorHome = woodFloorTexture('#6e4e38', '#7d5a42', '#644530', 4, 6);
    this.floorMission = woodFloorTexture('#4b3a32', '#57433a', '#42332c', 4, 6);
    this.floorOffice = tileFloorTexture('#9ca3a6', '#8d969c', '#697278', 5, 8);
    this.floorMarket = tileFloorTexture('#c4bdb0', '#5a6870', '#444f56', 6, 9);
    this.rugHome = rugMaterial('#2d5962', '#d2a26c', '#8fd3cc');
    this.rugOffice = rugMaterial('#455563', '#8caeb8', '#d9cbb4');
    this.artCoast = artworkMaterial('coast');
    this.artAbstract = artworkMaterial('abstract');
    this.artIntel = artworkMaterial('intel');
    this.artMenu = artworkMaterial('menu');
    this.screenTeal = screenMaterial(0x52e0d4, 0x8ef7ee);
    this.screenAmber = screenMaterial(0xffb469, 0xffd7a3);
    this.productMats = [
      standardMat(0xc96452, .65), standardMat(0x4f9a94, .55),
      standardMat(0xdfae5b, .62), standardMat(0x4d6b8e, .58),
      standardMat(0xe2d7c2, .7), standardMat(0x88a86a, .62),
    ];
    scene.add(this.light, this.fillLight);
  }

  private solid(x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material, kind: Solid['kind'] = 'prop') {
    this.box(x, y, z, w, h, d, mat);
    this.solids.push({ kind, box: new THREE.Box3(new THREE.Vector3(x - w / 2, y - h / 2, z - d / 2), new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2)) });
  }

  private plant(x: number, z: number, scale = 1) {
    this.box(x, .23 + .24 * scale, z, .48 * scale, .48 * scale, .48 * scale, this.pot);
    this.box(x, .23 + .47 * scale, z, .4 * scale, .04 * scale, .4 * scale, this.soil);
    this.box(x, .23 + .72 * scale, z, .07 * scale, .52 * scale, .07 * scale, this.wood);
    this.box(x - .18 * scale, .23 + .95 * scale, z, .34 * scale, .12 * scale, .16 * scale, this.leaf);
    this.box(x + .18 * scale, .23 + 1.02 * scale, z, .34 * scale, .12 * scale, .16 * scale, this.leaf);
    this.box(x, .23 + 1.05 * scale, z - .18 * scale, .16 * scale, .12 * scale, .34 * scale, this.leaf);
    this.box(x, .23 + .9 * scale, z + .18 * scale, .16 * scale, .12 * scale, .34 * scale, this.leaf);
    this.box(x, .23 + 1.2 * scale, z, .22 * scale, .22 * scale, .22 * scale, this.leaf);
  }

  private chair(x: number, z: number, facing: 1 | -1, fabric: THREE.Material) {
    const base = .23;
    this.box(x, base + .24, z, .1, .46, .1, this.dark);
    this.box(x, base + .04, z, .52, .05, .52, this.dark);
    this.box(x, base + .48, z, .54, .09, .54, fabric);
    this.box(x, base + .79, z - facing * .24, .52, .56, .09, fabric);
  }

  private lamp(x: number, y: number, z: number, tall = false) {
    if (tall) {
      this.box(x, y + .04, z, .36, .06, .36, this.brass);
      this.box(x, y + .78, z, .05, 1.48, .05, this.brass);
      this.box(x, y + 1.56, z, .42, .3, .42, this.glowWarm);
      this.box(x, y + 1.72, z, .36, .03, .36, this.brass);
    } else {
      this.box(x, y + .04, z, .2, .05, .2, this.brass);
      this.box(x, y + .18, z, .05, .26, .05, this.brass);
      this.box(x, y + .34, z, .26, .2, .26, this.glowWarm);
    }
  }

  private addFan(x: number, z: number, speed = 1.6) {
    const hub = new THREE.Group();
    hub.position.set(x, 3.24, z);
    const stem = new THREE.Mesh(unitBox, this.dark);
    stem.scale.set(.06, .26, .06); stem.position.set(0, .14, 0); hub.add(stem);
    const motor = new THREE.Mesh(fanHubGeo, this.brass);
    hub.add(motor);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(fanBladeGeo, this.woodDark);
      const a = i * Math.PI / 2;
      blade.position.set(Math.cos(a) * .56, 0, Math.sin(a) * .56);
      blade.rotation.y = -a;
      hub.add(blade);
    }
    const globe = new THREE.Mesh(unitBox, this.glowWarm);
    globe.scale.set(.2, .09, .2); globe.position.set(0, -.07, 0);
    hub.add(globe);
    this.scene.add(hub);
    this.fans.push({ hub, pos: hub.position.clone(), speed });
  }

  private addDoorLeaf(x: number, z: number, side: -1 | 1) {
    const pivot = new THREE.Group();
    pivot.position.set(x + side * 1.24, 1.42, z - .16);
    const leaf = new THREE.Mesh(unitBox, this.wood);
    leaf.scale.set(.09, 2.35, 1.15);
    leaf.position.set(-side * .045, 0, -.58);
    pivot.add(leaf);
    const handle = new THREE.Mesh(unitBox, this.brass);
    handle.scale.set(.14, .06, .18);
    handle.position.set(-side * .045, -.1, -1.02);
    pivot.add(handle);
    this.scene.add(pivot);
    this.doors.push({ pivot, pos: new THREE.Vector3(x, 1.4, z), side, open: 1 });
  }

  private addClock(x: number, y: number, z: number, rotY = 0) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotY;
    const face = new THREE.Mesh(clockFaceGeo, this.fabricCream);
    group.add(face);
    const minute = new THREE.Mesh(clockHandGeo, this.dark);
    minute.position.z = .025;
    const hour = new THREE.Mesh(clockHandGeo, this.brass);
    hour.scale.set(1.2, .68, 1); hour.position.z = .03;
    group.add(minute, hour);
    this.scene.add(group);
    this.clocks.push({ minute, hour, pos: group.position.clone() });
  }

  add(x: number, z: number, w: number, d: number, height: number, use: BuildingUse, facade: THREE.Material) {
    const front = z + d / 2, back = z - d / 2, base = .23, ceiling = 3.5, thick = .32, door = 2.5;
    const building: Building = {
      center: new THREE.Vector3(x, base, z), width: w, depth: d, use,
      entrance: new THREE.Vector3(x, base, front), interaction: new THREE.Vector3(x, base, back + 3.2),
    };
    this.buildings.push(building);
    if (use === 'home') { this.home = building; building.interaction.set(x - w / 2 + 2.2, base, back + 4); }
    if (use === 'mission') this.missions.push(building);

    const wallMat = use === 'home' ? this.plasterWarm : use === 'mission' ? this.plasterDark : use === 'office' ? this.plasterCool : this.plaster;
    const floorMat = use === 'home' ? this.floorHome : use === 'mission' ? this.floorMission : use === 'office' ? this.floorOffice : this.floorMarket;
    const ceilingGlow = use === 'mission' ? this.glowCool : use === 'market' ? this.glowWarm : use === 'home' ? this.glowWarm : this.glowCool;

    // Ground floor shell, open doorway, and solid upper storeys.
    this.solid(x, (ceiling + height + .23) / 2, z, w, height + .23 - ceiling, d, facade, 'building');
    this.solid(x - w / 2 + thick / 2, (base + ceiling) / 2, z, thick, ceiling - base, d, wallMat, 'building');
    this.solid(x + w / 2 - thick / 2, (base + ceiling) / 2, z, thick, ceiling - base, d, wallMat, 'building');
    this.solid(x, (base + ceiling) / 2, back + thick / 2, w, ceiling - base, thick, wallMat, 'building');

    // Interior baseboards & crown moldings on side and back walls.
    for (const s of [-1, 1]) {
      const wx = x + s * (w / 2 - thick - .025);
      this.box(wx, base + .11, z, .05, .22, d - thick * 2, this.woodDark);
      this.box(wx, ceiling - .08, z, .07, .14, d - thick * 2, this.trim);
      // Decorative wall wainscoting / slat accents.
      this.box(wx, base + .58, z, .035, .74, d - 1.2, use === 'home' ? this.woodLight : this.trim);
    }
    this.box(x, base + .11, back + thick + .025, w - thick * 2, .22, .05, this.woodDark);
    this.box(x, ceiling - .08, back + thick + .025, w - thick * 2, .14, .07, this.trim);

    const wing = (w - door) / 2;
    for (const s of [-1, 1]) {
      this.solid(x + s * (door / 2 + wing / 2), (base + ceiling) / 2, front - thick / 2, wing, ceiling - base, thick, wallMat, 'building');
      this.box(x + s * (door / 2 + .06), 1.5, front + .02, .12, 2.6, .2, this.dark);
      const wx = x + s * (door / 2 + wing * .52);
      this.box(wx, 1.65, front + .025, wing * .78, 1.95, .06, this.dark);
      this.box(wx, 1.65, front + .065, wing * .73, 1.78, .06, this.window);
      this.box(wx, 1.65, front + .11, .065, 1.8, .05, this.dark);
      // Interior window sill & curtain panels.
      this.box(wx, .74, front - thick - .12, wing * .78, .08, .22, this.woodLight);
      for (const cs of [-1, 1])
        this.box(wx + cs * (wing * .34), 1.72, front - thick - .1, .28, 1.95, .08, use === 'home' ? this.fabricCream : this.fabricSlate);
      // Animated swinging interior door leaf (stays open clear of the aisle).
      this.addDoorLeaf(x, front, s as -1 | 1);
    }
    this.solid(x, 3.08, front - thick / 2, door, .84, thick, wallMat, 'building');
    this.box(x, 2.72, front + .04, door + .25, .12, .2, this.dark);
    this.box(x, 3.13, front + .13, Math.min(w * .75, 7), .58, .13, this.signs[use]);
    this.box(x, 3.43, front + .52, Math.min(w * .78, 7.3), .12, 1.15, this.dark);

    // Textured floor, plaster ceiling, recessed ceiling beams & linear fixtures.
    this.box(x, .205, z, w - .4, .05, d - .4, floorMat);
    this.box(x, 3.475, z, w - .36, .05, d - .36, this.plaster);
    for (let zz = back + 3; zz < front - 1.5; zz += 5.5) {
      this.box(x, 3.4, zz, w - .8, .12, .22, use === 'market' ? this.woodLight : this.trim);
      this.box(x, 3.34, zz, 2.2, .05, .34, ceilingGlow);
      this.box(x, 3.38, zz, 2.45, .04, .46, this.dark);
    }
    // Welcome mat inside entrance.
    this.box(x, .239, front - 2, 2.2, .018, 2.2, use === 'home' ? this.fabricTeal : this.fabricSlate);
    // Corner indoor plants flanking entrance inside every building.
    this.plant(x - w / 2 + 1.1, front - 1.2, .95);
    this.plant(x + w / 2 - 1.1, front - 1.2, .95);

    if (use === 'home') {
      // --- Harbor Residence: warm coastal loft ---
      const bx = x - w / 2 + 2.2, bz = back + 3;
      this.solid(bx, .46, bz, 1.95, .45, 2.55, this.wood);
      this.box(bx, 1.05, bz - 1.22, 2.05, 1.15, .14, this.woodDark); // Headboard
      this.box(bx, .76, bz, 1.78, .22, 2.38, this.fabricCream); // Mattress
      this.box(bx, .89, bz + .42, 1.82, .12, 1.52, this.fabricTeal); // Duvet
      this.box(bx, .92, bz + .95, 1.84, .09, .36, this.fabricCoral); // Throw blanket
      for (const px of [-.42, .42]) this.box(bx + px, .93, bz - .78, .68, .18, .48, this.fabricCream);
      // Nightstand & bedside lamp
      this.solid(bx + 1.45, .52, bz - .85, .62, .56, .62, this.woodDark);
      this.lamp(bx + 1.45, .8, bz - .85);
      // Wardrobe closet
      this.solid(x + w / 2 - 1.25, 1.25, back + 2.2, 1.9, 2.04, .85, this.woodDark);
      for (const hx of [-.14, .14]) this.box(x + w / 2 - 1.25 + hx, 1.25, back + 2.66, .04, .34, .05, this.brass);
      // Back wall kitchen counter & mini-fridge
      this.solid(x + w / 2 - 2.3, .66, back + 4.4, 2.5, .85, 1.15, this.wood);
      this.box(x + w / 2 - 2.3, 1.12, back + 4.4, 2.56, .08, 1.2, this.fabricCream);
      this.box(x + w / 2 - 2.8, 1.2, back + 4.4, .58, .08, .5, this.steel); // Sink basin
      this.box(x + w / 2 - 1.7, 1.28, back + 4.3, .22, .26, .22, this.brass); // Kettle
      this.chair(x + w / 2 - 2.3, back + 5.7, -1, this.fabricCoral);
      // Partition doorway & framed coastal artwork
      const lounge = front - 10;
      const partition = front - 16, halfWall = (w - .64 - 2.5) / 2;
      for (const s of [-1, 1]) {
        this.solid(x + s * (1.25 + halfWall / 2), 1.86, partition, halfWall, 3.26, .2, this.plasterWarm);
        const artX = x + s * (1.25 + halfWall / 2);
        this.box(artX, 1.9, partition + .12, Math.min(2.2, halfWall - .3), 1.15, .1, this.dark);
        this.box(artX, 1.9, partition + .18, Math.min(2, halfWall - .5), .94, .06, s < 0 ? this.artCoast : this.artAbstract);
      }
      this.box(x, 3.22, partition, 2.5, .54, .2, this.plasterWarm);
      // Living lounge rug, L-sofa, coffee table, TV console, bookshelf & floor lamp
      this.box(x - 2, .244, lounge, 5.2, .022, 5.2, this.rugHome);
      this.solid(x - 3.6, .48, lounge, 1.05, .48, 2.8, this.wood);
      this.box(x - 3.55, .75, lounge, .95, .24, 2.65, this.fabricTeal);
      this.box(x - 4.02, 1.05, lounge, .19, .68, 2.8, this.fabricTeal);
      for (const dz of [-1.25, 1.25]) this.box(x - 3.55, .92, lounge + dz, .98, .38, .19, this.fabricTeal);
      this.box(x - 3.65, .96, lounge - .8, .28, .28, .38, this.fabricCoral); // Throw pillow
      this.box(x - 3.65, .96, lounge + .85, .28, .28, .38, this.fabricCream);
      // Glass-top coffee table
      this.solid(x - 1.9, .45, lounge, .95, .42, 1.55, this.woodDark);
      this.box(x - 1.9, .68, lounge, 1.02, .06, 1.62, this.windowGlass);
      this.box(x - 1.9, .75, lounge - .35, .38, .08, .44, this.fabricCoral); // Magazine
      // Floor lamp & bookshelf + TV stand
      this.lamp(x - 4.2, base, lounge - 2.1, true);
      this.box(x - w / 2 + .34, 1.85, lounge, .1, 1.2, 2.2, this.dark);
      this.box(x - w / 2 + .4, 1.85, lounge, .06, .98, 1.95, this.artCoast);
      this.solid(x + w / 2 - 1.15, .56, lounge - .6, .75, .64, 2.4, this.woodDark); // TV console
      this.box(x + w / 2 - 1.08, 1.56, lounge - .6, .12, 1.02, 1.9, this.dark); // Flat-screen TV
      this.box(x + w / 2 - 1.15, 1.56, lounge - .6, .04, .88, 1.72, this.screenTeal);
      // Bookshelf stocked with colorful spines
      this.solid(x + w / 2 - 1.0, 1.14, lounge + 2.6, .68, 1.82, 2.2, this.wood);
      for (const [si, yy] of [.68, 1.18, 1.68].entries()) {
        for (let bi = 0; bi < 6; bi++) {
          const mat = this.productMats[(bi + si * 2) % this.productMats.length];
          this.box(x + w / 2 - 1.18, yy + .16, lounge + 1.8 + bi * .3, .22, .3 + (bi % 2) * .08, .22, mat);
        }
      }
      this.addFan(x, lounge, 1.45);
      this.addFan(x, back + 5, 1.15);
      this.addClock(x + w / 2 - .36, 2.35, back + 4.4, -Math.PI / 2);
      this.plant(x - w / 2 + 1.1, back + 7.5, 1.05);
    } else if (use === 'mission') {
      // --- Field Office: tactical investigation hub ---
      const tx = x, tz = back + 2.1;
      this.solid(tx, .69, tz, 2.4, .92, 1.05, this.woodDark);
      this.box(tx, 1.19, tz, 2.46, .1, 1.12, this.dark);
      this.box(tx - .62, 1.65, tz - .2, 1.1, .72, .09, this.dark);
      this.box(tx - .62, 1.65, tz - .14, .96, .58, .035, this.screenAmber);
      this.box(tx + .62, 1.65, tz - .2, 1.1, .72, .09, this.dark);
      this.box(tx + .62, 1.65, tz - .14, .96, .58, .035, this.screenTeal);
      this.chair(tx, tz - .85, 1, this.fabricSlate);
      building.interaction.set(tx, base, tz + 1.35);
      // Intel pinboard on back wall
      this.box(tx, 2.05, back + .38, 3.6, 1.5, .08, this.woodDark);
      this.box(tx, 2.05, back + .43, 3.35, 1.3, .04, this.artIntel);
      // Side filing cabinets & steel locker bay
      for (const s of [-1, 1]) {
        const fx = x + s * (w / 2 - 1.15);
        for (let k = 0; k < 2; k++) {
          this.solid(fx, .98, back + 4 + k * 1.45, .78, 1.5, 1.25, this.steel);
          for (const yy of [.65, 1.05, 1.45]) this.box(fx - s * .4, yy, back + 4 + k * 1.45, .04, .06, .42, this.brass);
        }
      }
      // Briefing side table with lamp & gear cases
      this.solid(x - w / 2 + 2.4, .55, back + 8.5, 1.6, .64, 1.1, this.woodDark);
      this.box(x - w / 2 + 2.1, .98, back + 8.5, .58, .26, .44, this.dark);
      this.box(x - w / 2 + 2.1, 1.12, back + 8.5, .42, .05, .28, this.glowCool);
      this.lamp(x - w / 2 + 2.85, .87, back + 8.5);
      // Water cooler on opposite flank
      this.solid(x + w / 2 - 1.2, .72, back + 9.2, .56, .98, .56, this.fabricCream);
      this.box(x + w / 2 - 1.2, 1.44, back + 9.2, .42, .46, .42, this.windowGlass);
      this.addFan(x, z - 2, 1.9);
      this.addClock(x + w / 2 - .36, 2.35, z - 2, -Math.PI / 2);
      this.plant(x - w / 2 + 1.1, back + 1.4, .9);
    } else if (use === 'office') {
      // --- Coastal Offices: modern coastal studio ---
      this.box(x - 1.2, .244, back + 4.4, 5.2, .022, 4.0, this.rugOffice);
      this.solid(x - 2, .69, back + 3, 2.6, .92, 1.2, this.woodLight);
      this.box(x - 2, 1.18, back + 3, 2.68, .1, 1.26, this.dark);
      this.box(x - 2.55, 1.56, back + 2.7, .98, .66, .1, this.dark);
      this.box(x - 2.55, 1.56, back + 2.76, .84, .52, .035, this.screenTeal);
      this.box(x - 1.4, 1.56, back + 2.7, .92, .62, .1, this.dark);
      this.box(x - 1.4, 1.56, back + 2.76, .78, .48, .035, this.screenAmber);
      this.lamp(x - 3.0, 1.23, back + 3.1);
      this.chair(x - 2, back + 1.95, 1, this.fabricTeal);
      // Credenza & frosted glass divider on right side
      this.solid(x + 2.3, .75, back + 2.1, 2.4, 1.0, .75, this.woodDark);
      this.box(x + 2.3, 1.95, back + 2.1, 2.4, 1.35, .08, this.windowGlass);
      // Wall art behind desk
      this.box(x - 1.6, 2.1, back + .38, 2.6, 1.25, .08, this.dark);
      this.box(x - 1.6, 2.1, back + .43, 2.35, 1.04, .04, (Math.round(x + z) & 1) ? this.artCoast : this.artAbstract);
      // Extra workstations on wide buildings
      if (w >= 24) {
        for (const s of [-1, 1]) {
          const dx = x + s * (w / 2 - 4.2), dz = z - 2.5;
          this.solid(dx, .68, dz, 2.1, .9, 1.05, this.woodLight);
          this.box(dx, 1.48, dz - .2, .95, .62, .09, this.dark);
          this.box(dx, 1.48, dz - .14, .82, .48, .035, s < 0 ? this.screenTeal : this.screenAmber);
          this.chair(dx, dz + .95, -1, this.fabricSlate);
        }
      }
      // Filing cabinets & waiting corner
      this.solid(x + w / 2 - 1.15, 1.05, back + 5.8, .75, 1.65, 2.2, this.steel);
      this.plant(x - w / 2 + 1.15, back + 1.3, 1.15);
      this.addFan(x, z - 1.5, 1.55);
      this.addClock(x + 2.3, 2.4, back + .42, 0);
    } else {
      // --- Marina Market: stocked coastal convenience store ---
      // Rear backlit beverage cooler bank
      this.solid(x + .9, 1.38, back + .85, Math.min(w - 6, 7.6), 2.3, .9, this.dark);
      const doors = Math.max(3, Math.floor(Math.min(w - 6, 7.6) / 1.45));
      for (let i = 0; i < doors; i++) {
        const cx = x + .9 - ((doors - 1) * 1.25) / 2 + i * 1.25;
        this.box(cx, 1.38, back + 1.32, 1.02, 1.95, .05, this.fridgeGlow);
        for (const yy of [.85, 1.35, 1.85])
          this.box(cx, yy, back + 1.36, .84, .22, .04, this.productMats[(i + Math.round(yy * 2)) % this.productMats.length]);
      }
      // Dual stocked grocery shelving aisles flanking central walkway
      for (const s of [-1, 1]) {
        const xx = x + s * (w / 2 - 1.1);
        this.solid(xx, 1.12, back + 5.4, .92, 1.82, 5.2, this.woodDark);
        for (const yy of [.65, 1.18, 1.72]) for (let i = 0; i < 5; i++) {
          const mat = this.productMats[(i + Math.round(yy * 3) + (s > 0 ? 2 : 0)) % this.productMats.length];
          this.box(xx - s * .42, yy, back + 3.4 + i * .96, .24, .28 + (i % 2) * .08, .68, mat);
        }
      }
      // Checkout counter with conveyor strip, register screen & scanner
      this.solid(x - 2.6, .69, back + 3.2, 2.6, .92, 1.15, this.wood);
      this.box(x - 2.6, 1.19, back + 3.2, 2.7, .1, 1.22, this.dark);
      this.box(x - 2.1, 1.25, back + 3.2, 1.25, .03, .55, this.trim); // Conveyor belt
      this.box(x - 3.25, 1.48, back + 3.2, .52, .44, .38, this.dark);
      this.box(x - 3.25, 1.5, back + 3.41, .4, .28, .03, this.screenTeal);
      // Specials chalkboard menu
      this.box(x - w / 2 + .36, 2.15, z - 2.5, .08, 1.25, 2.1, this.woodDark);
      this.box(x - w / 2 + .41, 2.15, z - 2.5, .04, 1.08, 1.9, this.artMenu);
      // Warm hanging pendant accent bars over counter
      this.box(x - 2.6, 2.85, back + 3.2, .05, 1.15, .05, this.dark);
      this.box(x - 2.6, 2.28, back + 3.2, .72, .22, .72, this.glowCoral);
      // Shopping basket stack
      this.box(x + 2.8, .44, front - 3.5, .65, .42, .48, this.fabricCoral);
      this.box(x + 2.8, .68, front - 3.5, .68, .12, .52, this.dark);
      this.addFan(x, z - 1.0, 1.35);
      this.addClock(x + w / 2 - .36, 2.4, z - 2.5, -Math.PI / 2);
    }

    // Side benches / seating along the outer flanks leave the central aisle clear.
    for (const s of [-1, 1]) {
      const xx = x + s * (w / 2 - 1.1);
      this.solid(xx, .45, z + 2.5, .7, .43, 2.8, this.wood);
      this.box(xx, .69, z + 2.5, .67, .12, 2.7, use === 'market' ? this.fabricCoral : use === 'office' ? this.fabricSlate : this.fabricTeal);
    }
    return building;
  }

  inside(p: THREE.Vector3) {
    return this.buildings.find(b => Math.abs(p.x - b.center.x) < b.width / 2 - .2 && Math.abs(p.z - b.center.z) < b.depth / 2 - .2 && p.y < 3.4);
  }

  update(p: THREE.Vector3, dt = 1 / 60, time = 0) {
    const b = this.inside(p);
    const targetIntensity = b ? (b.use === 'market' ? 56 : b.use === 'office' ? 50 : b.use === 'mission' ? 46 : 52) : 0;
    this.light.intensity = THREE.MathUtils.damp(this.light.intensity, targetIntensity, 7, dt);
    this.fillLight.intensity = THREE.MathUtils.damp(this.fillLight.intensity, b ? 22 : 0, 7, dt);
    if (b) {
      this.targetColor.setHex(b.use === 'home' ? 0xffcf96 : b.use === 'mission' ? 0x9de6e0 : b.use === 'office' ? 0xfff0d9 : 0xffe4bc);
      this.lightColor.lerp(this.targetColor, Math.min(1, dt * 6));
      this.light.color.copy(this.lightColor);
      this.light.position.set(p.x, 2.95, p.z);
      this.fillLight.position.set(b.center.x, 2.5, b.center.z - b.depth * .2);
    }
    // Spin nearby ceiling fans.
    for (const fan of this.fans) {
      if (fan.pos.distanceToSquared(p) < 2600) fan.hub.rotation.y += dt * fan.speed;
    }
    // Swing interior door leaves open wider as player approaches entrance.
    for (const door of this.doors) {
      const dSq = door.pos.distanceToSquared(p);
      if (dSq > 900) continue;
      const target = dSq < 28 ? 1.0 : .32;
      door.open = THREE.MathUtils.damp(door.open, target, 6.5, dt);
      door.pivot.rotation.y = door.side * (.18 - door.open * .24);
    }
    // Update nearby wall clocks.
    for (const clock of this.clocks) {
      if (clock.pos.distanceToSquared(p) > 2000) continue;
      clock.minute.rotation.z = -time * .12;
      clock.hour.rotation.z = -time * .01 - 1.2;
    }
  }

  nearHomeBed(p: THREE.Vector3) { return this.home.interaction.distanceTo(p) < 2.3; }
}

export function buildingUse(gridX: number, gridZ: number, index: number): BuildingUse {
  if (index === 0 && gridX === -116 && gridZ === 0) return 'home';
  if (index === 0 && ((gridX === -116 && (gridZ === -58 || gridZ === -116)) || (gridX === -58 && gridZ === -58))) return 'mission';
  return (Math.abs(gridX + gridZ + index) % 3 === 0) ? 'market' : 'office';
}
