import * as THREE from 'three';
import { Vehicle } from '../vehicles/vehicle';

const paint = [0x9b5365, 0x708997, 0xc2ab83, 0x536b80, 0x5e7771, 0xa57960];
export class Fleet {
  private all: Vehicle[] = [];
  private available: Vehicle[] = [];
  private red = new THREE.MeshStandardMaterial({ color: 0xff334e, emissive: 0xff1734 });
  private blue = new THREE.MeshStandardMaterial({ color: 0x3a85ff, emissive: 0x176dff });
  constructor(private scene: THREE.Scene, private random: () => number) {}
  acquire(position: THREE.Vector3, yaw: number, police = false) {
    const index = this.available.findIndex(v => v.police === police);
    let car: Vehicle;
    if (index >= 0) car = this.available.splice(index, 1)[0];
    else {
      // Ten traffic cars, five parked cars, five patrols and four stolen-car reserves.
      if (this.all.filter(v => v.police === police).length >= (police ? 9 : 19)) return undefined;
      car = new Vehicle(this.scene, police ? 0x394c63 : paint[Math.floor(this.random() * paint.length)], position, yaw, police);
      if (police) {
        const geometry = new THREE.BoxGeometry(.43, .09, .23);
        for (const [x, material] of [[-.28, this.red], [.28, this.blue]] as const) {
          const light = new THREE.Mesh(geometry, material);
          light.position.set(x, 1.62, .05); car.visual.add(light);
        }
      }
      this.all.push(car);
    }
    car.group.visible = true; car.position.copy(position); car.yaw = yaw; car.health = 100;
    car.speed = 0; car.velocity.set(0, 0, 0); car.occupied = false; car.aiDriver = police; car.steer = 0; car.headlights = true;
    car.sync(0);
    return car;
  }
  release(car: Vehicle) {
    if (this.available.includes(car)) return;
    car.group.visible = false; car.occupied = false; car.aiDriver = false; this.available.push(car);
  }
  flash(time: number) {
    const phase = Math.floor(time * 5) % 2 === 0;
    this.red.emissiveIntensity = phase ? 3.5 : .2;
    this.blue.emissiveIntensity = phase ? .2 : 3.5;
  }
}
