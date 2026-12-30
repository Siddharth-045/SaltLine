import * as THREE from 'three';
import { CITY_GRID } from './grid';

export interface RoadNode {
  id: number;
  position: THREE.Vector3;
  neighbors: number[];
}

  // Nodes are intersections in the shared city grid.
export class RoadGraph {
  readonly nodes: RoadNode[] = [];
  readonly edges: [number, number][] = [];
  readonly sidewalks: THREE.Vector3[][] = [];
  constructor() {
    const { minX, maxX, minZ, maxZ, spacing } = CITY_GRID;
    const columns = (maxX - minX) / spacing + 1, rows = (maxZ - minZ) / spacing + 1;
    for (let z = 0; z < rows; z++) for (let x = 0; x < columns; x++) {
      const id = z * columns + x, neighbors: number[] = [];
      if (x > 0) neighbors.push(id - 1);
      if (x < columns - 1) neighbors.push(id + 1);
      if (z > 0) neighbors.push(id - columns);
      if (z < rows - 1) neighbors.push(id + columns);
      this.nodes.push({ id, position: new THREE.Vector3(minX + x * spacing, 0, minZ + z * spacing), neighbors });
      if (x < columns - 1) this.edges.push([id, id + 1]);
      if (z < rows - 1) this.edges.push([id, id + columns]);
      if (x < columns - 1 && z < rows - 1) {
        const bx = minX + x * spacing, bz = minZ + z * spacing;
        this.sidewalks.push([
          new THREE.Vector3(bx + 9, .2, bz + 9), new THREE.Vector3(bx + 49, .2, bz + 9),
          new THREE.Vector3(bx + 49, .2, bz + 49), new THREE.Vector3(bx + 9, .2, bz + 49)
        ]);
      }
    }
    this.sidewalks.push([new THREE.Vector3(-127, .2, -210), new THREE.Vector3(-127, .2, 210)]);
    this.sidewalks.push([new THREE.Vector3(-142, .2, -210), new THREE.Vector3(-142, .2, 210)]);
  }
  chooseTurn(from: number, at: number, random: () => number) {
    const options = this.nodes[at].neighbors.filter(id => id !== from);
    return options[Math.floor(random() * options.length)] ?? from;
  }
  lanePoint(from: number, at: number, next: number) {
    const p = this.nodes[at].position;
    const incoming = p.clone().sub(this.nodes[from].position).normalize();
    const outgoing = this.nodes[next].position.clone().sub(p).normalize();
    return p.clone().add(new THREE.Vector3(-incoming.z - outgoing.z, 0, incoming.x + outgoing.x).multiplyScalar(3));
  }
  nearestRoadPoint(p: THREE.Vector3) {
    let best = Infinity, point = new THREE.Vector3(), edge: [number, number] = this.edges[0];
    for (const e of this.edges) {
      const a = this.nodes[e[0]].position, b = this.nodes[e[1]].position;
      const line = new THREE.Line3(a, b), q = line.closestPointToPoint(p, true, new THREE.Vector3());
      const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
      if (d < best) { best = d; point = q; edge = e; }
    }
    return { point, edge, distance: Math.sqrt(best) };
  }
  // Breadth-first routing over connected streets.
  path(start: number, goal: number) {
    const queue = [start], parent = new Map<number, number>([[start, -1]]);
    for (let i = 0; i < queue.length && !parent.has(goal); i++) {
      for (const n of this.nodes[queue[i]].neighbors) if (!parent.has(n)) {
        parent.set(n, queue[i]); queue.push(n);
      }
    }
    if (!parent.has(goal)) return [start];
    const result = [goal];
    while (result[result.length - 1] !== start) result.push(parent.get(result[result.length - 1])!);
    return result.reverse();
  }
  pursuitPath(from: THREE.Vector3, target: THREE.Vector3, yaw: number) {
    const a = this.nearestRoadPoint(from), b = this.nearestRoadPoint(target);
    const direction = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
    let best: THREE.Vector3[] = [], cost = Infinity;
    for (const start of a.edge) for (const end of b.edge) {
      const path = this.path(start, end);
      const points = path.map(id => this.nodes[id].position.clone());
      points.push(b.point.clone());
      let length = 0, prev = from;
      for (const p of points) { length += Math.hypot(p.x - prev.x, p.z - prev.z); prev = p; }
      const toward = points[0].clone().sub(from); toward.y = 0;
      if (toward.lengthSq() > 1) length += (1 - toward.normalize().dot(direction)) * 8;
      if (length < cost) { cost = length; best = points; }
    }
    return best;
  }
}
