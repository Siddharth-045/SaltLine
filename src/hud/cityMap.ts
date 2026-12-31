import type * as THREE from 'three';
import type { Interiors } from '../world/interiors';
import type { Coast } from '../world/coast';
import type { Caches } from '../world/caches';

export class CityMap {
  readonly element: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private zoom = 1.5;
  private center = { x: 0, z: 0 };
  private scale = 1;
  private drag?: { x: number; y: number };
  onClose = () => {};
  constructor(parent: HTMLElement, private interiors: Interiors, private coast: Coast, private missions: Caches) {
    this.element = document.createElement('div'); this.element.className = 'city-map'; this.element.hidden = true;
    this.element.innerHTML = `<section class="map-card" aria-label="City map">
      <header><div><div class="eyebrow">SALTLINE / NAVIGATION</div><h2>City map</h2></div><button data-action="close">Close · M</button></header>
      <div class="map-view"><canvas aria-label="Interactive city map"></canvas></div>
      <footer><div class="map-legend"><span>▲ You</span><span>◆ Home</span><span>● Mission</span></div>
      <div class="map-tools"><button data-action="center">Center</button><button data-action="out" aria-label="Zoom out">−</button>
      <b class="map-zoom"></b><button data-action="in" aria-label="Zoom in">+</button></div></footer>
      <p class="map-help">Drag to pan · Scroll or use + / − to zoom</p></section>`;
    parent.append(this.element); this.canvas = this.element.querySelector('canvas')!;
    this.element.querySelectorAll<HTMLButtonElement>('button').forEach(b => b.onclick = () => {
      const action = b.dataset.action;
      if (action === 'close') this.onClose();
      if (action === 'in') this.changeZoom(1.3);
      if (action === 'out') this.changeZoom(1/1.3);
      if (action === 'center') { this.center.x = this.player.x; this.center.z = this.player.z; }
      this.draw();
    });
    this.canvas.addEventListener('wheel', e => {
      e.preventDefault(); const r=this.canvas.getBoundingClientRect();
      this.changeZoom(e.deltaY < 0 ? 1.18 : 1/1.18, e.clientX-r.left, e.clientY-r.top); this.draw();
    }, { passive: false });
    this.canvas.addEventListener('pointerdown', e => {
      this.drag={x:e.clientX,y:e.clientY}; this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', e => {
      if (!this.drag) return;
      this.center.x -= (e.clientX-this.drag.x)/this.scale; this.center.z -= (e.clientY-this.drag.y)/this.scale;
      this.drag={x:e.clientX,y:e.clientY}; this.draw();
    });
    const end=()=>{this.drag=undefined;};
    this.canvas.addEventListener('pointerup',end); this.canvas.addEventListener('pointercancel',end);
    window.addEventListener('resize',()=>this.draw());
  }
  private player = { x: 0, z: 0, yaw: 0 };
  open(p: THREE.Vector3, yaw: number) {
    this.player={x:p.x,z:p.z,yaw}; this.center={x:p.x,z:p.z}; this.element.hidden=false; this.draw();
  }
  close() { this.element.hidden=true; }
  update(p: THREE.Vector3, yaw: number) {
    const changed=this.player.x!==p.x || this.player.z!==p.z || this.player.yaw!==yaw;
    this.player={x:p.x,z:p.z,yaw}; if (changed && !this.element.hidden) this.draw();
  }
  changeZoom(factor: number, x?: number, y?: number) {
    const old=this.scale, rect=this.canvas.getBoundingClientRect();
    const dx=(x ?? rect.width/2)-rect.width/2, dy=(y ?? rect.height/2)-rect.height/2;
    this.zoom=Math.max(.65,Math.min(5,this.zoom*factor));
    const next=old*this.zoom/this.lastZoom; this.lastZoom=this.zoom; this.scale=next;
    this.center.x += dx/old-dx/next; this.center.z += dy/old-dy/next;
  }
  private lastZoom=1.5;
  draw() {
    if (this.element.hidden) return;
    const r=this.canvas.getBoundingClientRect(), w=r.width, h=r.height;
    if (!w || !h) return;
    const dpr=Math.min(2,devicePixelRatio || 1);
    this.canvas.width=Math.round(w*dpr); this.canvas.height=Math.round(h*dpr);
    const c=this.canvas.getContext('2d')!; c.scale(dpr,dpr);
    this.scale=Math.min(w/735,h/505)*this.zoom; this.lastZoom=this.zoom;
    const sx=(x:number)=>w/2+(x-this.center.x)*this.scale, sy=(z:number)=>h/2+(z-this.center.z)*this.scale;
    const rect=(x:number,z:number,dx:number,dz:number,color:string)=>{c.fillStyle=color;c.fillRect(sx(x),sy(z),dx*this.scale,dz*this.scale);};
    c.fillStyle='#173946'; c.fillRect(0,0,w,h);
    rect(-149,-250,335,500,'#34434b'); rect(-149,-250,13,500,'#827b69');
    for (const b of this.interiors.buildings) {
      rect(b.center.x-b.width/2-2,b.center.z-b.depth/2-2,b.width+4,b.depth+4,'#52616a');
      rect(b.center.x-b.width/2,b.center.z-b.depth/2,b.width,b.depth,'#64737c');
    }
    c.fillStyle='#647c68';
    for (const i of this.coast.islands) { c.beginPath();c.ellipse(sx(i.x),sy(i.z),i.rx*this.scale,i.rz*this.scale,0,0,Math.PI*2);c.fill(); }
    const marker=(x:number,z:number,symbol:string,color:string,label:string)=>{
      const a=sx(x),b=sy(z); c.font='bold 15px sans-serif'; c.textAlign='center';c.fillStyle='#12232b';
      c.beginPath();c.arc(a,b,11,0,Math.PI*2);c.fill();c.fillStyle=color;c.fillText(symbol,a,b+5);
      c.textAlign='left';c.font='bold 10px sans-serif';c.fillText(label,a+14,b+3);
    };
    const home=this.interiors.home; marker(home.entrance.x,home.entrance.z,'◆','#85efda','HOME');
    const target=this.missions.nextEntrance;
    if (target) marker(target.x,target.z,'●','#ffc087',`MISSION ${this.missions.count+1}`);
    c.save();c.translate(sx(this.player.x),sy(this.player.z));c.rotate(this.player.yaw);
    c.fillStyle='#b3fff0';c.beginPath();c.moveTo(0,-11);c.lineTo(8,8);c.lineTo(0,4);c.lineTo(-8,8);c.closePath();c.fill();c.restore();
    this.element.querySelector('.map-zoom')!.textContent=`${Math.round(this.zoom*100)}%`;
  }
}
