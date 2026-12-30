import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const { RoadGraph } = await server.ssrLoadModule('/src/world/roadGraph.ts');
const { Heat } = await server.ssrLoadModule('/src/ai/heat.ts');
const { Crowd } = await server.ssrLoadModule('/src/ai/crowd.ts');

test('street routes use connected intersections', () => {
  const graph = new RoadGraph();
  const path = graph.path(0, graph.nodes.length - 1);
  assert.equal(path[0], 0);
  assert.equal(path.at(-1), graph.nodes.length - 1);
  for (let i = 1; i < path.length; i++) assert.ok(graph.nodes[path[i - 1]].neighbors.includes(path[i]));
  assert.ok(graph.nodes[1].neighbors.includes(graph.chooseTurn(0, 1, () => .5)));
});

test('building occlusion and unseen heat decay', () => {
  const wall = { kind: 'building', box: new THREE.Box3(new THREE.Vector3(9, 0, -2), new THREE.Vector3(11, 5, 2)) };
  const heat = new Heat([wall]);
  const origin = new THREE.Vector3(), player = new THREE.Vector3(20, 0, 0);
  assert.equal(heat.canSee(origin, player), false);
  assert.equal(heat.canSee(origin, new THREE.Vector3(0, 0, 20)), true);
  heat.offense(60, player);
  assert.equal(heat.stars, 3);
  for (let i = 0; i < 1100; i++) heat.update(.05, player, [origin]);
  assert.equal(heat.stars, 0);
  assert.equal(heat.state, 'EVADING');
});

test('traffic recycles, pedestrians flee, and heat deploys patrols', () => {
  const crowd = new Crowd(new THREE.Scene(), []);
  const player = new THREE.Vector3(-113.3, 0, 30);
  assert.equal(crowd.traffic.agents.length, 10);
  assert.equal(crowd.pedestrians.activeCount, 20);
  const walker = crowd.walkers[0];
  assert.ok(crowd.startle(walker.position) > 0);
  assert.ok(walker.flee > 0);
  crowd.traffic.agents[0].car.position.set(1000, 0, 1000);
  crowd.crime(60, player);
  crowd.update(1 / 60, player);
  assert.equal(crowd.traffic.agents.length, 10);
  assert.equal(crowd.pursuit.units.length, 5);
  assert.equal(crowd.heat, 3);
  assert.ok(crowd.traffic.agents.every(a => a.car.position.distanceTo(player) < 156));
});
