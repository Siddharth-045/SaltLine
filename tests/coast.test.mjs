import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const { Coast } = await server.ssrLoadModule('/src/world/coast.ts');
const { Boats } = await server.ssrLoadModule('/src/world/boats.ts');

test('beach, pier and islands support walking while open water does not', () => {
  const scene = new THREE.Scene(), water = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial());
  const coast = new Coast(scene, water, []);
  assert.ok(coast.canWalk(-170, 0));
  assert.ok(coast.canWalk(-210, 20));
  assert.equal(coast.canWalk(-230, 0), false);
  assert.ok(coast.canWalk(-263, -102));
  assert.ok(coast.heightAt(-263, -102) > 5);
  assert.equal(coast.canNavigate(-263, -102), false);
  assert.ok(coast.canNavigate(-225, 20));
});
test('a boat can leave the marina and land near the pier', () => {
  const scene = new THREE.Scene(), water = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial());
  const coast = new Coast(scene, water, []), boat = new Boats(scene).boats[0], x = boat.position.x;
  assert.ok(coast.landing(boat.position));
  for (let i = 0; i < 120; i++) boat.drive(1 / 60, 1, 0, coast);
  assert.ok(boat.position.x < x);
});
