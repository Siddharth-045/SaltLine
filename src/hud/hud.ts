import * as THREE from 'three';
import type { Player } from '../player/controller';
import type { Vehicle } from '../vehicles/vehicle';
import type { Crowd } from '../ai/crowd';
import type { Caches } from '../world/caches';

const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2-6.2 3.2 1.2-6.8-5-4.9 6.9-1z"/></svg>';
const sun = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17h18M6 14a6 6 0 0 1 12 0M12 2v3M3.5 6l2.2 2.2M20.5 6l-2.2 2.2M2 12h2M20 12h2"/></svg>';
const logo = '<svg viewBox="0 0 42 42" aria-hidden="true"><path d="M3 25 20 5h18L21 25H3Zm0 10 8-9h19l-8 9H3Z" fill="currentColor"/><path d="m25 35 12-14" stroke="currentColor" stroke-width="2"/></svg>';
export interface HudState {
  player: Player; car?: Vehicle; crowd: Crowd; caches: Caches; hours: number;
  paused: boolean; debug: boolean; fps: number; locked: boolean; radio: string; camera: THREE.Camera;
}
export class Hud {
  root: HTMLDivElement;
  private radar: HTMLCanvasElement;
  private nodes = new Map<string, HTMLElement>();
  onResume = () => {};
  onRestart = () => {};
  onAudio = () => {};
  constructor(parent: HTMLElement) {
    this.root = document.createElement('div'); this.root.className = 'hud';
    this.root.innerHTML = `
      <header class="brand"><div class="brand-mark">${logo}</div><div><div class="brand-name">SALTLINE</div><div class="brand-sub">COASTAL SANDBOX</div></div></header>
      <div class="clock panel">${sun}<div><strong id="clock-time">17:48</strong><small id="clock-period">GOLDEN HOUR</small></div></div>
      <section class="activity panel"><div class="eyebrow"><span class="tiny-diamond"></span> FIELD ACTIVITY <span class="activity-index">/ 01</span></div>
        <h1>Signal recovery</h1><p id="activity-text">Collect the three street caches.</p>
        <div class="progress"><i></i><i></i><i></i><span id="progress-text">0 / 3</span></div>
      </section>
      <div class="reticle" id="reticle"><i></i><b></b></div>
      <div class="waypoint" id="waypoint"><span>◇</span><strong id="waypoint-distance"></strong></div>
      <section class="radar-wrap"><div class="radar-heading"><span><i></i> RADAR</span><small>LOCAL GRID</small></div>
        <canvas id="radar" width="420" height="340"></canvas><div class="radar-footer"><span>N <b id="heading">000°</b></span><span id="mode">ON FOOT</span></div>
      </section>
      <div class="key-guide" id="key-guide"></div>
      <section class="status panel">
        <div class="status-top"><span class="eyebrow">WANTED</span><div class="stars">${star}${star}${star}</div></div>
        <div class="status-line"><div><small>CASH</small><strong class="cash" id="cash">$1,250</strong></div>
          <div class="ammo-block"><small id="equipment-label">PULSE</small><strong id="ammo">12 <em>/ 72</em></strong></div></div>
        <div class="health-label"><span id="health-label">HEALTH</span><b id="health-value">100</b></div>
        <div class="health-track"><i id="health-bar"></i></div>
      </section>
      <div class="debug panel" id="debug"></div>
      <div class="pause" id="pause" hidden><section class="pause-card">
        <div class="eyebrow"><span class="tiny-diamond"></span> SALTLINE / SESSION</div><h2>Paused</h2>
        <p>Coastal sandbox</p><div class="controls-list">
        <span>Move</span><b>W A S D</b><span>Look</span><b>Mouse</b><span>Sprint / jump</span><b>Shift / Space</b>
        <span>Aim / pulse</span><b>RMB / LMB</b><span>Cover stance / reload</span><b>Q / R</b>
        <span>Enter or exit vehicle</span><b>E</b><span>Handbrake / radio</span><b>Space / T</b>
        <span>Headlights / debug routes</span><b>H / F3</b><span>Cycle time of day</span><b>C</b></div>
        <button id="resume">Resume session <span>→</span></button>
        <div class="pause-actions"><button id="audio-toggle">Audio on</button><button id="restart">Restart</button></div>
      </section></div>`;
    parent.append(this.root);
    this.radar = this.root.querySelector('#radar')!;
    for (const el of this.root.querySelectorAll<HTMLElement>('[id]')) this.nodes.set(el.id, el);
    this.node('resume').onclick = () => this.onResume();
    this.node('restart').onclick = () => this.onRestart();
    this.node('audio-toggle').onclick = () => this.onAudio();
  }
  private node(id: string) { return this.nodes.get(id)!; }
  setAudio(enabled: boolean) { this.node('audio-toggle').textContent = enabled ? 'Audio on' : 'Audio off'; }
  update(s: HudState) {
    const { player: p, car, crowd, caches } = s;
    const hour = Math.floor(s.hours), minute = Math.floor((s.hours % 1) * 60);
    this.node('clock-time').textContent = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    this.node('clock-period').textContent = hour >= 19 || hour < 6 ? 'NIGHT' : hour >= 16 ? 'GOLDEN HOUR' : 'DAYLIGHT';
    this.node('cash').textContent = '$' + Math.floor(p.cash).toLocaleString('en-US');
    this.node('ammo').innerHTML = car ? `${Math.round(Math.abs(car.speed) * 3.6)} <em>km/h</em>` : `${p.ammo} <em>/ ${p.reserve}</em>`;
    this.node('equipment-label').textContent = car ? 'SPEED' : p.reloading > 0 ? 'RELOADING' : 'PULSE';
    const health = car ? car.health : p.health;
    this.node('health-label').textContent = car ? 'VEHICLE' : 'HEALTH';
    this.node('health-value').textContent = String(Math.ceil(health));
    this.node('health-bar').style.width = health + '%';
    this.node('health-bar').classList.toggle('danger', health < 35);
    this.root.querySelectorAll('.stars svg').forEach((el, i) => el.classList.toggle('active', i < crowd.heat));
    this.root.querySelectorAll('.progress i').forEach((el, i) => el.classList.toggle('done', i < caches.count));
    this.node('progress-text').textContent = `${caches.count} / 3`;
    this.node('activity-text').textContent = caches.count === 3 ? 'All caches recovered. Free roam active.' : 'Collect the three street caches.';
    this.node('mode').textContent = car ? s.radio.toUpperCase() : p.cover ? 'COVER' : 'ON FOOT';
    this.node('pause').hidden = !s.paused;
    this.node('debug').style.display = s.debug ? 'block' : 'none';
    if (s.debug) {
      const heat = crowd.heatSystem;
      this.node('debug').innerHTML = `<strong>${Math.round(s.fps)} FPS · ${crowd.aiCount} AI</strong>
        <span>Pursuit ${heat.state} · ${crowd.pursuit.units.length} units</span>
        <span>Heat ${heat.value.toFixed(1)} · unseen ${heat.unseen.toFixed(1)} s</span>
        <span class="route-key"><i></i> Roads <i></i> Sidewalks</span>`;
    }
    this.node('reticle').classList.toggle('hit', p.lastHit > 0);
    this.node('reticle').style.display = car || s.paused ? 'none' : '';
    const guide = car
      ? '<kbd>W S</kbd> Drive <kbd>Space</kbd> Drift <kbd>E</kbd> Exit <kbd>T</kbd> Radio <kbd>H</kbd> Lights'
      : s.locked
        ? '<kbd>W A S D</kbd> Move <kbd>Shift</kbd> Sprint <kbd>E</kbd> Vehicle <kbd>Esc</kbd> Menu'
        : '<kbd>Click</kbd> Capture mouse <span class="guide-divider"></span> <kbd>W A S D</kbd> Move <kbd>E</kbd> Vehicle <kbd>Esc</kbd> Menu';
    if (this.node('key-guide').innerHTML !== guide) this.node('key-guide').innerHTML = guide;
    const heading = ((p.cameraYaw * 180 / Math.PI) % 360 + 360) % 360;
    this.node('heading').textContent = String(Math.round(heading) % 360).padStart(3, '0') + '°';
    this.drawRadar(p.position, p.cameraYaw, crowd, caches);
    const waypoint = this.node('waypoint');
    if (caches.next && !s.paused) {
      const projected = caches.next.clone().add(new THREE.Vector3(0, 3.1, 0)).project(s.camera);
      const dist = caches.next.distanceTo(p.position);
      const visible = projected.z < 1 && projected.z > -1 && Math.abs(projected.x) < .94 && Math.abs(projected.y) < .9;
      waypoint.style.display = visible ? 'flex' : 'none';
      waypoint.style.left = (projected.x * .5 + .5) * 100 + '%';
      waypoint.style.top = (-projected.y * .5 + .5) * 100 + '%';
      this.node('waypoint-distance').textContent = Math.round(dist) + ' m';
    } else waypoint.style.display = 'none';
  }
  private drawRadar(p: THREE.Vector3, yaw: number, crowd: Crowd, caches: Caches) {
    const c = this.radar.getContext('2d')!, w = this.radar.width, h = this.radar.height, scale = 1.45;
    c.clearRect(0, 0, w, h); c.fillStyle = '#12232c'; c.fillRect(0, 0, w, h);
    c.save(); c.translate(w / 2, h / 2); c.scale(scale, scale); c.translate(-p.x, -p.z);
    c.fillStyle = '#1b3946'; c.fillRect(-600, -600, 451, 1200);
    c.fillStyle = '#34434a'; c.fillRect(-149, -600, 13, 1200);
    c.fillStyle = '#24323b';
    for (let x = -116; x < 174; x += 58) for (let z = -232; z < 232; z += 58) c.fillRect(x + 8, z + 8, 42, 42);
    c.strokeStyle = '#3d515b'; c.lineWidth = .6;
    for (let x = -116; x < 174; x += 58) for (let z = -232; z < 232; z += 58) c.strokeRect(x + 11, z + 11, 36, 36);
    for (const car of crowd.vehicles) {
      c.fillStyle = car.police ? '#fa7081' : '#597480'; c.fillRect(car.position.x - 1, car.position.z - 1, 2, 2);
    }
    if (caches.next) {
      c.fillStyle = '#6de7d8'; c.beginPath(); c.arc(caches.next.x, caches.next.z, 2.7, 0, Math.PI * 2); c.fill();
    }
    c.restore();
    c.strokeStyle = '#54717c55'; c.lineWidth = 1;
    c.beginPath(); c.arc(w / 2, h / 2, 55, 0, Math.PI * 2); c.stroke();
    c.save(); c.translate(w / 2, h / 2); c.rotate(yaw);
    c.fillStyle = '#8df7e6'; c.beginPath(); c.moveTo(0, -13); c.lineTo(9, 9); c.lineTo(0, 5); c.lineTo(-9, 9); c.closePath(); c.fill(); c.restore();
  }
}
