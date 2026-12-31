import * as THREE from 'three';
import { ActorModel } from '../player/actor';
import type { Interiors } from './interiors';

export class StoryProps {
  private contacts: { model: ActorModel; base: THREE.Vector3; phase: number }[]=[];
  private ledger: THREE.Mesh;
  constructor(scene: THREE.Scene, interiors: Interiors) {
    const add=(color:number,skin:number,p:THREE.Vector3,yaw:number)=>{
      const model=new ActorModel(color,0xd3ab72,skin); model.group.position.copy(p); model.group.rotation.y=-yaw;
      scene.add(model.group); this.contacts.push({model,base:p,phase:this.contacts.length*2});
    };
    add(0x477a76,0xb77854,new THREE.Vector3(-202,.28,20),Math.PI/2);
    const office=interiors.missions[0];
    add(0x665676,0x996447,office.interaction.clone().add(new THREE.Vector3(2.2,0,0)),Math.PI/2);
    const blue=new THREE.MeshStandardMaterial({color:0x185d9e,roughness:.55});
    const ledger=this.ledger=new THREE.Mesh(new THREE.BoxGeometry(.48,.10,.65),blue);
    ledger.position.copy(office.interaction).add(new THREE.Vector3(0,1.04,-1.35)); ledger.rotation.y=.15;
    ledger.castShadow=true; scene.add(ledger);
    const home=interiors.home.entrance;
    const card=new THREE.Mesh(new THREE.BoxGeometry(.18,.014,.27),new THREE.MeshStandardMaterial({color:0x8ce9dc}));
    card.position.set(home.x-1.9,.815,home.z-9.5); card.rotation.y=.25; scene.add(card);
    const canvas=document.createElement('canvas'); canvas.width=320; canvas.height=200;
    const c=canvas.getContext('2d')!;
    const sky=c.createLinearGradient(0,0,0,200); sky.addColorStop(0,'#3e5979'); sky.addColorStop(.65,'#e7a377'); sky.addColorStop(.66,'#2d687b'); sky.addColorStop(1,'#21485c');
    c.fillStyle=sky; c.fillRect(0,0,320,200); c.fillStyle='#eec28a';c.beginPath();c.arc(245,71,19,0,Math.PI*2);c.fill();
    c.fillStyle='#243747';c.beginPath();c.moveTo(25,135);c.lineTo(292,135);c.lineTo(260,153);c.lineTo(55,153);c.fill();
    c.fillRect(103,108,110,26);c.fillRect(121,99,67,11);
    for(const [x,y] of [[139,85],[164,83]]) {c.beginPath();c.arc(x,y,7,0,Math.PI*2);c.fill();c.fillRect(x-5,y+6,10,17);}
    c.fillStyle='#b4d6dc';c.beginPath();c.moveTo(266,105);c.lineTo(276,89);c.lineTo(286,105);c.closePath();c.fill();
    const map=new THREE.CanvasTexture(canvas); map.colorSpace=THREE.SRGBColorSpace;
    const frame=new THREE.Mesh(new THREE.BoxGeometry(1.7,1.12,.10),new THREE.MeshStandardMaterial({color:0x4f352a}));
    frame.position.set(home.x+2,1.85,home.z-16+.17); scene.add(frame);
    const photo=new THREE.Mesh(new THREE.PlaneGeometry(1.52,.94),new THREE.MeshStandardMaterial({map,roughness:.7}));
    photo.position.copy(frame.position); photo.position.z+=.056; scene.add(photo);
  }
  update(time: number, ledgerVisible: boolean, playerPos?: THREE.Vector3, dt = 1 / 60) {
    this.ledger.visible = ledgerVisible;
    if (ledgerVisible) this.ledger.rotation.y = .15 + Math.sin(time * 1.4) * .08;
    for (const c of this.contacts) {
      const dist = playerPos ? c.base.distanceTo(playerPos) : 99;
      c.model.animate(time * .6 + c.phase, 0, false, false, {
        dt, time: time + c.phase,
        wave: dist < 9 && dist > 3.5 ? 1 : 0,
        talk: dist <= 3.5 ? 1 : 0,
      });
    }
  }
}
