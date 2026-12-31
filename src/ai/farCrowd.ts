import * as THREE from 'three';
import type { Walker } from './pedestrians';

// Distant people share one draw call. Nearby people use the articulated model.
export class FarCrowd {
  private mesh: THREE.InstancedMesh;
  private matrix = new THREE.Matrix4();
  private root = new THREE.Quaternion();
  private bend = new THREE.Quaternion();
  private rotation = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);
  private xAxis = new THREE.Vector3(1, 0, 0);
  private position = new THREE.Vector3();
  private scale = new THREE.Vector3();
  private color = new THREE.Color();
  constructor(scene: THREE.Scene, capacity: number) {
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.5, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85 }), capacity * 10);
    this.mesh.count = 0; this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  update(walkers: Walker[]) {
    let count = 0;
    for (const w of walkers) {
      if (w.absent > 0 || w.model.group.visible) continue;
      this.root.setFromAxisAngle(this.up, -w.yaw);
      const add = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, angle = 0, pivot = 0) => {
        this.position.set(x, y - pivot, z);
        this.bend.setFromAxisAngle(this.xAxis, angle);
        this.position.applyQuaternion(this.bend); this.position.y += pivot;
        this.position.applyQuaternion(this.root).add(w.position);
        this.rotation.copy(this.root).multiply(this.bend);
        this.scale.set(sx, sy, sz); this.matrix.compose(this.position, this.rotation, this.scale);
        this.mesh.setMatrixAt(count, this.matrix); this.mesh.setColorAt(count++, this.color.setHex(color));
      };
      add(0, 1.25, 0, .46, .65, .28, w.jacket);
      add(0, 1.71, -.01, .24, .33, .25, w.skin);
      add(0, 1.82, .01, .26, .18, .27, 0x302624);
      const swing = Math.sin(w.phase) * .43;
      for (const side of [-1, 1]) {
        add(side * .27, 1.18, 0, .16, .61, .18, w.jacket, side * swing, 1.39);
        add(side * .115, .51, 0, .19, .81, .20, 0x354558, -side * swing, .91);
        add(side * .115, .065, -.07, .18, .13, .31, 0x28333b, -side * swing, .91);
      }
    }
    this.mesh.count = count; this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
