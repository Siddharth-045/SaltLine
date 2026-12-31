import * as THREE from 'three';
import './hud/style.css';
import { Atmosphere, createRenderer } from './engine/render';
import { Input } from './engine/input';
import { approach, blocked, clamp, forward, right, raySolidDistance } from './engine/math';
import { City } from './world/city';
import { Coast, SEA_LEVEL } from './world/coast';
import { Boats, type Boat } from './world/boats';
import { Caches } from './world/caches';
import { Player } from './player/controller';
import { PulseSystem } from './player/pulse';
import { Crowd } from './ai/crowd';
import { Synth } from './audio/synth';
import { Hud } from './hud/hud';
import { CityMap } from './hud/cityMap';
import { CheatConsole } from './hud/cheats';
import { StoryDialog } from './hud/storyDialog';
import { StartScreen } from './hud/startScreen';
import { OPENING, type StoryLine } from './world/story';
import { StoryProps } from './world/storyProps';
import { SaveStore } from './engine/save';
import { PULSE_STYLES } from './player/pulseStyles';
import { RouteDebug } from './world/routeDebug';
import { ImpactFx } from './world/impactFx';
import { Siren } from './audio/siren';
import { Voices } from './audio/voices';
import { Vehicle } from './vehicles/vehicle';

const app = document.querySelector<HTMLDivElement>('#app')!;
const renderer = createRenderer();
app.append(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, .1, 1000);
const atmosphere = new Atmosphere(scene);
const city = new City(scene);
const coast = new Coast(scene, city.water, city.solids);
const boats = new Boats(scene);
const player = new Player(scene);
const homeSpawn = city.interiors.home.entrance.clone(); homeSpawn.z -= 10; homeSpawn.y = .23;
player.position.copy(homeSpawn); player.yaw = player.cameraYaw = 0;
player.syncModel();
const crowd = new Crowd(scene, city.solids);
const routes = new RouteDebug(scene, crowd.graph);
const impacts = new ImpactFx(scene);
const siren = new Siren();
const caches = new Caches(scene, city.interiors, coast);
const storyProps = new StoryProps(scene, city.interiors);
const pulses = new PulseSystem(scene);
const synth = new Synth();
const voices = new Voices();
const input = new Input(renderer.domElement);
const hud = new Hud(app);
hud.notify('Harbor Residence · Your teal car is parked outside. Press M to map/pin · G to recall.');
const cityMap = new CityMap(hud.root, city.interiors, coast, caches);
const cheats = new CheatConsole(hud.root);
const story = new StoryDialog(hud.root);
const startScreen = new StartScreen(hud.root);
const store = new SaveStore({ getItem: key => window.localStorage.getItem(key), setItem: (key,value) => window.localStorage.setItem(key,value) });

// Spawn the player's personal travel supercar neatly outside Harbor Residence.
function findCarSpot(origin: THREE.Vector3) {
  for (let dz = 7; dz <= 20; dz += 2) {
    for (const dx of [0, 4, -4, 8, -8, 12, -12]) {
      const p = new THREE.Vector3(origin.x + dx, 0, origin.z + dz);
      if (p.x < -178 || p.x > 178 || Math.abs(p.z) > 235) continue;
      if (blocked(p, 1.35, 1.6, city.solids)) continue;
      if (crowd.vehicles.some(v => v !== personalCar && v.position.distanceTo(p) < 5.5)) continue;
      return p;
    }
  }
  const road = crowd.graph.nearestRoadPoint(origin);
  return new THREE.Vector3(road.point.x, 0, road.point.z);
}
const personalCar: Vehicle = new Vehicle(scene, 0x16a2a8, new THREE.Vector3(0, 0, 0), -Math.PI / 2, false);
personalCar.position.copy(findCarSpot(city.interiors.home.entrance));
personalCar.sync(0);
crowd.parked.push(personalCar);
cityMap.personalCar = personalCar;

// 3D amber waypoint beacon for custom pins placed on the city map.
const pinBeacon = new THREE.Group();
pinBeacon.visible = false;
const pinBeamMat = new THREE.MeshBasicMaterial({ color: 0xffd470, transparent: true, opacity: .18, depthWrite: false, side: THREE.DoubleSide });
const pinGlowMat = new THREE.MeshStandardMaterial({ color: 0xffd470, emissive: 0xffb84d, emissiveIntensity: 2.2 });
const pinBeam = new THREE.Mesh(new THREE.CylinderGeometry(.32, .55, 28, 14, 1, true), pinBeamMat);
pinBeam.position.y = 14;
const pinDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(.48), pinGlowMat);
pinDiamond.position.y = 3.2;
const pinRing = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.45, 28), new THREE.MeshBasicMaterial({ color: 0xffd470, transparent: true, opacity: .65, depthWrite: false, side: THREE.DoubleSide }));
pinRing.rotation.x = -Math.PI / 2; pinRing.position.y = .12;
pinBeacon.add(pinBeam, pinDiamond, pinRing);
scene.add(pinBeacon);
cityMap.onPinChange = pin => {
  pinBeacon.visible = !!pin;
  if (pin) {
    pinBeacon.position.set(pin.x, pin.y, pin.z);
    const dist = Math.round(Math.hypot(pin.x - player.position.x, pin.z - player.position.z));
    hud.notify(`Waypoint marked · ${dist} m`);
  } else {
    hud.notify('Waypoint cleared.');
  }
};

function recallPersonalCar() {
  if (car === personalCar || boat) return;
  const road = crowd.graph.nearestRoadPoint(player.position).point;
  let spot = new THREE.Vector3(road.x, 0, road.z);
  if (blocked(spot, 1.35, 1.6, city.solids) || spot.distanceTo(player.position) > 40) {
    spot = findCarSpot(player.position);
  }
  personalCar.position.copy(spot);
  personalCar.yaw = player.cameraYaw;
  personalCar.velocity.set(0, 0, 0);
  personalCar.speed = 0;
  personalCar.health = 100;
  personalCar.steer = 0;
  personalCar.occupied = false;
  personalCar.group.visible = true;
  personalCar.suspensionBounce(1);
  personalCar.sync(0);
  synth.cue('collect');
  hud.notify('Personal car delivered nearby.');
}
voices.onBark = (speaker, text) => hud.showBark(speaker, text);
voices.onPulse = freq => synth.voiceBlip(freq);
crowd.traffic.onHonk = (pos, urgent) => {
  const dist = pos.distanceTo(player.position);
  if (dist > 34) return;
  synth.horn(.18, Math.max(.2, 1 - dist / 34));
  if (urgent && dist < 18 && !storyOpen && !startScreen.visible) voices.bark('driver', time);
};
let car: Vehicle | undefined;
let boat: Boat | undefined;
let started = false, paused = false, mapOpen = false, cheatOpen = false, storyOpen = false, storyReturnLock = false, storySeen = false,
  mapReturnLock = false, cheatReturnLock = false, debug = false, time = 0, introTime = 0, accumulator = 0;
let pendingStory: StoryLine[] = [], resetting = false;
let lastPursuitState = '';
let cameraFree = 0, hurtCooldown = 0, skidTimer = 0, dustTimer = 0;
let arrestTimer = 0, saveTimer = 0;
const lastSafe = homeSpawn.clone();
let fps = 60, hudTimer = 0;
const step = 1 / 60;

function landPosition(x: number, z: number) {
  if (!coast.canWalk(x,z)) return;
  const p=new THREE.Vector3(x,coast.heightAt(x,z),z);
  return blocked(p,.35,1.8,city.solids) ? undefined : p;
}
function safeNear(x: number, z: number) {
  const direct=landPosition(x,z); if (direct) return direct;
  for (let r=1;r<=8;r++) for (let i=0;i<12;i++) {
    const a=i*Math.PI/6, p=landPosition(x+Math.cos(a)*r,z+Math.sin(a)*r); if (p) return p;
  }
  return undefined;
}
const saved=store.load();
if (saved) {
  const p=safeNear(saved.x,saved.z) ?? homeSpawn;
  player.relocate(p,saved.yaw); lastSafe.copy(p); player.health=saved.health; player.cash=saved.cash;
  player.pulseStyle=Math.max(0,Math.min(PULSE_STYLES.length-1,Math.floor(saved.style)));
  atmosphere.hours=((saved.hours%24)+24)%24; caches.restore(saved.completed,saved.stage);
  storySeen=saved.storySeen===true;
  pendingStory=saved.pendingStory ?? [];
  hud.notify('Local save loaded.');
}
function saveGame() {
  if (resetting) return true;
  const p=car ? safeNear(car.position.x,car.position.z) : boat ? coast.landing(boat.position) : landPosition(player.position.x,player.position.z);
  if (p) lastSafe.copy(p);
  return store.write({ version:1,x:lastSafe.x,z:lastSafe.z,yaw:player.cameraYaw,health:Math.max(1,player.health),cash:player.cash,
    completed:caches.count,stage:caches.stage,style:player.pulseStyle,hours:atmosphere.hours,storySeen,pendingStory });
}
window.addEventListener('pagehide',saveGame);
function showStory(lines: StoryLine[]) {
  if (!lines.length) return;
  storyOpen=true; storyReturnLock=!!document.pointerLockElement;
  pendingStory=lines; accumulator=0; input.clear(); input.takeMouse(); story.show(lines); saveGame();
  if (document.pointerLockElement) document.exitPointerLock();
}
story.onLine = l => {
  voices.speak(l.speaker, l.text, true);
};
story.onClose = () => {
  voices.stop();
  storyOpen = false; storySeen = true; pendingStory = []; input.clear(); saveGame();
  if (storyReturnLock) { const lock = renderer.domElement.requestPointerLock(); if (lock && typeof lock.catch === 'function') lock.catch(() => {}); }
};
startScreen.onPlay = () => {
  started = true;
  synth.unlock(); siren.unlock(); voices.unlock();
  if (pendingStory.length) showStory(pendingStory);
  else if (!storySeen) showStory([...OPENING, ...(caches.count === 0 ? caches.current.intro ?? [] : [])]);
  else {
    const lock = renderer.domElement.requestPointerLock();
    if (lock && typeof lock.catch === 'function') lock.catch(() => {});
  }
};
function missionResult(result: 0 | 1 | 2) {
  if (!result) return;
  let lines: StoryLine[]=[];
  if (result===2) { player.cash+=caches.lastReward; synth.cue('collect');
    lines=[...caches.missions[caches.count-1].debrief];
    if (caches.count%15===0 && caches.current?.intro) lines.push(...caches.current.intro);
    hud.notify(caches.complete ? 'Campaign 100% complete. Cheat console unlocked with `.' : `Mission complete · $${caches.lastReward}`);
  } else { synth.cue('collect'); hud.notify('Next destination marked on the map.');
    lines=caches.current.afterStops?.[caches.stage-1] ?? []; }
  saveGame();
  if (lines.length) showStory(lines);
}
function respawn(arrested: boolean) {
  if (car) { car.occupied=false; car.velocity.set(0,0,0); car.speed=0; car.sync(0); car=undefined; }
  if (boat) { boat.occupied=false; boat.speed=0; boat=undefined; }
  crowd.heatSystem.clear(); arrestTimer=0; player.relocate(homeSpawn); player.health=100;
  hurtCooldown=3; lastSafe.copy(homeSpawn); hud.notify(arrested ? 'Arrested · Returned home. Wanted level cleared.' : 'Respawned at home. Wanted level cleared.');
  saveGame();
}

function setPaused(value: boolean) {
  paused = value; accumulator = 0; input.clear(); input.takeMouse();
  if (value && document.pointerLockElement) document.exitPointerLock();
}
function setMap(value: boolean) {
  mapOpen = value; accumulator = 0; input.clear(); input.takeMouse();
  if (value) {
    mapReturnLock = !!document.pointerLockElement;
    cityMap.open(player.position, player.cameraYaw);
    if (document.pointerLockElement) document.exitPointerLock();
  } else {
    cityMap.close();
    if (mapReturnLock) {
      const lock = renderer.domElement.requestPointerLock();
      if (lock && typeof lock.catch === 'function') lock.catch(() => {});
    }
  }
}
cityMap.onClose = () => setMap(false);
function setCheats(value: boolean) {
  cheatOpen=value; accumulator=0; input.clear(); input.takeMouse();
  if (value) { cheatReturnLock=!!document.pointerLockElement; cheats.open(); if (document.pointerLockElement) document.exitPointerLock(); }
  else { cheats.close(); if (cheatReturnLock) { const lock=renderer.domElement.requestPointerLock();
    if (lock && typeof lock.catch==='function') lock.catch(()=>{}); } }
}
cheats.onClose=()=>setCheats(false);
cheats.onCode=code=>{
  if (!caches.complete) return;
  if (code==='DAYBREAK') atmosphere.hours=9;
  if (code==='NIGHTFALL') atmosphere.hours=22.5;
  if (code==='FULLREST') player.health=100;
  if (code==='CASHFLOW') player.cash+=2500;
  saveGame();
};
hud.onResume = () => {
  synth.unlock(); setPaused(false);
  const lock = renderer.domElement.requestPointerLock();
  if (lock && typeof lock.catch === 'function') lock.catch(() => {});
};
hud.onRestart = () => { saveGame(); location.reload(); };
hud.onNewGame = () => {
  if (!window.confirm('Start a new story? This replaces your local campaign save.')) return;
  resetting=true;
  if (store.write({version:1,x:homeSpawn.x,z:homeSpawn.z,yaw:0,health:100,cash:1250,completed:0,stage:0,style:0,hours:17.8,storySeen:false,pendingStory:[]})) location.reload();
  else { resetting=false; hud.notify('Local storage unavailable.'); }
};
hud.onAudio = () => { synth.enabled = !synth.enabled; hud.setAudio(synth.enabled); synth.unlock(); };
hud.onVoices = () => {
  voices.enabled = !voices.enabled;
  if (!voices.enabled) voices.stop();
  hud.setVoices(voices.enabled);
};
window.addEventListener('keydown', e => {
  synth.unlock(); siren.unlock(); voices.unlock();
  if (!started) {
    if (!e.repeat && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); startScreen.launch(); }
    return;
  }
  if (storyOpen) {
    if (!e.repeat && ['Enter','Space','KeyE'].includes(e.code)) { e.preventDefault(); story.next(); }
    return;
  }
  if (cheatOpen) { if (e.code==='Escape') { e.preventDefault(); setCheats(false); } return; }
  if (e.code==='Backquote' && !e.repeat && !paused && !mapOpen) {
    e.preventDefault(); if (caches.complete) setCheats(true); else hud.notify(`Cheats unlock at 100% · ${caches.count}/${caches.total}`); return;
  }
  if (e.code === 'KeyM' && !e.repeat && !paused) { e.preventDefault(); setMap(!mapOpen); return; }
  if (mapOpen) {
    if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); setMap(false); }
    if (['Equal','NumpadAdd','Minus','NumpadSubtract'].includes(e.code)) {
      e.preventDefault(); cityMap.changeZoom(e.code === 'Equal' || e.code === 'NumpadAdd' ? 1.3 : 1/1.3); cityMap.draw();
    }
    return;
  }
  if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); setPaused(!paused); }
  if (e.code === 'F3' && !e.repeat) { e.preventDefault(); debug = !debug; routes.group.visible = debug; }
});
window.addEventListener('mousedown', () => { synth.unlock(); siren.unlock(); });
let wasLocked = false;
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (wasLocked && !locked && started && !paused && !mapOpen && !cheatOpen && !storyOpen) setPaused(true);
  wasLocked = locked;
});
window.addEventListener('blur', () => { if (started && !paused && !mapOpen && !cheatOpen && !storyOpen) setPaused(true); });
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

function enterOrExit() {
  if (!input.consume('KeyE')) return;
  if (!car && !boat && caches.next && caches.next.distanceTo(player.position) < 2.4) {
    player.triggerInteract();
    missionResult(caches.interact(player.position)); return;
  }
  if (!car && !boat && city.interiors.nearHomeBed(player.position)) {
    player.health = 100; player.triggerRest(); synth.cue('enter'); hud.notify('Rested at Harbor Residence.'); return;
  }
  if (boat) {
    const landing = coast.landing(boat.position);
    if (!landing) { hud.notify('Move closer to a beach or pier to land.'); return; }
    player.position.copy(landing); player.yaw = player.cameraYaw = boat.yaw;
    boat.occupied = false; boat.speed = 0; boat = undefined;
    player.model.group.visible = true; player.triggerInteract(); player.syncModel(); synth.cue('enter');
  } else if (car) {
    const r = right(car.yaw);
    let exit: THREE.Vector3 | undefined;
    for (const side of [1, -1, 2, -2]) {
      const p = car.position.clone().addScaledVector(r, side * 2);
      if (!blocked(p, .35, 1.8, city.solids)) { exit = p; break; }
    }
    if (!exit) return;
    player.position.copy(exit); player.position.y = 0; player.yaw = car.yaw;
    player.cameraYaw = car.yaw; car.occupied = false;
    car.suspensionBounce(-1);
    car.velocity.set(0, 0, 0); car.speed = 0; car.sync(0); car = undefined;
    player.model.group.visible = true; player.triggerInteract(); player.syncModel(); synth.cue('enter');
  } else {
    let nearest: Vehicle | undefined, distance = 4.2;
    for (const v of crowd.vehicles) {
      const d = v.position.distanceTo(player.position);
      if (d < distance && v.health > 0) { nearest = v; distance = d; }
    }
    if (!nearest) {
      const nearbyBoat = boats.nearest(player.position);
      if (!nearbyBoat) return;
      boat = nearbyBoat; boat.occupied = true; player.model.group.visible = false;
      player.cameraYaw = boat.yaw; player.pitch = -.06; cameraFree = 0;
      synth.cue('enter'); return;
    }
    car = nearest;
    const isPersonal = car === personalCar;
    const occupied = isPersonal ? false : crowd.claim(car);
    if (isPersonal) car.occupied = true;
    player.model.group.visible = false;
    car.suspensionBounce(1);
    player.cameraYaw = car.yaw; player.pitch = -.08; cameraFree = 0;
    if (!isPersonal) crowd.crime(occupied ? 12 : 4, car.position);
    else hud.notify('Your car · Ready to travel (F horn · T radio · H lights)');
    synth.cue('enter');
  }
}

function simulate(dt: number) {
  time += dt;
  if (input.consume('KeyC')) {
    atmosphere.hours = atmosphere.hours < 12 ? 17.8 : atmosphere.hours < 20 ? 22.5 : 9;
  }
  if (input.consume('KeyG')) recallPersonalCar();
  enterOrExit();
  hurtCooldown = Math.max(0, hurtCooldown - dt);
  skidTimer -= dt; dustTimer -= dt;
  if (boat) {
    const throttle = Number(input.down('KeyW') || input.down('ArrowUp')) - Number(input.down('KeyS') || input.down('ArrowDown'));
    const steering = Number(input.down('KeyD') || input.down('ArrowRight')) - Number(input.down('KeyA') || input.down('ArrowLeft'));
    boat.drive(dt, throttle, steering, coast);
    const [mx, my] = input.takeMouse();
    if (Math.abs(mx) + Math.abs(my) > 0) {
      player.cameraYaw += mx * .0022; player.pitch = clamp(player.pitch - my * .0022, -.6, .5); cameraFree = 1.8;
    }
    cameraFree = Math.max(0, cameraFree - dt);
    if (cameraFree === 0) player.cameraYaw += Math.atan2(Math.sin(boat.yaw - player.cameraYaw), Math.cos(boat.yaw - player.cameraYaw)) * Math.min(1, dt * 3);
    player.position.copy(boat.position); player.position.y = SEA_LEVEL + .65;
    if (input.consume('KeyT')) synth.toggleRadio();
  } else if (car) {
    const throttle = Number(input.down('KeyW') || input.down('ArrowUp')) - Number(input.down('KeyS') || input.down('ArrowDown'));
    const steering = Number(input.down('KeyD') || input.down('ArrowRight')) - Number(input.down('KeyA') || input.down('ArrowLeft'));
    car.drive(dt, throttle, steering, false, input.down('Space'), city.solids);
    const wallHit = car.takeWorldImpact();
    if (wallHit) { impacts.collision(wallHit.position, wallHit.strength, 'metal', wallHit.normal); synth.crash(wallHit.strength); }
    const [mx, my] = input.takeMouse();
    if (Math.abs(mx) + Math.abs(my) > 0) {
      player.cameraYaw += mx * .0022; player.pitch = clamp(player.pitch - my * .0022, -.6, .5); cameraFree = 1.8;
    }
    cameraFree = Math.max(0, cameraFree - dt);
    if (cameraFree === 0) player.cameraYaw += Math.atan2(Math.sin(car.yaw - player.cameraYaw), Math.cos(car.yaw - player.cameraYaw)) * Math.min(1, dt * 3);
    player.position.copy(car.position);
    if (input.consume('KeyT')) synth.toggleRadio();
    if (input.consume('KeyH')) car.headlights = !car.headlights;
    if (input.consume('KeyF')) {
      synth.horn(.28, 1);
      if (crowd.startle(car.position) > 0) voices.bark('pedestrian', time);
    }
    if (skidTimer <= 0 && Math.abs(car.speed) > 7 && (input.down('Space') || Math.abs(car.steer) > .65)) {
      impacts.skid(car.position, car.yaw, car.speed); skidTimer = .045;
    }
    if (dustTimer <= 0) {
      if (Math.abs(car.speed) > 5 && crowd.graph.nearestRoadPoint(car.position).distance > 8)
        impacts.impact(car.position, 3, false);
      dustTimer = .22;
    }
  } else {
    player.update(dt, input, city.solids, coast);
  }
  if (!car && !boat && input.firing) {
    if (pulses.fire(player.view(input, city.solids), player, crowd, city.solids)) {
      synth.cue('pulse');
      if (crowd.walkers.some(w => w.absent <= 0 && w.position.distanceTo(player.position) < 16))
        voices.bark('pedestrian', time);
    }
  }
  crowd.update(dt, player.position, car);
  if (crowd.heat > 0) {
    const pState = crowd.heatSystem.state;
    if (pState !== lastPursuitState) {
      if (pState === 'CHASE') voices.bark('police_chase', time);
      else if (pState === 'EVADING' && lastPursuitState === 'CHASE') voices.bark('police_evade', time);
      lastPursuitState = pState;
    }
  } else lastPursuitState = '';
  if (!car && !boat) {
    const before = player.position.clone();
    const impact = crowd.footImpact(player.position);
    if (impact > 0 && hurtCooldown <= 0) {
      player.health = Math.max(0, player.health - impact * 1.5); hurtCooldown = 1.2;
      player.triggerHurt();
      voices.bark('driver', time);
    }
    if (before.distanceToSquared(player.position) > 0) player.syncModel(0, false, dt);
  }
  boats.update(dt); coast.update(dt); storyProps.update(time, caches.count === 0 && caches.stage === 0, player.position, dt);
  for (const event of crowd.takeImpacts()) {
    const distance = event.position.distanceTo(player.position);
    if (distance > 22) continue;
    impacts.collision(event.position, event.strength * Math.max(.3, 1 - distance / 30), event.kind, event.normal);
    if (distance < 12) synth.crash(event.strength, event.kind === 'body');
  }
  impacts.update(dt);
  if (cityMap.pin) {
    pinDiamond.rotation.y += dt * 2;
    pinDiamond.position.y = 3.2 + Math.sin(time * 2.6) * .25;
    pinRing.scale.setScalar(.95 + Math.sin(time * 3) * .18);
    if (Math.hypot(cityMap.pin.x - player.position.x, cityMap.pin.z - player.position.z) < 5) {
      cityMap.setPin(undefined);
      synth.cue('collect');
      hud.notify('Waypoint reached.');
    }
  }
  missionResult(caches.update(dt, time, player.position, !car && !boat));
  city.interiors.update(player.position, dt, time);
  const surrenderable = !boat && (!car || Math.abs(car.speed)<1) && crowd.heat>0 &&
    crowd.pursuit.units.some(u=>u.car.position.distanceTo(player.position)<4.5 && crowd.heatSystem.canSee(u.car.position,player.position));
  arrestTimer=surrenderable ? arrestTimer+dt : 0;
  if (arrestTimer>=3) respawn(true);
  saveTimer+=dt; if (saveTimer>=5) { saveTimer=0; saveGame(); }
  if (hurtCooldown === 0) player.health = Math.min(100, player.health + dt * 2);
  if (player.health <= 0) {
    player.cash=Math.max(0,player.cash-100); respawn(false);
  }
  pulses.update(dt);
  input.endFrame();
}

function driveCamera(dt: number) {
  if (boat) {
    const f = forward(player.cameraYaw), r = right(player.cameraYaw);
    const anchor = boat.position.clone(); anchor.y = SEA_LEVEL + 1.1;
    const offset = f.clone().multiplyScalar(-8.5).addScaledVector(r, .8);
    offset.y = 3.1 - Math.sin(player.pitch) * 5;
    const length = offset.length(), dir = offset.normalize();
    const limit = raySolidDistance(anchor, dir, city.solids, length + .2);
    camera.position.copy(anchor).addScaledVector(dir, Math.max(.4, Math.min(length, limit - .2)));
    const look = anchor.clone().addScaledVector(f, 8); look.y += Math.sin(player.pitch) * 6;
    camera.lookAt(look); camera.fov = approach(camera.fov, 65 + Math.abs(boat.speed) * .25, 4, dt);
    camera.updateProjectionMatrix(); return;
  }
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
  if (!started) {
    introTime += dt;
    const focus = city.interiors.home.entrance;
    camera.position.set(
      focus.x + Math.sin(introTime * .14) * 34 - 16,
      14 + Math.sin(introTime * .21) * 2.5,
      focus.z + Math.cos(introTime * .14) * 32 + 16,
    );
    camera.lookAt(focus.x, 3.2, focus.z - 6);
    boats.update(dt); coast.update(dt);
    atmosphere.update(0, focus);
    renderer.render(scene, camera);
    return;
  }
  // Escape can be delivered while the pointer is unlocked, so clear menu keystrokes while paused.
  if (!paused && !mapOpen && !cheatOpen && !storyOpen) {
    accumulator += dt;
    while (accumulator >= step && !storyOpen) { accumulator -= step; simulate(step); }
  } else { accumulator = 0; input.clear(); }
  if (!paused && !mapOpen && !cheatOpen && !storyOpen) {
    driveCamera(dt);
    if (coast.canWalk(camera.position.x, camera.position.z))
      camera.position.y = Math.max(camera.position.y, coast.heightAt(camera.position.x, camera.position.z) + .45);
    if (impacts.shake > .001) {
      const shake = new THREE.Vector3(Math.sin(time * 83), Math.cos(time * 71), 0)
        .multiplyScalar(impacts.shake).applyQuaternion(camera.quaternion);
      camera.position.add(shake);
    }
    atmosphere.update(dt, player.position);
  }
  siren.update(crowd.pursuit.distanceTo(player.position), paused || mapOpen || cheatOpen || storyOpen || !synth.enabled);
  synth.update(!!car || !!boat, car?.speed ?? boat?.speed ?? 0, paused || mapOpen || cheatOpen || storyOpen);
  hudTimer -= dt;
  if (hudTimer <= 0) {
    cityMap.update(player.position, player.cameraYaw);
    hud.update({ player, car, personalCar, boat, boats, coast, crowd, caches, interiors: city.interiors, pin: cityMap.pin, arrestTimer, hours: atmosphere.hours, paused, debug, fps,
      locked: input.locked, radio: synth.station, camera });
    hudTimer = .075;
  }
  renderer.render(scene, camera);
});
