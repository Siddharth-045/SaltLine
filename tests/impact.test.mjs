import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const { ImpactFx } = await server.ssrLoadModule('/src/world/impactFx.ts');
const { Vehicle } = await server.ssrLoadModule('/src/vehicles/vehicle.ts');

test('metal impacts emit pooled sparks, shards and flashes that expire', () => {
  const scene = new THREE.Scene(), fx = new ImpactFx(scene);
  fx.collision(new THREE.Vector3(0,.7,0), 18, 'metal', new THREE.Vector3(1,0,0));
  fx.update(1/60);
  const meshes = scene.children.filter(o => o.isInstancedMesh);
  assert.equal(meshes.length, 5);
  assert.ok(meshes.filter(m => m.count > 0).length >= 4);
  assert.ok(fx.shake > 0);
  fx.update(2);
  assert.ok(meshes.every(m => m.count === 0));
});

test('body impacts avoid metal sparks and wall impacts are reported once', () => {
  const scene = new THREE.Scene(), fx = new ImpactFx(scene);
  fx.collision(new THREE.Vector3(), 10, 'body'); fx.update(1/60);
  assert.equal(scene.children.filter(o => o.isInstancedMesh && o.count > 0).length, 1);
  const car = new Vehicle(scene, 0x4488aa, new THREE.Vector3());
  car.velocity.set(0,0,-12);
  const wall = { kind: 'building', box: new THREE.Box3(new THREE.Vector3(-3,0,-4), new THREE.Vector3(3,4,-1.8)) };
  car.drive(1/60, 0, 0, false, false, [wall]);
  assert.ok(car.takeWorldImpact()?.strength > 3);
  assert.equal(car.takeWorldImpact(), undefined);
});
