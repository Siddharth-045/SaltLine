import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const { Interiors, buildingUse } = await server.ssrLoadModule('/src/world/interiors.ts');
const { blocked } = await server.ssrLoadModule('/src/engine/math.ts');
globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect(){}, strokeRect(){}, fillText(){} }) }) };

test('home and field offices have walkable entrances and solid walls', () => {
  const solids=[]; const interiors=new Interiors(new THREE.Scene(),solids,()=>{});
  const home=interiors.add(0,0,17,32,15,'home',new THREE.MeshBasicMaterial());
  const office=interiors.add(30,0,17,32,15,'mission',new THREE.MeshBasicMaterial());
  assert.equal(interiors.home,home); assert.equal(interiors.missions[0],office);
  for (const b of [home,office]) {
    for (let z=b.entrance.z+1; z>b.center.z-b.depth/2+3.4; z-=.2)
      assert.equal(blocked(new THREE.Vector3(b.center.x,.23,z),.34,1.8,solids),false);
    assert.equal(blocked(new THREE.Vector3(b.center.x+b.width/2,.23,b.center.z),.34,1.8,solids),true);
  }
  assert.equal(buildingUse(-116,0,0),'home');
  assert.equal(buildingUse(-116,-58,0),'mission');
});
