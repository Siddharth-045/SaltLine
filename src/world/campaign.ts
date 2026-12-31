import * as THREE from 'three';
import type { Building, Interiors } from './interiors';
import type { Coast } from './coast';
import { CHAPTERS, line, type StoryLine } from './story';

export const CAMPAIGN_TOTAL = CHAPTERS.length * 15;
export type Action = 'check in' | 'collect file' | 'deliver file' | 'survey' | 'return home' |
  'recover blue ledger' | 'meet Nina' | 'inspect photograph' | 'reach shore' | 'inspect facility';
export interface Stop { position: THREE.Vector3; entrance: THREE.Vector3; action: Action; seconds: number }
export interface Mission {
  title: string; chapter: string; stops: Stop[]; reward: number;
  debrief: StoryLine[]; afterStops?: StoryLine[][]; intro?: StoryLine[];
}
function debrief(chapter:number,n:number): StoryLine[] {
  if (chapter===1 && n===0) return [line('Market merchant','I remember her. Maya copied a receipt from this counter. I kept the original for you.')];
  if (chapter===2 && n===14) return [line('Nina Shore','The facility was never truly abandoned. I saw its lights from the water.'),
    line('Alex','Someone used the closure as cover. Leo might know how to read these records.')];
  if (chapter===3 && n===0) return [line('Leo Mercer','I can decode this. But you should know I used to work for Veyra Holdings.'),
    line('Alex','He knew the card number before I showed it to him.')];
  if (chapter===4 && n===14) return [line('Alex','Both accounts contain a piece of the truth. I will follow the records.')];
  if (chapter===5 && n===14) return [line('Unknown message','You have been looking for the ledger. Someone has been looking for you.'),
    line('Alex','The visitor was Dorian Veyra’s representative. The final archive should explain why.')];
  if (chapter===6 && n===12) return [line('Maya Vale · letter','I went into hiding to protect the residents. The ledger is the proof. I knew you would find it, Alex.')];
  if (chapter===6 && n===14) return [line('Maya Vale · call','Alex? I am safe. I can come home now. Thank you for keeping the city’s names alive.'),
    line('Alex','The records are out. For the first time in months, Harbor Residence feels like home.')];
  return [line('Alex',CHAPTERS[chapter].lines[n])];
}
export function createCampaign(interiors: Interiors, coast?: Coast): Mission[] {
  const candidates=interiors.buildings.filter(b=>b.use!=='home');
  const stop=(b: Building, action: Action): Stop => {
    const position=b.use==='mission' ? b.interaction.clone() : b.entrance.clone().add(new THREE.Vector3(0,0,-3.5));
    if (b.use==='home') position.copy(b.entrance).add(new THREE.Vector3(0,0,-5));
    return {position, entrance:b.entrance.clone(), action, seconds:action==='survey'?3:0};
  };
  const pier: Stop={position:new THREE.Vector3(-198.5,.28,20), entrance:new THREE.Vector3(-198.5,.28,20), action:'meet Nina', seconds:0};
  const photo=stop(interiors.home,'inspect photograph');
  photo.position.copy(interiors.home.entrance).add(new THREE.Vector3(2,0,-14));
  const shore=(index:number): Stop | undefined => {
    const island=coast?.islands[index%(coast.islands.length||1)]; if (!island || !coast) return;
    if (index===0) return {position:coast.facility.clone(),entrance:coast.facility.clone(),action:'inspect facility',seconds:0};
    const x=island.x+island.rx*.86,z=island.z;
    const position=new THREE.Vector3(x,coast.heightAt(x,z),z);
    return {position,entrance:position.clone(),action:'reach shore',seconds:0};
  };
  const missions: Mission[]=[];
  for (let chapter=0;chapter<CHAPTERS.length;chapter++) for (let n=0;n<15;n++) {
    const arc=CHAPTERS[chapter], index=chapter*15+n;
    const pool=chapter===1 ? candidates.filter(b=>b.use==='market') : candidates;
    const list=pool.length>2 ? pool : candidates;
    const a=index<3 ? interiors.missions[index] : list[(index*17+chapter*3)%list.length];
    const b=list[(list.indexOf(a)+1+chapter%4)%list.length];
    const c=list[(list.indexOf(b)+2+chapter%3)%list.length];
    const survey=(building: Building): Stop => ({...stop(building,'survey'),seconds:3+Math.floor(chapter/2)});
    let stops: Stop[];
    switch (n%5) {
      case 0: stops=[stop(a,'check in')]; break;
      case 1: stops=[stop(a,'collect file'),stop(b,'deliver file')]; break;
      case 2: stops=chapter>0 && chapter%2===0 ? [survey(a),survey(b)] : [survey(a)]; break;
      case 3: stops=chapter>=2 ? [stop(a,'check in'),survey(b),stop(c,'check in')] : [stop(a,'check in'),survey(b)]; break;
      default: stops=chapter>0 ? [stop(a,'collect file'),stop(b,'deliver file'),stop(interiors.home,'return home')]
        : [stop(a,'collect file'),stop(interiors.home,'return home')];
    }
    if (chapter===2 && n%3===0) { const island=shore(Math.floor(n/3)); if (island) stops.unshift(island); }
    if (index===0) {
      stops=[stop(interiors.missions[0],'recover blue ledger'),pier,photo];
      missions.push({title:'The Message',chapter:arc.name,stops,reward:250,
        afterStops:[
          [line('Alex','The blue ledger was hidden in plain sight. There is a note in the margin. Nina at the marina.')],
          [line('Nina Shore','Maya asked me about a yacht that sailed without its crew. I never saw her again.'),
           line('Nina Shore','Look at the photograph in your apartment. Someone moved it after she disappeared.')]
        ],
        debrief:[line('Alex','The photograph has a second figure behind Maya. That is the Veyra Holdings crest.'),
          line('Unknown message','You found the ledger. Now look at the photograph again. The market has the next piece.')],
        intro:[line('Alex','The next lead is the blue ledger at the harbor office. Then I need to find Nina at the marina.')]});
      continue;
    }
    missions.push({title:arc.titles[n],chapter:arc.name,stops,reward:250+chapter*50,
      debrief:debrief(chapter,n),intro:n===0?[line('Alex',arc.intro)]:undefined});
  }
  return missions;
}
