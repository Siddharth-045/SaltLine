import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createServer } from 'vite';
const server=await createServer({server:{middlewareMode:true},appType:'custom'});
after(()=>server.close());
const { Caches }=await server.ssrLoadModule('/src/world/caches.ts');
const { SaveStore, SAVE_KEY }=await server.ssrLoadModule('/src/engine/save.ts');
const { Heat }=await server.ssrLoadModule('/src/ai/heat.ts');
const { CHAPTERS }=await server.ssrLoadModule('/src/world/story.ts');
const buildings=Array.from({length:12},(_,i)=>({use:i===0?'home':i<4?'mission':'office',
  center:new THREE.Vector3(i*25,0,0), entrance:new THREE.Vector3(i*25,.2,16),
  interaction:new THREE.Vector3(i*25,.2,-12)}));
const interiors={buildings,home:buildings[0],missions:buildings.slice(1,4)};

test('all 105 missions can be completed in order, including surveys',()=>{
  const campaign=new Caches(new THREE.Scene(),interiors);
  assert.equal(campaign.total,105);
  for(let i=0;i<105;i++) {
    assert.equal(campaign.count,i);
    while(campaign.count===i) {
      const stop=campaign.stop; assert.ok(stop);
      let result=campaign.interact(stop.position);
      if(stop.seconds) result=campaign.update(stop.seconds+.1,0,stop.position,true);
      assert.ok(result===1 || result===2);
    }
  }
  assert.equal(campaign.complete,true); assert.equal(campaign.next,undefined);
  campaign.restore(8,1); assert.equal(campaign.count,8); assert.equal(campaign.stage,1);
});

test('story chapters and opening objectives are connected',()=>{
  assert.equal(CHAPTERS.length,7);
  for(const arc of CHAPTERS) { assert.equal(arc.titles.length,15); assert.equal(arc.lines.length,15); }
  const campaign=new Caches(new THREE.Scene(),interiors);
  assert.equal(campaign.current.title,'The Message');
  assert.deepEqual(campaign.current.stops.map(s=>s.action),['recover blue ledger','meet Nina','inspect photograph']);
  assert.ok(campaign.current.debrief.length && campaign.current.afterStops[1].length);
});

test('local saves validate data and heat clears completely',()=>{
  const memory=new Map(), storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
  const store=new SaveStore(storage), data={version:1,x:-100,z:20,yaw:0,health:100,cash:1250,completed:42,stage:1,style:2,hours:18};
  assert.equal(store.write(data),true); assert.deepEqual(store.load(),data);
  memory.set(SAVE_KEY,'invalid'); assert.equal(store.load(),undefined);
  const heat=new Heat([]); heat.offense(60,new THREE.Vector3()); heat.clear();
  assert.equal(heat.stars,0); assert.equal(heat.desiredUnits,0); assert.equal(heat.value,0);
});
