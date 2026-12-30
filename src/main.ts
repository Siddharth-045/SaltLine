import * as THREE from 'three';
import './hud/style.css';
import { Atmosphere, createRenderer } from './engine/render';
import { Input } from './engine/input';
import { approach, blocked, clamp, forward, right, raySolidDistance } from './engine/math';
import { City } from './world/city';
import { Caches } from './world/caches';
import { Player } from './player/controller';
import { PulseSystem } from './player/pulse';
import { Crowd } from './ai/crowd';
import { Synth } from './audio/synth';
import { Hud } from './hud/hud';
import { RouteDebug } from './world/routeDebug';
import { ImpactFx } from './world/impactFx';
import { Siren } from './audio/siren';
import type { Vehicle } from './vehicles/vehicle';

const app = document.querySelector<HTMLDivElement>('#app')!;
const renderer = createRenderer();
app.append(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, .1, 1000);
const atmosphere = new Atmosphere(scene);
const city = new City(scene);
const player = new Player(scene);
player.syncModel();
const crowd = new Crowd(scene, city.solids);
const routes = new RouteDebug(scene, crowd.graph);
const impacts = new ImpactFx(scene);
const siren = new Siren();
const caches = new Caches(scene);
const pulses = new PulseSystem(scene);
const synth = new Synth();
const input = new Input(renderer.domElement);
const hud = new Hud(app);
let car: Vehicle | undefined;
let paused = false, debug = false, time = 0, accumulator = 0;
let cameraFree = 0, hurtCooldown = 0, skidTimer = 0, dustTimer = 0;
let fps = 60, hudTimer = 0;
const step = 1 / 60;

function setPaused(value: boolean) {
  paused = value; accumulator = 0; input.clear(); input.takeMouse();
  if (value && document.pointerLockElement) document.exitPointerLock();
}
hud.onResume = () => {
  synth.unlock(); setPaused(false);
  const lock = renderer.domElement.requestPointerLock();
  if (lock && typeof lock.catch === 'function') lock.catch(() => {});
};
hud.onRestart = () => location.reload();
hud.onAudio = () => { synth.enabled = !synth.enabled; hud.setAudio(synth.enabled); synth.unlock(); };
window.addEventListener('keydown', e => {
  synth.unlock(); siren.unlock();
  if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); setPaused(!paused); }
  if (e.code === 'F3' && !e.repeat) { e.preventDefault(); debug = !debug; routes.group.visible = debug; }
});
window.addEventListener('mousedown', () => { synth.unlock(); siren.unlock(); });
let wasLocked = false;
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (wasLocked && !locked && !paused) setPaused(true);
  wasLocked = locked;
});
window.addEventListener('blur', () => { if (!paused) setPaused(true); });
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

function enterOrExit() {
  if (!input.consume('KeyE')) return;
  if (car) {
    const r = right(car.yaw);
    let exit: THREE.Vector3 | undefined;
    for (const side of [1, -1, 2, -2]) {
      const p = car.position.clone().addScaledVector(r, side * 2);
      if (!blocked(p, .35, 1.8, city.solids)) { exit = p; break; }
    }
    if (!exit) return;
    player.position.copy(exit); player.position.y = 0; player.yaw = car.yaw;
    player.cameraYaw = car.yaw; car.occupied = false;
    car.velocity.set(0, 0, 0); car.speed = 0; car.sync(0); car = undefined;
    player.model.group.visible = true; player.syncModel(); synth.cue('enter');
  } else {
    let nearest: Vehicle | undefined, distance = 4.2;
    for (const v of crowd.vehicles) {
      const d = v.position.distanceTo(player.position);
      if (d < distance && v.health > 0) { nearest = v; distance = d; }
    }
    if (!nearest) return;
    car = nearest; const occupied = crowd.claim(car); player.model.group.visible = false;
    player.cameraYaw = car.yaw; player.pitch = -.08; cameraFree = 0;
    crowd.crime(occupied ? 12 : 4, car.position); synth.cue('enter');
  }
}

function simulate(dt: number) {
  time += dt;
  if (input.consume('KeyC')) {
    atmosphere.hours = atmosphere.hours < 12 ? 17.8 : atmosphere.hours < 20 ? 22.5 : 9;
  }
  enterOrExit();
  hurtCooldown = Math.max(0, hurtCooldown - dt);
  skidTimer -= dt; dustTimer -= dt;
  if (car) {
    const throttle = Number(input.down('KeyW') || input.down('ArrowUp')) - Number(input.down('KeyS') || input.down('ArrowDown'));
    const steering = Number(input.down('KeyD') || input.down('ArrowRight')) - Number(input.down('KeyA') || input.down('ArrowLeft'));
    car.drive(dt, throttle, steering, false, input.down('Space'), city.solids);
    const [mx, my] = input.takeMouse();
    if (Math.abs(mx) + Math.abs(my) > 0) {
      player.cameraYaw += mx * .0022; player.pitch = clamp(player.pitch - my * .0022, -.6, .5); cameraFree = 1.8;
    }
    cameraFree = Math.max(0, cameraFree - dt);
    if (cameraFree === 0) player.cameraYaw += Math.atan2(Math.sin(car.yaw - player.cameraYaw), Math.cos(car.yaw - player.cameraYaw)) * Math.min(1, dt * 3);
    player.position.copy(car.position);
    if (input.consume('KeyT')) synth.toggleRadio();
    if (input.consume('KeyH')) car.headlights = !car.headlights;
    crowd.resolvePlayerCollision(car);
    if (skidTimer <= 0 && Math.abs(car.speed) > 7 && (input.down('Space') || Math.abs(car.steer) > .65)) {
      impacts.skid(car.position, car.yaw, car.speed); skidTimer = .045;
    }
    if (dustTimer <= 0) {
      if (Math.abs(car.speed) > 5 && crowd.graph.nearestRoadPoint(car.position).distance > 8)
        impacts.impact(car.position, 3, false);
      dustTimer = .22;
    }
  } else {
    player.update(dt, input, city.solids);
    if (hurtCooldown <= 0) {
      const impact = crowd.footImpact(player.position);
      if (impact > 0) { player.health = Math.max(0, player.health - impact * 1.5); hurtCooldown = 1.2; }
    }
  }
  if (!car && input.firing) {
    if (pulses.fire(player.view(input, city.solids), player, crowd, city.solids)) synth.cue('pulse');
  }
  crowd.update(dt, player.position, car);
  for (const event of crowd.takeImpacts()) {
    impacts.impact(event.position, event.strength); synth.cue('hit');
  }
  impacts.update(dt);
  const collected = caches.update(dt, time, player.position);
  if (collected) { player.cash += collected * 250; synth.cue('collect'); }
  if (hurtCooldown === 0) player.health = Math.min(100, player.health + dt * 2);
  if (player.health <= 0) {
    if (car) { car.occupied = false; car = undefined; }
    player.position.set(-113.3, 0, 30); player.health = 100; player.cash = Math.max(0, player.cash - 100);
    player.cameraYaw = player.yaw = -.16; player.cover = false; player.model.group.visible = true; player.syncModel();
    hurtCooldown = 3;
  }
  pulses.update(dt);
  input.endFrame();
}

function driveCamera(dt: number) {
  if (!car) { player.camera(camera, input, city.solids, dt); return; }
  const f = forward(player.cameraYaw), r = right(player.cameraYaw);
  const anchor = car.position.clone().add(new THREE.Vector3(0, 1.15, 0));
  const offset = f.clone().multiplyScalar(-7.2 - Math.abs(car.speed) * .065).addScaledVector(r, .55);
  offset.y = 2.5 - Math.sin(player.pitch) * 5;
  const length = offset.length(), dir = offset.normalize();
  const limit = raySolidDistance(anchor, dir, city.solids, length + .2);
  camera.position.copy(anchor).addScaledVector(dir, Math.max(.4, Math.min(length, limit - .2)));
  const look = anchor.clone().addScaledVector(f, 7); look.y += .4 + Math.sin(player.pitch) * 6;
  camera.lookAt(look); camera.fov = approach(camera.fov, 65 + Math.abs(car.speed) * .22, 4, dt); camera.updateProjectionMatrix();
}

let previous = performance.now();
driveCamera(1 / 60);
renderer.setAnimationLoop((now: number) => {
  const dt = clamp((now - previous) / 1000, 0, .1); previous = now;
  if (dt > 0) fps = approach(fps, 1 / dt, 3, dt);
  // Escape can be delivered while the pointer is unlocked, so clear menu keystrokes while paused.
  if (!paused) {
    accumulator += dt;
    while (accumulator >= step) { simulate(step); accumulator -= step; }
  } else { accumulator = 0; input.clear(); }
  if (!paused) {
    driveCamera(dt);
    if (impacts.shake > .001) {
      const shake = new THREE.Vector3(Math.sin(time * 83), Math.cos(time * 71), 0)
        .multiplyScalar(impacts.shake).applyQuaternion(camera.quaternion);
      camera.position.add(shake);
    }
    atmosphere.update(dt, player.position);
  }
  siren.update(crowd.pursuit.distanceTo(player.position), paused || !synth.enabled);
  synth.update(!!car, car?.speed ?? 0, paused);
  hudTimer -= dt;
  if (hudTimer <= 0) {
    hud.update({ player, car, crowd, caches, hours: atmosphere.hours, paused, debug, fps,
      locked: input.locked, radio: synth.station, camera });
    hudTimer = .075;
  }
  renderer.render(scene, camera);
});
