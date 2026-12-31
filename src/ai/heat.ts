import * as THREE from 'three';
import type { Solid } from '../engine/math';
import { raySolidDistance } from '../engine/math';

export type PursuitState = 'CHASE' | 'SEARCH' | 'EVADING';
export const HEAT_CONFIG = {
  max: 100, thresholds: [1, 25, 60], units: [0, 1, 3, 5],
  sightRange: 75, sightInterval: .2, decayDelay: 5, decayPerSecond: 2.4, searchTime: 8
} as const;

export class Heat {
  value = 0;
  stars = 0;
  unseen = 0;
  state: PursuitState = 'EVADING';
  readonly lastKnown = new THREE.Vector3();
  private sightTimer = 0;
  private visible = false;
  private buildings: Solid[];
  constructor(solids: Solid[]) { this.buildings = solids.filter(s => s.kind === 'building'); }
  clear() {
    this.value=0; this.stars=0; this.unseen=0; this.state='EVADING';
    this.sightTimer=0; this.visible=false; this.lastKnown.set(0,0,0);
  }
  offense(amount: number, position: THREE.Vector3) {
    this.value = Math.min(HEAT_CONFIG.max, this.value + amount);
    this.unseen = 0; this.lastKnown.copy(position); this.refreshStars();
  }
  private refreshStars() {
    this.stars = this.value >= HEAT_CONFIG.thresholds[2] ? 3 :
      this.value >= HEAT_CONFIG.thresholds[1] ? 2 : this.value >= HEAT_CONFIG.thresholds[0] ? 1 : 0;
  }
  canSee(from: THREE.Vector3, player: THREE.Vector3) {
    const origin = from.clone().add(new THREE.Vector3(0, 1.2, 0));
    const direction = player.clone().add(new THREE.Vector3(0, 1.2, 0)).sub(origin);
    const distance = direction.length();
    if (distance > HEAT_CONFIG.sightRange) return false;
    if (distance < .1) return true;
    return raySolidDistance(origin, direction.normalize(), this.buildings, distance) >= distance - .5;
  }
  update(dt: number, player: THREE.Vector3, units: THREE.Vector3[]) {
    if (this.stars === 0) {
      this.unseen = 0; this.visible = false; this.state = 'EVADING'; return;
    }
    this.sightTimer -= dt;
    if (this.sightTimer <= 0) {
      this.visible = this.stars > 0 && units.some(p => this.canSee(p, player));
      this.sightTimer = HEAT_CONFIG.sightInterval;
    }
    if (this.visible && this.stars > 0) { this.unseen = 0; this.lastKnown.copy(player); }
    else this.unseen += dt;
    if (this.unseen > HEAT_CONFIG.decayDelay) {
      this.value = Math.max(0, this.value - HEAT_CONFIG.decayPerSecond * dt);
      this.refreshStars();
    }
    this.state = this.stars === 0 ? 'EVADING' : this.visible ? 'CHASE' :
      this.unseen < HEAT_CONFIG.searchTime ? 'SEARCH' : 'EVADING';
  }
  get desiredUnits() { return HEAT_CONFIG.units[this.stars]; }
}
