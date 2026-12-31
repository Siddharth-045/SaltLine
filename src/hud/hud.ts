import * as THREE from 'three';
import type { Player } from '../player/controller';
import type { Vehicle } from '../vehicles/vehicle';
import type { Crowd } from '../ai/crowd';
import type { Caches } from '../world/caches';
import type { Coast } from '../world/coast';
import type { Boat, Boats } from '../world/boats';
import type { Interiors } from '../world/interiors';
import { PULSE_STYLES } from '../player/pulseStyles';

const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2-6.2 3.2 1.2-6.8-5-4.9 6.9-1z"/></svg>';
const sun = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17h18M6 14a6 6 0 0 1 12 0M12 2v3M3.5 6l2.2 2.2M20.5 6l-2.2 2.2M2 12h2M20 12h2"/></svg>';
const logo = '<img src="/assets/aistudio/image_a23a73f6.png" alt="Saltline" class="brand-logo" />';
export interface HudState {
  player: Player; car?: Vehicle; personalCar?: Vehicle; boat?: Boat; boats: Boats; coast: Coast; crowd: Crowd; caches: Caches; hours: number;
  interiors: Interiors;
  pin?: THREE.Vector3;
  arrestTimer: number;
  paused: boolean; debug: boolean; fps: number; locked: boolean; radio: string; camera: THREE.Camera;
}
export class Hud {
  root: HTMLDivElement;
  private radar: HTMLCanvasElement;
  private nodes = new Map<string, HTMLElement>();
  private noticeTimer = 0;
  private barkTimer = 0;
  onResume = () => {};
  onRestart = () => {};
  onNewGame = () => {};
  onAudio = () => {};
  onVoices = () => {};
  constructor(parent: HTMLElement) {
    this.root = document.createElement('div'); this.root.className = 'hud';
    this.root.innerHTML = `
      <header class="brand"><div class="brand-mark">${logo}</div><div><div class="brand-name">SALTLINE</div><div class="brand-sub">COASTAL SANDBOX</div></div></header>
      <div class="clock panel">${sun}<div><strong id="clock-time">17:48</strong><small id="clock-period">GOLDEN HOUR</small></div></div>
      <section class="activity panel"><div class="eyebrow"><span class="tiny-diamond"></span> FIELD ACTIVITY <span class="activity-index">/ 01</span></div>
        <h1 id="mission-title">Harbor arrivals</h1><p id="activity-text">Follow the mission marker.</p>
        <div class="progress"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><span id="progress-text">0 / 105</span></div>
      </section>
      <div class="reticle" id="reticle"><i></i><b></b></div>
      <div class="coast-hint" id="coast-hint"></div><div class="bark" id="bark" hidden></div><div class="notice" id="notice" hidden></div>
      <div class="arrest-hint" id="arrest-hint" hidden></div>
      <div class="waypoint" id="waypoint"><span>◇</span><strong id="waypoint-distance"></strong></div>
      <div class="waypoint pin-waypoint" id="pin-waypoint"><span>★</span><strong id="pin-distance"></strong></div>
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
        <span>Enter / exit car or boat</span><b>E</b><span>Handbrake / radio</span><b>Space / T</b>
        <span>Headlights / horn</span><b>H / F</b><span>Recall personal car</span><b>G</b>
        <span>City map / pin</span><b>M / Click</b><span>Pulse color style</span><b>1 – 5</b><span>Cheats after 100%</span><b>` + '`' + `</b></div>
        <button id="resume">Resume session <span>→</span></button>
        <div class="pause-actions"><button id="audio-toggle">Audio on</button><button id="voice-toggle">Voices on</button><button id="restart">Reload save</button><button id="new-game">New story</button></div>
      </section></div>`;
    parent.append(this.root);
    this.radar = this.root.querySelector('#radar')!;
    for (const el of this.root.querySelectorAll<HTMLElement>('[id]')) this.nodes.set(el.id, el);
    this.node('resume').onclick = () => this.onResume();
    this.node('restart').onclick = () => this.onRestart();
    this.node('new-game').onclick = () => this.onNewGame();
    this.node('audio-toggle').onclick = () => this.onAudio();
    this.node('voice-toggle').onclick = () => this.onVoices();
  }
  private node(id: string) { return this.nodes.get(id)!; }
  setAudio(enabled: boolean) { this.node('audio-toggle').textContent = enabled ? 'Audio on' : 'Audio off'; }
  setVoices(enabled: boolean) { this.node('voice-toggle').textContent = enabled ? 'Voices on' : 'Voices off'; }
  notify(message: string) {
    const el = this.node('notice'); el.textContent = message; el.hidden = false;
    window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => { el.hidden = true; }, 2800);
  }
  showBark(speaker: string, text: string) {
    const el = this.node('bark');
    el.innerHTML = `<strong>${speaker}</strong> ${text}`;
    el.hidden = false;
    window.clearTimeout(this.barkTimer);
    this.barkTimer = window.setTimeout(() => { el.hidden = true; }, 2600);
  }
  update(s: HudState) {
    const { player: p, car, boat, crowd, caches } = s;
    const hour = Math.floor(s.hours), minute = Math.floor((s.hours % 1) * 60);
    this.node('clock-time').textContent = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    this.node('clock-period').textContent = hour >= 19 || hour < 6 ? 'NIGHT' : hour >= 16 ? 'GOLDEN HOUR' : 'DAYLIGHT';
    this.node('cash').textContent = '$' + Math.floor(p.cash).toLocaleString('en-US');
    this.node('ammo').innerHTML = boat ? `${Math.round(Math.abs(boat.speed) * 1.944)} <em>kn</em>` : car ? `${Math.round(Math.abs(car.speed) * 3.6)} <em>km/h</em>` : `${p.ammo} <em>/ ${p.reserve}</em>`;
    this.node('equipment-label').textContent = boat ? 'SPEED' : car ? 'SPEED' : p.reloading > 0 ? 'RELOADING' : PULSE_STYLES[p.pulseStyle].name.toUpperCase();
    const health = car ? car.health : p.health;
    this.node('health-label').textContent = car ? 'VEHICLE' : 'HEALTH';
    this.node('health-value').textContent = String(Math.ceil(health));
    this.node('health-bar').style.width = health + '%';
    this.node('health-bar').classList.toggle('danger', health < 35);
    this.root.querySelectorAll('.stars svg').forEach((el, i) => el.classList.toggle('active', i < crowd.heat));
    this.root.querySelectorAll('.progress i').forEach((el, i) => el.classList.toggle('done', (i+1)*15 <= caches.count));
    this.node('progress-text').textContent = `${caches.count} / ${caches.total}`;
    this.node('mission-title').textContent = caches.current?.title ?? 'Campaign complete';
    this.node('activity-text').textContent = caches.complete ? '100% complete. Press ` for cheats.'
      : `${caches.current.chapter} · ${caches.stop?.action} (${caches.stage+1}/${caches.current.stops.length})`;
    const arrest=this.node('arrest-hint'); arrest.hidden=s.arrestTimer<=0;
    arrest.textContent=`ARREST RISK · ${Math.ceil(3-s.arrestTimer)}s · Move away to escape`;
    this.node('mode').textContent = boat ? 'MARINE' : car ? s.radio.toUpperCase() : p.cover ? 'COVER' : 'ON FOOT';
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
    this.node('reticle').style.display = car || boat || s.paused ? 'none' : '';
    const nearTerminal = !!caches.next && caches.next.distanceTo(p.position)<2.4;
    const nearBed = s.interiors.nearHomeBed(p.position);
    const guide = !car && !boat && nearTerminal ? `<kbd>E</kbd> ${caches.stop?.action} <kbd>M</kbd> Map${caches.scanProgress ? ` · ${Math.floor(caches.scanProgress/(caches.stop?.seconds || 1)*100)}%` : ''}`
      : !car && !boat && nearBed ? '<kbd>E</kbd> Rest at home <kbd>M</kbd> Map'
      : boat ? '<kbd>W S</kbd> Throttle <kbd>A D</kbd> Steer <kbd>E</kbd> Land <kbd>T</kbd> Radio <kbd>M</kbd> Map'
      : !car && s.boats.nearest(p.position) ? '<kbd>E</kbd> Board boat <kbd>W A S D</kbd> Move <kbd>Esc</kbd> Menu'
      : car
      ? '<kbd>W S</kbd> Drive <kbd>Space</kbd> Drift <kbd>E</kbd> Exit <kbd>T</kbd> Radio <kbd>H</kbd> Lights'
      : s.locked
        ? '<kbd>W A S D</kbd> Move <kbd>Shift</kbd> Sprint <kbd>E</kbd> Interact <kbd>M</kbd> Map <kbd>Esc</kbd> Menu'
        : '<kbd>Click</kbd> Capture mouse <span class="guide-divider"></span> <kbd>W A S D</kbd> Move <kbd>E</kbd> Interact <kbd>M</kbd> Map';
    if (this.node('key-guide').innerHTML !== guide) this.node('key-guide').innerHTML = guide;
    const heading = ((p.cameraYaw * 180 / Math.PI) % 360 + 360) % 360;
    this.node('heading').textContent = String(Math.round(heading) % 360).padStart(3, '0') + '°';
    const marinaDistance = Math.hypot(p.position.x + 200, p.position.z - 20);
    const hint = this.node('coast-hint');
    hint.style.display = !car && !boat && !s.paused && p.position.x > -190 && marinaDistance < 170 ? 'block' : 'none';
    hint.textContent = `MARINA PIER · ${Math.round(marinaDistance)} m WEST`;
    this.drawRadar(p.position, p.cameraYaw, crowd, caches, s);
    const waypoint = this.node('waypoint');
    if (caches.next && !s.paused) {
      const inside = s.interiors.inside(p.position);
      const target = inside && inside.entrance.distanceTo(caches.nextEntrance!) < .1 ? caches.next : caches.nextEntrance!;
      const projected = target.clone().add(new THREE.Vector3(0, 3.1, 0)).project(s.camera);
      const dist = target.distanceTo(p.position);
      const visible = projected.z < 1 && projected.z > -1 && Math.abs(projected.x) < .94 && Math.abs(projected.y) < .9;
      waypoint.style.display = visible ? 'flex' : 'none';
      waypoint.style.left = (projected.x * .5 + .5) * 100 + '%';
      waypoint.style.top = (-projected.y * .5 + .5) * 100 + '%';
      this.node('waypoint-distance').textContent = Math.round(dist) + ' m';
    } else waypoint.style.display = 'none';
    const pinEl = this.node('pin-waypoint');
    if (s.pin && !s.paused) {
      const projected = s.pin.clone().add(new THREE.Vector3(0, 3.4, 0)).project(s.camera);
      const dist = Math.hypot(s.pin.x - p.position.x, s.pin.z - p.position.z);
      const visible = projected.z < 1 && projected.z > -1 && Math.abs(projected.x) < .94 && Math.abs(projected.y) < .9;
      pinEl.style.display = visible ? 'flex' : 'none';
      pinEl.style.left = (projected.x * .5 + .5) * 100 + '%';
      pinEl.style.top = (-projected.y * .5 + .5) * 100 + '%';
      this.node('pin-distance').textContent = Math.round(dist) + ' m';
    } else pinEl.style.display = 'none';
  }
  private drawRadar(p: THREE.Vector3, yaw: number, crowd: Crowd, caches: Caches, state: HudState) {
    const c = this.radar.getContext('2d')!, w = this.radar.width, h = this.radar.height, scale = 1.45;
    c.clearRect(0, 0, w, h); c.fillStyle = '#12232c'; c.fillRect(0, 0, w, h);
    c.save(); c.translate(w / 2, h / 2); c.scale(scale, scale); c.translate(-p.x, -p.z);
    c.fillStyle = '#1b3946'; c.fillRect(-600, -600, 451, 1200);
    c.fillStyle = '#34434a'; c.fillRect(-149, -600, 13, 1200);
    c.fillStyle = '#687c67';
    for (const island of state.coast.islands) {
      c.beginPath(); c.ellipse(island.x, island.z, island.rx, island.rz, 0, 0, Math.PI * 2); c.fill();
    }
    c.fillStyle = '#a7c9c5';
    for (const boat of state.boats.boats) c.fillRect(boat.position.x - 1, boat.position.z - 2, 2, 4);
    c.fillStyle = '#24323b';
    for (const b of state.interiors.buildings) c.fillRect(b.center.x-b.width/2,b.center.z-b.depth/2,b.width,b.depth);
    c.strokeStyle = '#3d515b'; c.lineWidth = .6;
    for (let x = -116; x < 174; x += 58) for (let z = -232; z < 232; z += 58) c.strokeRect(x + 11, z + 11, 36, 36);
    for (const car of crowd.vehicles) {
      if (car === state.personalCar) continue;
      c.fillStyle = car.police ? '#fa7081' : '#597480'; c.fillRect(car.position.x - 1, car.position.z - 1, 2, 2);
    }
    if (state.personalCar && state.personalCar.health > 0) {
      c.fillStyle = '#5cf5e0'; c.fillRect(state.personalCar.position.x - 1.8, state.personalCar.position.z - 1.8, 3.6, 3.6);
    }
    if (caches.nextEntrance) {
      c.fillStyle = '#6de7d8'; c.beginPath(); c.arc(caches.nextEntrance.x, caches.nextEntrance.z, 2.7, 0, Math.PI * 2); c.fill();
    }
    if (state.pin) {
      c.fillStyle = '#ffd470';
      c.beginPath(); c.moveTo(state.pin.x, state.pin.z - 3.6); c.lineTo(state.pin.x + 3.2, state.pin.z);
      c.lineTo(state.pin.x, state.pin.z + 3.6); c.lineTo(state.pin.x - 3.2, state.pin.z); c.closePath(); c.fill();
    }
    const home = state.interiors.home.entrance;
    c.fillStyle = '#8df7e6'; c.fillRect(home.x - 2, home.z - 2, 4, 4);
    c.restore();
    c.strokeStyle = '#54717c55'; c.lineWidth = 1;
    c.beginPath(); c.arc(w / 2, h / 2, 55, 0, Math.PI * 2); c.stroke();
    c.save(); c.translate(w / 2, h / 2); c.rotate(yaw);
    c.fillStyle = '#8df7e6'; c.beginPath(); c.moveTo(0, -13); c.lineTo(9, 9); c.lineTo(0, 5); c.lineTo(-9, 9); c.closePath(); c.fill(); c.restore();
  }
}
