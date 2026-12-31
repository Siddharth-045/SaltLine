import * as THREE from 'three';
import { Input } from '../engine/input';
import { approach, clamp, forward, right, moveBody, raySolidDistance, type Solid } from '../engine/math';
import { ActorModel } from './actor';
import type { Coast } from '../world/coast';
import { PULSE_STYLES } from './pulseStyles';

export class Player {
  position = new THREE.Vector3(-113.3, 0, 30);
  velocity = new THREE.Vector3();
  yaw = -.42;
  cameraYaw = -.42;
  pitch = .02;
  health = 100;
  cash = 1250;
  ammo = 12;
  reserve = 72;
  cover = false;
  reloading = 0;
  fireCooldown = 0;
  lastHit = 0;
  pulseStyle = 0;
  model = new ActorModel();
  private vertical = 0;
  private grounded = true;
  private speed = 0;
  private phase = 0;
  private animTime = 0;
  private landTimer = 0;
  private recoilTimer = 0;
  private interactTimer = 0;
  private restTimer = 0;
  private hurtTimer = 0;
  private turnBank = 0;
  private lastMoving = false;
  private lastSprint = false;
  private cameraDistance = 6.4;
  private coverNormal = new THREE.Vector3();
  constructor(scene: THREE.Scene) { scene.add(this.model.group); }
  triggerRecoil() { this.recoilTimer = .22; }
  triggerInteract() { this.interactTimer = .55; }
  triggerRest() { this.restTimer = .9; }
  triggerHurt() { this.hurtTimer = .42; }
  relocate(position: THREE.Vector3, yaw = 0) {
    this.position.copy(position); this.yaw = this.cameraYaw = yaw; this.pitch = .02;
    this.velocity.set(0, 0, 0); this.vertical = 0; this.grounded = true; this.speed = 0;
    this.cover = false; this.landTimer = this.recoilTimer = this.interactTimer = this.restTimer = this.hurtTimer = 0;
    this.model.group.visible = true; this.syncModel();
  }
  update(dt: number, input: Input, solids: Solid[], coast?: Coast) {
    this.animTime += dt;
    this.landTimer = Math.max(0, this.landTimer - dt);
    this.recoilTimer = Math.max(0, this.recoilTimer - dt);
    this.interactTimer = Math.max(0, this.interactTimer - dt);
    this.restTimer = Math.max(0, this.restTimer - dt);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    const [mx, my] = input.takeMouse();
    this.cameraYaw += mx * .0022;
    this.pitch = clamp(this.pitch - my * .0022, -.85, .65);
    this.cameraDistance = approach(this.cameraDistance, input.aiming ? 3.1 : 6.4, 10, dt);
    if (input.consume('KeyQ')) {
      if (this.cover) this.cover = false;
      else {
        const nearby = this.nearestCover(solids);
        if (nearby) { this.cover = true; this.coverNormal.copy(nearby); }
      }
    }
    if (this.cover && !this.nearestCover(solids)) this.cover = false;
    for (let i = 0; i < PULSE_STYLES.length; i++) if (input.consume(`Digit${i + 1}`)) this.pulseStyle = i;
    if (input.consume('KeyR') && !this.reloading && this.ammo < 12 && this.reserve > 0) this.reloading = 1.45;
    const wasReloading = this.reloading > 0;
    this.reloading = Math.max(0, this.reloading - dt);
    if (wasReloading && this.reloading === 0) {
      const n = Math.min(12 - this.ammo, this.reserve); this.ammo += n; this.reserve -= n;
    }
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.lastHit = Math.max(0, this.lastHit - dt);
    const f = forward(this.cameraYaw), r = right(this.cameraYaw);
    const z = Number(input.down('KeyW') || input.down('ArrowUp')) - Number(input.down('KeyS') || input.down('ArrowDown'));
    const x = Number(input.down('KeyD') || input.down('ArrowRight')) - Number(input.down('KeyA') || input.down('ArrowLeft'));
    const dir = f.multiplyScalar(z).addScaledVector(r, x);
    if (this.cover) dir.addScaledVector(this.coverNormal, -dir.dot(this.coverNormal));
    if (dir.lengthSq() > 1) dir.normalize();
    const moving = dir.lengthSq() > .01;
    const sprint = input.down('ShiftLeft') && !input.aiming && !this.cover && moving;
    const targetSpeed = this.cover ? 1.6 : input.aiming ? 2.5 : sprint ? 7.2 : 4.2;
    this.speed = approach(this.speed, moving ? targetSpeed : 0, 12, dt);
    this.velocity.copy(dir).multiplyScalar(this.speed);
    const previous = this.position.clone();
    moveBody(this.position, this.velocity.x * dt, this.velocity.z * dt, .34, 1.8, solids);
    this.position.x = clamp(this.position.x, coast ? -550 : -185, 184);
    this.position.z = clamp(this.position.z, -241, 241);
    if (coast && !coast.canWalk(this.position.x, this.position.z)) {
      this.position.x = previous.x; this.position.z = previous.z;
    }
    const ground = coast?.heightAt(this.position.x, this.position.z) ?? 0;
    const wasGrounded = this.grounded;
    if (this.grounded && this.position.y - ground < .3) this.position.y = ground;
    if (input.consume('Space') && this.grounded && !this.cover) { this.vertical = 5.4; this.grounded = false; }
    this.vertical -= 15 * dt; this.position.y += this.vertical * dt;
    if (this.position.y <= ground) {
      if (!wasGrounded && this.vertical < -2.4) this.landTimer = .28;
      this.position.y = ground; this.vertical = 0; this.grounded = true;
    } else if (this.position.y > ground + .06) this.grounded = false;
    const prevYaw = this.yaw;
    if (input.aiming || input.firing) this.yaw = this.cameraYaw;
    else if (this.cover) this.yaw = Math.atan2(-this.coverNormal.x, this.coverNormal.z);
    else if (moving) {
      const desired = Math.atan2(dir.x, -dir.z);
      this.yaw += Math.atan2(Math.sin(desired - this.yaw), Math.cos(desired - this.yaw)) * Math.min(1, dt * 12);
    }
    const yawDelta = Math.atan2(Math.sin(this.yaw - prevYaw), Math.cos(this.yaw - prevYaw));
    this.turnBank = approach(this.turnBank, clamp(yawDelta * 8, -1, 1), 10, dt);
    this.lastMoving = moving;
    this.lastSprint = sprint;
    this.phase += dt * (sprint ? 12.5 : 8.2) * (moving && this.grounded ? 1 : 0);
    this.syncModel(moving ? (sprint ? 1.25 : .78) : 0, input.aiming || input.firing, dt);
  }
  private nearestCover(solids: Solid[]) {
    let distance = 1.6, normal: THREE.Vector3 | undefined;
    for (const { box } of solids) {
      if (box.max.y < .7 || box.min.y > this.position.y + 1.2) continue;
      const dx = this.position.x - clamp(this.position.x, box.min.x, box.max.x);
      const dz = this.position.z - clamp(this.position.z, box.min.z, box.max.z);
      const d = Math.hypot(dx, dz);
      if (d > .01 && d < distance) { distance = d; normal = new THREE.Vector3(dx / d, 0, dz / d); }
    }
    return normal;
  }
  syncModel(movement = 0, aiming = false, dt = 1 / 60) {
    this.model.group.position.copy(this.position);
    this.model.group.rotation.y = -this.yaw;
    this.model.animate(this.phase, movement, aiming, this.cover, {
      dt,
      time: this.animTime,
      sprint: this.lastSprint,
      airborne: !this.grounded,
      vertical: this.vertical,
      land: this.landTimer / .28,
      recoil: this.recoilTimer / .22,
      reload: this.reloading > 0 ? 1 - this.reloading / 1.45 : 0,
      interact: this.interactTimer / .55,
      rest: this.restTimer / .9,
      hurt: this.hurtTimer / .42,
      bank: this.turnBank,
      pulseColor: (PULSE_STYLES[this.pulseStyle] ?? PULSE_STYLES[0]).beam,
    });
  }
  view(input: Input, solids: Solid[]) {
    const f = forward(this.cameraYaw), r = right(this.cameraYaw);
    const bob = this.grounded && this.lastMoving
      ? Math.sin(this.phase * 2) * (this.lastSprint ? .055 : .026)
      : 0;
    const landDip = Math.sin((this.landTimer / .28) * Math.PI) * .12;
    const anchor = this.position.clone().add(new THREE.Vector3(0, 1.55 + bob - landDip, 0));
    const offset = f.clone().multiplyScalar(-this.cameraDistance)
      .addScaledVector(r, input.aiming ? .8 : 1.05);
    offset.y = (input.aiming ? .55 : 1.15) - Math.sin(this.pitch) * this.cameraDistance;
    const length = offset.length(), direction = offset.clone().normalize();
    const limit = raySolidDistance(anchor, direction, solids, length + .22);
    const position = anchor.clone().addScaledVector(direction, Math.max(.35, Math.min(length, limit - .22)));
    const look = anchor.clone().addScaledVector(f, input.aiming ? 14 : 8);
    look.y += Math.sin(this.pitch) * 8 + this.recoilTimer * .45;
    return { position, look };
  }
  camera(camera: THREE.PerspectiveCamera, input: Input, solids: Solid[], dt: number) {
    const { position, look } = this.view(input, solids);
    camera.position.copy(position); camera.lookAt(look);
    const fov = input.aiming ? 53 : this.lastSprint ? 69 : 65;
    camera.fov = approach(camera.fov, fov + this.recoilTimer * 9, 9, dt); camera.updateProjectionMatrix();
  }
}
