import * as THREE from 'three';

export class Caches {
  readonly positions = [
    new THREE.Vector3(-113, 0, -27),
    new THREE.Vector3(-55, 0, -81),
    new THREE.Vector3(-113, 0, -139)
  ];
  private groups: THREE.Group[] = [];
  private collected = new Set<number>();
  constructor(scene: THREE.Scene) {
    const glow = new THREE.MeshStandardMaterial({ color: 0x67f2e6, emissive: 0x35bfb8, emissiveIntensity: 2 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x283c48, metalness: .5, roughness: .4 });
    const beam = new THREE.MeshBasicMaterial({ color: 0x5ce8de, transparent: true, opacity: .11, depthWrite: false, side: THREE.DoubleSide });
    for (const p of this.positions) {
      const g = new THREE.Group(); g.position.copy(p); scene.add(g); this.groups.push(g);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.85, .95, .14, 12), dark); base.position.y = .08; g.add(base);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.72, .045, 6, 24), glow);
      ring.rotation.x = Math.PI / 2; ring.position.y = .17; g.add(ring);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(.36), glow); core.position.y = 1.18; core.name = 'core'; g.add(core);
      const column = new THREE.Mesh(new THREE.CylinderGeometry(.06, .4, 4.5, 12, 1, true), beam);
      column.position.y = 2.25; g.add(column);
    }
  }
  update(dt: number, time: number, player: THREE.Vector3) {
    let count = 0;
    this.groups.forEach((g, i) => {
      if (this.collected.has(i)) return;
      const core = g.getObjectByName('core')!;
      core.rotation.y += dt * 1.5; core.position.y = 1.2 + Math.sin(time * 2 + i) * .15;
      if (this.positions[i].distanceTo(new THREE.Vector3(player.x, 0, player.z)) < 2.1) {
        this.collected.add(i); g.visible = false; count++;
      }
    });
    return count;
  }
  get count() { return this.collected.size; }
  get next() { return this.positions.find((_, i) => !this.collected.has(i)); }
}
