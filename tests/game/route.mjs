import {Hunt,blank} from '../../src/game/hunt.js'
import {pilot} from '../../src/game/pilot.js'
import assert from 'node:assert/strict'
let events={},won=false, phases=new Set(), locations=new Set(), timeline=[]
const g=new Hunt(blank(),e=>{
 events[e.type]=(events[e.type]||0)+1
 if(['parry','kill','gate','death','win','roar','musicBox'].includes(e.type)){timeline.push([g.clock,e.type,Math.round(e.x),g.h.hp,g.bullets]);if(e.type==='win')won=true}
})
for(let n=0;n<22000&&!won;n++){
 g.tick(pilot(g))
 if(g.boss)phases.add(g.boss.type+g.boss.phase)
 locations.add(g.zone)
}
console.log(timeline,events,locations,phases,g.h.x,g.h.act,g.p)
assert.equal(locations.size,5,'visits all 5 zones including Sanguine Nave')
assert.equal(phases.size,6,'fights all 6 phases across 3 bosses')
assert.ok(g.p.lever&&g.p.cleric&&g.p.valen&&g.p.malakor&&won)
for(const v of ['knight','crawler','cantor','gargoyle','ambusher']){
 assert.ok((g.p.kills[v]||0)>=1,`encounters and defeats ${v} variant on main route`)
}
assert.equal(events.desperation,3,'all 3 bosses execute unique desperation moves before death')
