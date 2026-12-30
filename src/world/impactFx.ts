import * as THREE from 'three';
import { forward, right } from '../engine/math';

interface Particle {
  life: number; max: number; position: THREE.Vector3; velocity: THREE.Vector3;
  scale: THREE.Vector3; yaw: number;
}
export class ImpactFx {
  private readonly skids: Particle[] = [];
  private readonly dust: Particle[] = [];
  private skidMesh: THREE.InstancedMesh;
  private dustMesh: THREE.InstancedMesh;
  private skidIndex = 0;
  private dustIndex = 0;
  private matrix = new THREE.Matrix4();
  private rotation = new THREE.Quaternion();
  private axis = new THREE.Vector3(0, 1, 0);
  private size = new THREE.Vector3();
  shake = 0;
  constructor(scene: THREE.Scene) {
    const pool = (n: number) => Array.from({ length: n }, () => ({
      life: 0, max: 1, position: new THREE.Vector3(), velocity: new THREE.Vector3(),
      scale: new THREE.Vector3(), yaw: 0
    }));
    this.skids = pool(160); this.dust = pool(100);
    this.skidMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: 0x20262a, transparent: true, opacity: .48, depthWrite: false }), 160);
    this.dustMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color: 0xb49f8b, transparent: true, opacity: .45, depthWrite: false }), 100);
    for (const mesh of [this.skidMesh, this.dustMesh]) {
      mesh.count = 0; mesh.frustumCulled = false; scene.add(mesh);
    }
  }
  skid(position: THREE.Vector3, yaw: number, speed: number) {
    if (Math.abs(speed) < 7) return;
    const f = forward(yaw), r = right(yaw);
    for (const side of [-1, 1]) {
      const p = this.skids[this.skidIndex++ % this.skids.length];
      p.position.copy(position).addScaledVector(f, -1.3).addScaledVector(r, side * .84); p.position.y = .045;
      p.scale.set(.17, .012, .5); p.yaw = yaw; p.life = p.max = 5; p.velocity.set(0, 0, 0);
    }
  }
  impact(position: THREE.Vector3, strength: number, shake = true) {
    if (shake) this.shake = Math.min(.17, Math.max(this.shake, Math.abs(strength) * .007));
    const count = Math.min(14, Math.ceil(Math.abs(strength) * .7 + 3));
    for (let i = 0; i < count; i++) {
      const p = this.dust[this.dustIndex++ % this.dust.length];
      p.position.copy(position); p.position.y = .2;
      p.velocity.set((Math.random() - .5) * 4, .7 + Math.random() * 2.5, (Math.random() - .5) * 4);
      p.scale.setScalar(.1 + Math.random() * .17); p.yaw = Math.random() * Math.PI;
      p.life = p.max = .45 + Math.random() * .4;
    }
  }
  update(dt: number) {
    this.shake *= Math.exp(-dt * 8);
    for (const [pool, mesh, isDust] of [[this.skids, this.skidMesh, false], [this.dust, this.dustMesh, true]] as const) {
      let count = 0;
      for (const p of pool) {
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) continue;
        if (isDust) { p.position.addScaledVector(p.velocity, dt); p.velocity.y -= dt * 2; }
        const fade = Math.min(1, p.life / p.max * 3);
        this.size.copy(p.scale).multiplyScalar(fade);
        this.rotation.setFromAxisAngle(this.axis, -p.yaw);
        this.matrix.compose(p.position, this.rotation, this.size); mesh.setMatrixAt(count++, this.matrix);
      }
      mesh.count = count; mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
