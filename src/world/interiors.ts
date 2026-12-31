import * as THREE from 'three';
import type { Solid } from '../engine/math';

type AddBox = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material) => void;
export type BuildingUse = 'home' | 'mission' | 'office' | 'market';
export interface Building {
  center: THREE.Vector3; width: number; depth: number; entrance: THREE.Vector3; interaction: THREE.Vector3; use: BuildingUse;
}
const material = (color: number, emissive = 0, intensity = 0) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: .78 });
function sign(label: string, color: string) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 80;
  const c = canvas.getContext('2d')!; c.fillStyle = '#182b35'; c.fillRect(0,0,512,80);
  c.strokeStyle = color; c.lineWidth = 3; c.strokeRect(3,3,506,74);
  c.fillStyle = color; c.font = 'bold 38px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label,256,41,480);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .7 });
}

export class Interiors {
  readonly buildings: Building[] = [];
  readonly missions: Building[] = [];
  home!: Building;
  private wall = material(0x69747b);
  private plaster = material(0x978d80);
  private floor = material(0x685b52);
  private wood = material(0x76513d);
  private dark = material(0x283742);
  private fabric = material(0x436f75);
  private glow = material(0xbde9e0, 0x73cfc5, 1.5);
  private window = new THREE.MeshStandardMaterial({ color: 0x59818c, metalness: .45, roughness: .24, emissive: 0x233d46, emissiveIntensity: .4 });
  private signs: Record<BuildingUse, THREE.Material>;
  private light = new THREE.PointLight(0xffd6a0, 0, 22, 2);
  constructor(scene: THREE.Scene, private solids: Solid[], private box: AddBox) {
    this.signs = { home: sign('HARBOR RESIDENCE', '#8cf0dd'), mission: sign('FIELD OFFICE', '#ffc28a'),
      office: sign('COASTAL OFFICES', '#8ecddd'), market: sign('MARINA MARKET', '#efb496') };
    scene.add(this.light);
  }
  private solid(x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material, kind: Solid['kind'] = 'prop') {
    this.box(x,y,z,w,h,d,mat);
    this.solids.push({ kind, box: new THREE.Box3(new THREE.Vector3(x-w/2,y-h/2,z-d/2), new THREE.Vector3(x+w/2,y+h/2,z+d/2)) });
  }
  add(x: number, z: number, w: number, d: number, height: number, use: BuildingUse, facade: THREE.Material) {
    const front = z+d/2, back = z-d/2, base = .23, ceiling = 3.5, thick = .32, door = 2.5;
    const building: Building = { center: new THREE.Vector3(x,base,z), width: w, depth: d, use,
      entrance: new THREE.Vector3(x,base,front), interaction: new THREE.Vector3(x,base,back+3.2) };
    this.buildings.push(building);
    if (use === 'home') { this.home = building; building.interaction.set(x-w/2+2.2,base,back+4); }
    if (use === 'mission') this.missions.push(building);
    // Ground floor shell, open doorway, and the solid upper storeys.
    this.solid(x,(ceiling+height+.23)/2,z,w,height+.23-ceiling,d,facade,'building');
    this.solid(x-w/2+thick/2,(base+ceiling)/2,z,thick,ceiling-base,d,this.plaster,'building');
    this.solid(x+w/2-thick/2,(base+ceiling)/2,z,thick,ceiling-base,d,this.plaster,'building');
    this.solid(x,(base+ceiling)/2,back+thick/2,w,ceiling-base,thick,this.plaster,'building');
    const wing = (w-door)/2;
    for (const s of [-1,1]) {
      this.solid(x+s*(door/2+wing/2),(base+ceiling)/2,front-thick/2,wing,ceiling-base,thick,this.plaster,'building');
      this.box(x+s*(door/2+.06),1.5,front+.02,.12,2.6,.2,this.dark);
      const wx = x+s*(door/2+wing*.52);
      this.box(wx,1.65,front+.025,wing*.78,1.95,.06,this.dark);
      this.box(wx,1.65,front+.065,wing*.73,1.78,.06,this.window);
      this.box(wx,1.65,front+.11,.065,1.8,.05,this.dark);
      // An open door leaf rests against the interior wall.
      this.box(x+s*(door/2+.12),1.42,front-.93,.09,2.35,1.72,this.wood);
    }
    this.solid(x,3.08,front-thick/2,door,.84,thick,this.plaster,'building');
    this.box(x,2.72,front+.04,door+.25,.12,.2,this.dark);
    this.box(x,3.13,front+.13,Math.min(w*.75,7),.58,.13,this.signs[use]);
    this.box(x,3.43,front+.52,Math.min(w*.78,7.3),.12,1.15,this.dark);
    this.box(x,.205,z,w-.4,.05,d-.4,this.floor);
    this.box(x,3.475,z,w-.36,.05,d-.36,this.plaster);
    for (let zz=back+2; zz<front-1; zz+=5) {
      this.box(x,3.42,zz,2.2,.045,.36,this.glow);
    }
    this.box(x,.239,front-2,2,.018,2.2,this.fabric);
    if (use === 'home') {
      const bx=x-w/2+2.2, bz=back+3;
      this.solid(bx,.46,bz,1.85,.45,2.5,this.wood);
      this.box(bx,.75,bz,1.72,.22,2.35,this.fabric); this.box(bx,.91,bz-.78,1.4,.18,.55,this.plaster);
      this.solid(x+w/2-2,.66,back+3,2.4,.85,1.15,this.wood);
      this.box(x+w/2-2,1.12,back+3,1.7,.07,.8,this.dark);
      const lounge=front-10;
      const partition=front-16, halfWall=(w-.64-2.5)/2;
      for (const s of [-1,1]) {
        this.solid(x+s*(1.25+halfWall/2),1.86,partition,halfWall,3.26,.20,this.plaster);
        const artX=x+s*(1.25+halfWall/2);
        this.box(artX,1.9,partition+.12,Math.min(2.2,halfWall-.3),1.15,.1,this.dark);
        this.box(artX,1.9,partition+.18,Math.min(2,halfWall-.5),.94,.06,this.fabric);
      }
      this.box(x,3.22,partition,2.5,.54,.2,this.plaster);
      this.box(x-2,.242,lounge,5,.022,5,this.fabric);
      this.solid(x-3.6,.48,lounge,1.05,.48,2.65,this.wood);
      this.box(x-3.55,.75,lounge,.95,.24,2.5,this.fabric);
      this.box(x-4.02,1.05,lounge,.19,.68,2.65,this.fabric);
      for (const dz of [-1.22,1.22]) this.box(x-3.55,.92,lounge+dz,.98,.38,.19,this.fabric);
      this.solid(x-1.9,.49,lounge,.95,.5,1.55,this.wood);
      this.box(x-1.9,.76,lounge,.99,.08,1.58,this.dark);
      this.box(x-1.9,.85,lounge-.35,.38,.12,.42,this.glow);
      // Wall art and shelving give the residence a furnished living area.
      this.box(x-w/2+.34,1.85,lounge,.1,1.15,2.1,this.dark);
      this.box(x-w/2+.40,1.85,lounge,.06,.94,1.85,this.fabric);
      this.box(x+w/2-1,1.08,lounge,.7,1.75,2.5,this.wood);
      for (const yy of [.7,1.25,1.8]) this.box(x+w/2-1.37,yy,lounge,.06,.07,2.3,this.dark);
    } else if (use === 'mission') {
      const tx=x, tz=back+2.1;
      this.solid(tx,.69,tz,2.1,.92,1,this.wood);
      this.box(tx,1.19,tz,1.6,.12,.78,this.dark);
      this.box(tx,1.65,tz-.18,1.25,.78,.12,this.dark);
      this.box(tx,1.65,tz-.11,1.08,.61,.035,this.glow);
      building.interaction.set(tx,base,tz+1.35);
    } else if (use === 'office') {
      this.solid(x-2,.69,back+3,2.4,.92,1.2,this.wood);
      this.box(x-2,1.18,back+3,2.45,.09,1.24,this.dark);
      this.box(x-2,1.56,back+2.7,.95,.65,.12,this.dark);
      this.box(x-2,1.56,back+2.78,.82,.51,.035,this.glow);
      this.solid(x+2,.75,back+2,2.1,1.0,.7,this.wood);
    } else {
      // Market shelving and a checkout counter flank the central aisle.
      for (const s of [-1,1]) {
        const xx=x+s*(w/2-1.1);
        this.solid(xx,1.12,back+4,.85,1.8,4.2,this.wood);
        for (const yy of [.65,1.2,1.75]) for (let i=0;i<4;i++)
          this.box(xx-s*.45,yy,back+2.5+i*.9,.19,.3,.64,i%2 ? this.fabric : this.plaster);
      }
      this.solid(x-2.4,.69,back+2.5,2.4,.92,1.1,this.wood);
      this.box(x-2.4,1.2,back+2.5,2.5,.12,1.15,this.dark);
      this.box(x-2.8,1.46,back+2.5,.48,.42,.35,this.dark);
    }
    // Benches along the sides leave the central aisle clear.
    for (const s of [-1,1]) {
      const xx=x+s*(w/2-1.1);
      this.solid(xx,.45,z, .7,.43,2.8,this.wood);
      this.box(xx,.69,z,.67,.12,2.7,this.fabric);
    }
    return building;
  }
  inside(p: THREE.Vector3) {
    return this.buildings.find(b => Math.abs(p.x-b.center.x)<b.width/2-.2 && Math.abs(p.z-b.center.z)<b.depth/2-.2 && p.y<3.4);
  }
  update(p: THREE.Vector3) {
    const b=this.inside(p);
    this.light.intensity = b ? 48 : 0;
    if (b) this.light.position.set(p.x,2.95,p.z);
  }
  nearHomeBed(p: THREE.Vector3) { return this.home.interaction.distanceTo(p) < 2.3; }
}

export function buildingUse(gridX: number, gridZ: number, index: number): BuildingUse {
  if (index === 0 && gridX === -116 && gridZ === 0) return 'home';
  if (index === 0 && ((gridX === -116 && (gridZ === -58 || gridZ === -116)) || (gridX === -58 && gridZ === -58))) return 'mission';
  return (Math.abs(gridX + gridZ + index) % 3 === 0) ? 'market' : 'office';
}
