import * as THREE from 'three';
import type { RoadGraph } from './roadGraph';

export class RouteDebug {
  readonly group = new THREE.Group();
  constructor(scene: THREE.Scene, graph: RoadGraph) {
    const roads: number[] = [], walks: number[] = [];
    for (const [a, b] of graph.edges) {
      const p = graph.nodes[a].position, q = graph.nodes[b].position;
      roads.push(p.x, .09, p.z, q.x, .09, q.z);
    }
    for (const route of graph.sidewalks) for (let i = 0; i < route.length; i++) {
      const a = route[i], b = route[(i + 1) % route.length];
      walks.push(a.x, .27, a.z, b.x, .27, b.z);
    }
    const lines = (points: number[], color: number) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity: .8, depthTest: true }));
    };
    this.group.add(lines(roads, 0x4be0f0), lines(walks, 0xffb95e));
    this.group.visible = false; scene.add(this.group);
  }
}
