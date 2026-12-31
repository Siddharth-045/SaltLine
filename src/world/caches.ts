import * as THREE from 'three';
import type { Interiors } from './interiors';
import { createCampaign, CAMPAIGN_TOTAL, type Mission } from './campaign';
import type { Coast } from './coast';

export class Caches {
  readonly missions: Mission[];
  readonly total = CAMPAIGN_TOTAL;
  count = 0;
  stage = 0;
  scanProgress = 0;
  lastReward = 0;
  private scanning = false;
  private marker = new THREE.Group();
  private core: THREE.Mesh;
  private halo: THREE.Mesh;
  private baseRing: THREE.Mesh;
  constructor(scene: THREE.Scene, interiors: Interiors, coast?: Coast) {
    this.missions = createCampaign(interiors, coast);
    const glow = new THREE.MeshStandardMaterial({ color: 0x67f2e6, emissive: 0x35bfb8, emissiveIntensity: 2 });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x67f2e6, transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide });
    this.halo = new THREE.Mesh(new THREE.TorusGeometry(.32, .035, 6, 20), glow);
    this.halo.rotation.x = Math.PI / 2; this.halo.position.y = 1.55; this.marker.add(this.halo);
    this.core = new THREE.Mesh(new THREE.OctahedronGeometry(.16), glow);
    this.core.position.y = 1.82; this.marker.add(this.core);
    this.baseRing = new THREE.Mesh(new THREE.RingGeometry(.55, .72, 24), ringMat);
    this.baseRing.rotation.x = -Math.PI / 2; this.baseRing.position.y = .06;
    this.marker.add(this.baseRing);
    scene.add(this.marker); this.syncMarker();
  }
  get current() { return this.missions[this.count]; }
  get stop() { return this.current?.stops[this.stage]; }
  get next() { return this.stop?.position; }
  get nextEntrance() { return this.stop?.entrance; }
  get complete() { return this.count >= this.total; }
  private syncMarker() {
    this.marker.visible = !!this.next;
    if (this.next) this.marker.position.copy(this.next);
  }
  restore(count: number, stage: number) {
    this.count = Math.max(0, Math.min(this.total, Math.floor(Number.isFinite(count) ? count : 0)));
    this.stage = this.current ? Math.max(0, Math.min(this.current.stops.length - 1, Math.floor(Number.isFinite(stage) ? stage : 0))) : 0;
    this.scanning = false; this.scanProgress = 0; this.syncMarker();
  }
  private advance(): 1 | 2 {
    this.scanning = false; this.scanProgress = 0;
    if (this.stage + 1 < this.current.stops.length) { this.stage++; this.syncMarker(); return 1; }
    this.lastReward = this.current.reward; this.count++; this.stage = 0; this.syncMarker(); return 2;
  }
  interact(p: THREE.Vector3): 0 | 1 | 2 {
    if (!this.stop || this.stop.position.distanceTo(p) >= 2.4) return 0;
    if (this.stop.seconds) { this.scanning = true; return 0; }
    return this.advance();
  }
  update(dt: number, time: number, p: THREE.Vector3, onFoot: boolean): 0 | 1 | 2 {
    const scanBoost = this.scanning ? 2.4 : 1;
    this.core.rotation.y += dt * 1.8 * scanBoost;
    this.core.rotation.x = Math.sin(time * 2.2) * .28;
    this.core.position.y = 1.82 + Math.sin(time * 2.4 * scanBoost) * .09;
    this.halo.rotation.z += dt * 1.2 * scanBoost;
    this.halo.scale.setScalar(1 + Math.sin(time * 3 * scanBoost) * .08);
    this.baseRing.scale.setScalar(.95 + Math.sin(time * 2.8 * scanBoost) * .16);
    if (!this.scanning || !this.stop) return 0;
    if (!onFoot || this.stop.position.distanceTo(p) >= 2.4) { this.scanning = false; this.scanProgress = 0; return 0; }
    this.scanProgress += dt;
    return this.scanProgress >= this.stop.seconds ? this.advance() : 0;
  }
}
