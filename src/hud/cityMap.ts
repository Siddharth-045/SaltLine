import * as THREE from 'three';
import type { Interiors } from '../world/interiors';
import type { Coast } from '../world/coast';
import type { Caches } from '../world/caches';
import type { Vehicle } from '../vehicles/vehicle';

export class CityMap {
  readonly element: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private zoom = 1.5;
  private center = { x: 0, z: 0 };
  private scale = 1;
  private drag?: { x: number; y: number; startX: number; startY: number; moved: boolean };
  private lastZoom = 1.5;
  private player = { x: 0, z: 0, yaw: 0 };
  pin?: THREE.Vector3;
  personalCar?: Vehicle;
  onClose = () => {};
  onPinChange: (pin?: THREE.Vector3) => void = () => {};

  constructor(parent: HTMLElement, private interiors: Interiors, private coast: Coast, private missions: Caches) {
    this.element = document.createElement('div'); this.element.className = 'city-map'; this.element.hidden = true;
    this.element.innerHTML = `<section class="map-card" aria-label="City map">
      <header><div><div class="eyebrow">SALTLINE / NAVIGATION</div><h2>City map</h2></div><button data-action="close">Close · M</button></header>
      <div class="map-view"><canvas aria-label="Interactive city map"></canvas></div>
      <footer><div class="map-legend"><span>▲ You</span><span>◆ Home</span><span>● Mission</span><span class="legend-pin">★ Pin</span><span class="legend-car">■ Your car</span></div>
      <div class="map-tools"><button data-action="clear-pin">Clear pin</button><button data-action="center">Center</button><button data-action="out" aria-label="Zoom out">−</button>
      <b class="map-zoom"></b><button data-action="in" aria-label="Zoom in">+</button></div></footer>
      <p class="map-help">Click map to mark a waypoint · Right-click to clear · Drag to pan · Scroll or + / − to zoom</p></section>`;
    parent.append(this.element); this.canvas = this.element.querySelector('canvas')!;
    this.element.querySelectorAll<HTMLButtonElement>('button').forEach(b => b.onclick = () => {
      const action = b.dataset.action;
      if (action === 'close') this.onClose();
      if (action === 'in') this.changeZoom(1.3);
      if (action === 'out') this.changeZoom(1 / 1.3);
      if (action === 'center') { this.center.x = this.player.x; this.center.z = this.player.z; }
      if (action === 'clear-pin') this.setPin(undefined);
      this.draw();
    });
    this.canvas.addEventListener('wheel', e => {
      e.preventDefault(); const r = this.canvas.getBoundingClientRect();
      this.changeZoom(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX - r.left, e.clientY - r.top); this.draw();
    }, { passive: false });
    this.canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      this.drag = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false };
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', e => {
      if (!this.drag) return;
      const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
      if (Math.hypot(e.clientX - this.drag.startX, e.clientY - this.drag.startY) > 6) this.drag.moved = true;
      if (this.drag.moved) {
        this.center.x -= dx / this.scale;
        this.center.z -= dy / this.scale;
        this.draw();
      }
      this.drag.x = e.clientX; this.drag.y = e.clientY;
    });
    const end = (e: PointerEvent) => {
      if (!this.drag) return;
      const wasClick = !this.drag.moved;
      this.drag = undefined;
      if (wasClick) {
        const r = this.canvas.getBoundingClientRect();
        const wx = this.center.x + (e.clientX - r.left - r.width / 2) / this.scale;
        const wz = this.center.z + (e.clientY - r.top - r.height / 2) / this.scale;
        const groundY = this.coast.canWalk(wx, wz) ? this.coast.heightAt(wx, wz) : .23;
        this.setPin(new THREE.Vector3(Math.max(-550, Math.min(185, wx)), groundY, Math.max(-245, Math.min(245, wz))));
        this.draw();
      }
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', () => { this.drag = undefined; });
    this.canvas.addEventListener('contextmenu', e => {
      e.preventDefault();
      if (this.pin) { this.setPin(undefined); this.draw(); }
    });
    window.addEventListener('resize', () => this.draw());
  }

  setPin(pin?: THREE.Vector3) {
    this.pin = pin ? pin.clone() : undefined;
    const clearBtn = this.element.querySelector<HTMLButtonElement>('[data-action="clear-pin"]');
    if (clearBtn) clearBtn.disabled = !this.pin;
    this.onPinChange(this.pin);
  }

  open(p: THREE.Vector3, yaw: number) {
    this.player = { x: p.x, z: p.z, yaw }; this.center = { x: p.x, z: p.z };
    const clearBtn = this.element.querySelector<HTMLButtonElement>('[data-action="clear-pin"]');
    if (clearBtn) clearBtn.disabled = !this.pin;
    this.element.hidden = false; this.draw();
  }
  close() { this.element.hidden = true; }
  update(p: THREE.Vector3, yaw: number) {
    const changed = this.player.x !== p.x || this.player.z !== p.z || this.player.yaw !== yaw;
    this.player = { x: p.x, z: p.z, yaw }; if (changed && !this.element.hidden) this.draw();
  }
  changeZoom(factor: number, x?: number, y?: number) {
    const old = this.scale, rect = this.canvas.getBoundingClientRect();
    const dx = (x ?? rect.width / 2) - rect.width / 2, dy = (y ?? rect.height / 2) - rect.height / 2;
    this.zoom = Math.max(.65, Math.min(5, this.zoom * factor));
    const next = old * this.zoom / this.lastZoom; this.lastZoom = this.zoom; this.scale = next;
    this.center.x += dx / old - dx / next; this.center.z += dy / old - dy / next;
  }
  draw() {
    if (this.element.hidden) return;
    const r = this.canvas.getBoundingClientRect(), w = r.width, h = r.height;
    if (!w || !h) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    const c = this.canvas.getContext('2d')!; c.scale(dpr, dpr);
    this.scale = Math.min(w / 735, h / 505) * this.zoom; this.lastZoom = this.zoom;
    const sx = (x: number) => w / 2 + (x - this.center.x) * this.scale, sy = (z: number) => h / 2 + (z - this.center.z) * this.scale;
    const rect = (x: number, z: number, dx: number, dz: number, color: string) => { c.fillStyle = color; c.fillRect(sx(x), sy(z), dx * this.scale, dz * this.scale); };
    c.fillStyle = '#173946'; c.fillRect(0, 0, w, h);
    rect(-149, -250, 335, 500, '#34434b'); rect(-149, -250, 13, 500, '#827b69');
    for (const b of this.interiors.buildings) {
      rect(b.center.x - b.width / 2 - 2, b.center.z - b.depth / 2 - 2, b.width + 4, b.depth + 4, '#52616a');
      rect(b.center.x - b.width / 2, b.center.z - b.depth / 2, b.width, b.depth, '#64737c');
    }
    c.fillStyle = '#647c68';
    for (const i of this.coast.islands) { c.beginPath(); c.ellipse(sx(i.x), sy(i.z), i.rx * this.scale, i.rz * this.scale, 0, 0, Math.PI * 2); c.fill(); }

    // Dashed route line from player to custom waypoint pin.
    if (this.pin) {
      c.save();
      c.strokeStyle = 'rgba(255, 212, 112, .75)';
      c.lineWidth = 2;
      c.setLineDash([6, 6]);
      c.beginPath(); c.moveTo(sx(this.player.x), sy(this.player.z)); c.lineTo(sx(this.pin.x), sy(this.pin.z)); c.stroke();
      c.restore();
    }

    const marker = (x: number, z: number, symbol: string, color: string, label: string) => {
      const a = sx(x), b = sy(z); c.font = 'bold 14px sans-serif'; c.textAlign = 'center'; c.fillStyle = '#12232b';
      c.beginPath(); c.arc(a, b, 11, 0, Math.PI * 2); c.fill(); c.fillStyle = color; c.fillText(symbol, a, b + 5);
      c.textAlign = 'left'; c.font = 'bold 10px sans-serif'; c.fillText(label, a + 14, b + 3);
    };
    const home = this.interiors.home; marker(home.entrance.x, home.entrance.z, '◆', '#85efda', 'HOME');
    const target = this.missions.nextEntrance;
    if (target) marker(target.x, target.z, '●', '#ffc087', `MISSION ${this.missions.count + 1}`);
    if (this.personalCar && this.personalCar.health > 0) {
      marker(this.personalCar.position.x, this.personalCar.position.z, '■', '#5cf5e0', 'YOUR CAR');
    }
    if (this.pin) {
      const d = Math.round(Math.hypot(this.pin.x - this.player.x, this.pin.z - this.player.z));
      marker(this.pin.x, this.pin.z, '★', '#ffd470', `PIN · ${d}m`);
    }
    c.save(); c.translate(sx(this.player.x), sy(this.player.z)); c.rotate(this.player.yaw);
    c.fillStyle = '#b3fff0'; c.beginPath(); c.moveTo(0, -11); c.lineTo(8, 8); c.lineTo(0, 4); c.lineTo(-8, 8); c.closePath(); c.fill(); c.restore();
    this.element.querySelector('.map-zoom')!.textContent = `${Math.round(this.zoom * 100)}%`;
  }
}
