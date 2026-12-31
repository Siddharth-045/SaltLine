import * as THREE from 'three';
import { Crowd } from '../ai/crowd';
import { raySolidDistance, type Solid } from '../engine/math';
import { Player } from './controller';
import type { Vehicle } from '../vehicles/vehicle';
import { PULSE_STYLES } from './pulseStyles';

interface Effect { object: THREE.Object3D; life: number; max: number; velocity?: THREE.Vector3 }
export class PulseSystem {
  private effects: Effect[] = [];
  private lineGeometry = new THREE.CylinderGeometry(.018, .035, 1, 6);
  private sparkGeometry = new THREE.SphereGeometry(.045, 5, 4);
  private ringGeometry = new THREE.TorusGeometry(.19, .018, 6, 18);
  private crossGeometry = new THREE.OctahedronGeometry(.18);
  private materials = PULSE_STYLES.map(style => ({
    beam: new THREE.MeshBasicMaterial({ color: style.beam, transparent: true, opacity: .9 }),
    spark: new THREE.MeshBasicMaterial({ color: style.spark }),
    mark: new THREE.MeshBasicMaterial({ color: style.beam, transparent: true, opacity: .75 })
  }));
  constructor(private scene: THREE.Scene) {}
  fire(view: { position: THREE.Vector3; look: THREE.Vector3 }, player: Player, crowd: Crowd, solids: Solid[], car?: Vehicle) {
    if (player.fireCooldown > 0 || player.reloading > 0 || player.ammo <= 0) return false;
    player.ammo--; player.fireCooldown = .25;
    const ray = new THREE.Ray(view.position, view.look.clone().sub(view.position).normalize());
    const worldDistance = raySolidDistance(ray.origin, ray.direction, solids, 65);
    const target = crowd.raycast(ray.origin, ray.direction, worldDistance, car);
    const distance = target?.distance ?? worldDistance;
    const end = ray.at(distance, new THREE.Vector3());
    const emitterPos = !car ? player.model.getEmitterWorldPosition(new THREE.Vector3()) : undefined;
    const start = emitterPos ?? player.position.clone().add(new THREE.Vector3(0, car ? 1.3 : 1.34, 0));
    if (car) start.copy(car.position).add(new THREE.Vector3(0, 1.3, 0));
    else player.triggerRecoil();
    const delta = end.clone().sub(start), length = delta.length();
    const style = PULSE_STYLES[player.pulseStyle] ?? PULSE_STYLES[0];
    const palette = this.materials[player.pulseStyle] ?? this.materials[0];
    const muzzle = new THREE.Mesh(this.ringGeometry, palette.mark);
    muzzle.position.copy(start); muzzle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ray.direction);
    muzzle.scale.setScalar(.55);
    this.scene.add(muzzle); this.effects.push({ object: muzzle, life: .11, max: .11 });
    const line = new THREE.Mesh(this.lineGeometry, palette.beam);
    line.position.copy(start).addScaledVector(delta, .5);
    line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    line.scale.y = length; this.scene.add(line);
    this.effects.push({ object: line, life: .095, max: .095 });
    if (distance < 64) {
      const mark = new THREE.Mesh(style.shape === 'ring' ? this.ringGeometry : this.crossGeometry, palette.mark);
      mark.position.copy(end); mark.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ray.direction);
      this.scene.add(mark); this.effects.push({ object: mark, life: .22, max: .22 });
      for (let i = 0; i < 8; i++) {
        const s = new THREE.Mesh(this.sparkGeometry, palette.spark);
        s.position.copy(end); this.scene.add(s);
        this.effects.push({ object: s, life: .36, max: .36,
          velocity: new THREE.Vector3((Math.random() - .5) * 5.5, Math.random() * 4.2, (Math.random() - .5) * 5.5) });
      }
    }
    if (target) { target.apply(); player.lastHit = .25; }
    const nearby = crowd.startle(player.position);
    crowd.crime(nearby ? 5 : 1.5, player.position);
    return true;
  }
  update(dt: number) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i]; e.life -= dt;
      if (e.life <= 0) { this.scene.remove(e.object); this.effects.splice(i, 1); continue; }
      const ratio = e.life / e.max;
      if (e.velocity) {
        e.object.position.addScaledVector(e.velocity, dt); e.velocity.y -= dt * 9;
        e.object.scale.setScalar(ratio);
      } else if (e.object instanceof THREE.Mesh && e.object.geometry === this.ringGeometry) {
        e.object.scale.setScalar(.55 + (1 - ratio) * 1.45);
      }
    }
  }
}
