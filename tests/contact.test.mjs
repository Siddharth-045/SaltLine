import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const { carContact, personContact, solveCarContact } = await server.ssrLoadModule('/src/vehicles/contact.ts');
const { Vehicle } = await server.ssrLoadModule('/src/vehicles/vehicle.ts');
const scene = new THREE.Scene();
const make = (x, z, yaw = 0) => new Vehicle(scene, 0x4583ae, new THREE.Vector3(x, 0, z), yaw);

test('oriented chassis detect side and angled contacts and reject separated cars', () => {
  const a = make(0, 0), b = make(1.7, 0, Math.PI / 2);
  assert.ok(carContact(a, b)?.depth > 0);
  b.position.set(4, 0, 4); assert.equal(carContact(a, b), undefined);
});

test('closing vehicles separate and exchange normal velocity', () => {
  const a = make(0, 0), b = make(0, -4);
  a.velocity.set(0, 0, -12);
  assert.ok(solveCarContact(a, b, []) > 10);
  assert.ok(b.velocity.z < 0 && a.velocity.z > -12);
  for (let i = 0; i < 12; i++) solveCarContact(a, b, []);
  assert.ok((carContact(a, b)?.depth ?? 0) < .02);
});

test('pedestrian contact follows the rotated chassis and ignores airborne people', () => {
  const car = make(0, 0, Math.PI / 2);
  assert.ok(personContact(car, new THREE.Vector3(2.1, 0, 0)));
  assert.equal(personContact(car, new THREE.Vector3(0, 0, 2)), undefined);
  assert.equal(personContact(car, new THREE.Vector3(1, 3, 0)), undefined);
});

test('supercar glazing is transparent and does not write depth', () => {
  const car = make(0, 0); let glass = 0;
  car.visual.traverse(obj => {
    if (obj.isMesh && obj.material.transparent && obj.material.opacity > 0 && obj.material.opacity < 1) {
      assert.equal(obj.material.depthWrite, false); glass++;
    }
  });
  assert.ok(glass > 0);
});
