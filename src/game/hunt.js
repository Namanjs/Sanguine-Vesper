// Fixed tick rules. All distances are art pixels and all action times are integral ticks.
import {HunterMotion} from '../animation/hunter-motion.js'
import {EnemyMotion} from '../animation/enemy-motion.js'
import {BossMotion} from '../animation/boss-motion.js'
import {
 DISTRICTS,RELICS,MERCHANT_STOCK,ROOM_MIN_X,ROOM_MAX_X,ROOM_GROUND_Y,
 EXIT_X,SIDE_X,STAR_TARGET,
 blankDistricts,sanitizeDistricts,hasRelic,canExitDistrict,exitGateBoss,bossDisplayName,
 computeWaterDepth,buildRoomObjects,syncRoomObjects,isRoomObjectiveMet,
 findCampaignDoor,findRoomInteractable
} from './districts.js'
export {DISTRICTS,RELICS,MERCHANT_STOCK,sanitizeDistricts}
const {abs,min,max,sign,round,sin,cos,PI}=Math
const bound=(v,a,b)=>max(a,min(b,v)),signTo=n=>n<0?-1:1

export const shrines=[
 {id:'vestry',guardian:'saw',title:'Groom of Ash',reward:'Honed cleaver · +25% bleed',name:'Bellfounder’s Loft',x:678,y:232,offset:102,rune:'ash',line:'We cast the bell with our wedding rings. It called our sons to war.'},
 {id:'ossuary',guardian:'fork',title:'Salt Sexton',reward:'Tempered greatblade · +20% posture damage',name:'Chapel of Salt',x:1344,y:384,offset:86,rune:'salt',line:'Her last wish was a door to the sky. We gave her the bell rope.'}
]
export const platforms=[
 {x0:648,x1:710,y:232,offset:102,kind:'shrine'},
 {x0:1314,x1:1372,y:384,offset:86,kind:'shrine'},
 // Zone 1 — Central Alley awning -> butcher balcony + rifleman perches + High Rooftop Branch
 {x0:430,x1:505,y:232,offset:36,kind:'wood'},
 {x0:525,x1:625,y:232,offset:68,kind:'stone'},
 {x0:735,x1:855,y:232,offset:72,kind:'catwalk'},
 {x0:885,x1:1055,y:232,offset:72,kind:'stone'},
 {x0:763,x1:809,y:232,offset:32,kind:'perch'},
 {x0:991,x1:1037,y:232,offset:32,kind:'perch'},
 // Zone 2 — Weeping Aqueduct stepping stone -> overhead catwalk + High West Vault & East Loft
 {x0:1120,x1:1265,y:384,offset:56,kind:'stone'},
 {x0:1295,x1:1358,y:384,offset:28,kind:'stone'},
 {x0:1390,x1:1585,y:384,offset:48,kind:'catwalk'},
 {x0:1620,x1:1705,y:384,offset:40,kind:'stone'},
 {x0:1730,x1:1822,y:384,offset:68,kind:'catwalk'},
 // Zone 3 — Broken viaduct ledge before Great Iron Bridge + High Belfry Optional Miniboss Arena
 {x0:1925,x1:2005,y:232,offset:34,kind:'stone'},
 {x0:2618,x1:2656,y:232,offset:28,kind:'stone'},
 {x0:2662,x1:2840,y:232,offset:52,kind:'stone'}
]
export const perches=platforms.filter(p=>p.kind==='perch')
export const shortcuts=[
 {id:'shortcut-alley',name:'Rooftop Winch',from:{x:1035,y:232,offset:72},to:{x:335,y:232,offset:0}},
 {id:'shortcut-aqueduct',name:'Aqueduct Sluice Bridge',from:{x:1790,y:384,offset:68},to:{x:1150,y:384,offset:56}}
]

export const MAX_FORGE=5
export const ARMORS={
 hunter:{name:'Yharnam Coat',desc:'Balanced hunter attire with no penalties',def:1,healthBonus:0,moveBonus:0,rallyBonus:0,gunBonus:0,fireBonus:0,bleedBonus:0,echoBonus:0,stepCostDelta:0,stepIfrDelta:0},
 charnel:{name:'Charnel Garb',desc:'-12% damage taken, +20% rally recovery',def:.88,healthBonus:0,moveBonus:0,rallyBonus:.20,gunBonus:0,fireBonus:0,bleedBonus:0,echoBonus:0,stepCostDelta:0,stepIfrDelta:0},
 choir:{name:'Choir Vestments',desc:'+25% pistol & Fire Paper damage, +15% echoes',def:.95,healthBonus:0,moveBonus:.03,rallyBonus:0,gunBonus:.25,fireBonus:.25,bleedBonus:0,echoBonus:.15,stepCostDelta:0,stepIfrDelta:0},
 inquisitor:{name:'Inquisitor Plate',desc:'-22% damage taken and +18 max health, slightly heavier dodge',def:.78,healthBonus:18,moveBonus:-.03,rallyBonus:0,gunBonus:0,fireBonus:0,bleedBonus:0,echoBonus:0,stepCostDelta:2,stepIfrDelta:0},
 seraph:{name:'Sanguine Shroud',desc:'+25% bleed, faster stride and +2 dodge i-frames',def:.94,healthBonus:0,moveBonus:.05,rallyBonus:.10,gunBonus:0,fireBonus:0,bleedBonus:.25,echoBonus:0,stepCostDelta:0,stepIfrDelta:2}
}

const gifts={cleric:'antler',valen:'lullaby',malakor:'choir'}
export const RUNES={
 ash:{name:'Ash wedding',desc:'Transform strikes deal 35% more damage'},
 salt:{name:'Salt vow',desc:'Recover 50% more rally health on melee hits'},
 antler:{name:'Split antler',desc:'Heavy strikes deal 30% more posture damage'},
 lullaby:{name:'Lullaby',desc:'Perfect guards and pistol parries restore 30 stamina'},
 choir:{name:'Last choir',desc:'Below half health, melee hits deal 25% more damage'},
 clawmark:{name:'Clawmark',desc:'+35% Visceral Execution damage'},
 rapture:{name:'Blood Rapture',desc:'Visceral Executions restore +30 HP'},
 writhe:{name:'Oedon Writhe',desc:'Visceral Executions restore +3 Bullets'}
}

const WORLD_LOOT=[
 {id:'alleyEchoes',x:575,y:232,offset:68,kind:'echoes',amount:350,label:'Coldblood Dew (+350 Echoes)'},
 {id:'armorCharnel',x:955,y:232,offset:72,kind:'armor',armor:'charnel',label:'Attire: Charnel Garb'},
 {id:'armorChoir',x:1195,y:384,offset:56,kind:'armor',armor:'choir',label:'Attire: Choir Vestments'},
 {id:'runeClaw',x:1488,y:384,offset:48,kind:'rune',rune:'clawmark',label:'Caryll Rune: Clawmark'},
 {id:'cryptPaper',x:1662,y:384,offset:40,kind:'paper',amount:3,label:'Fire Paper ×3'},
 {id:'runeRapture',x:1798,y:384,offset:0,kind:'rune',rune:'rapture',label:'Caryll Rune: Blood Rapture'},
 {id:'runeWrithe',x:2718,y:232,offset:0,kind:'rune',rune:'writhe',label:'Caryll Rune: Oedon Writhe'},
 {id:'naveCache',x:3490,y:232,offset:0,kind:'cache',echoes:600,paper:2,label:'Frenzied Coldblood & Fire Paper ×2'}
]
const WORLD_URNS=[
 {x:665,y:232},{x:1340,y:384},{x:1975,y:232}
]
const WORLD_PROPS=[
 {id:'prop-alley-crates',kind:'crate',x:248,y:232,offset:0,w:22,h:22,hp:2,drop:'echoes'},
 {id:'prop-alley-barrels',kind:'barrel',x:515,y:232,offset:0,w:20,h:24,hp:2,drop:'bullet'},
 {id:'prop-alley-loft',kind:'crate',x:920,y:232,offset:72,w:22,h:22,hp:2,drop:'vial'},
 {id:'prop-alley-candelabra',kind:'candelabra',x:865,y:232,offset:0,w:14,h:34,hp:1,drop:'fire'},
 {id:'prop-aq-barrel',kind:'barrel',x:1275,y:384,offset:0,w:20,h:24,hp:2,drop:'echoes'},
 {id:'prop-aq-crates',kind:'crate',x:1610,y:384,offset:0,w:22,h:22,hp:2,drop:'vial'},
 {id:'prop-bridge-barricade',kind:'barricade',x:1990,y:232,offset:0,w:24,h:28,hp:2,drop:'bullet'},
 {id:'prop-tomb-candelabra',kind:'candelabra',x:2940,y:232,offset:0,w:14,h:34,hp:1,drop:'fire'},
 {id:'prop-nave-pew1',kind:'pew',x:3615,y:232,offset:0,w:28,h:22,hp:2,drop:'echoes'},
 {id:'prop-nave-pew2',kind:'pew',x:3890,y:232,offset:0,w:28,h:22,hp:2,drop:'vial'},
 {id:'prop-nave-candelabra',kind:'candelabra',x:4280,y:232,offset:0,w:14,h:34,hp:1,drop:'fire'}
]
const NPC_LINES=[
 '“Outsider... stay off the cobbles. Even the church lanterns drink blood tonight.”',
 '“My father forgot our lullaby when the red moon rose. Take this music box — play it if you find him in Oedon’s Tombyard.”',
 '“Beware the Nave beyond the graves... the Archbishop still rings the red choir.”'
]
const BOSS_LINES={
 cleric:{
  wake:['The Antlered Cleric','“O... mercy... the choir burns beneath my ribs...”'],
  p2:['The Antlered Cleric','“HEAR THE BELLS — LET THE BONES SHATTER!”'],
  desp:['The Antlered Cleric','“NOT YET — LET THE BRIDGE BREAK BENEATH US!”'],
  kill:['The Antlered Cleric','“Ash... to the cold stone...”'],
  die:['The Antlered Cleric','“Silence... at last... the bells cease...”']
 },
 valen:{
  wake:['Father Valen','“Quiet, now. My little girl is asleep above the tannery.”'],
  music:['Father Valen','“That cursed tune... stop it! My head—!”'],
  p2:['Father Valen','“I buried the beast here. I laid the stone myself!”'],
  desp:['Father Valen','“BLOOD FOR THE STONE — I WILL NOT DIE IN THE DARK!”'],
  kill:['Father Valen','“Another grave to dig before she wakes.”'],
  die:['Father Valen','“Tell her I remembered the last verse.”']
 },
 malakor:{
  wake:['Archbishop Malakor','“Kneel, stray lamb of the alley. Even the Paleblood weeps beneath this roof.”'],
  mid:['Archbishop Malakor','“Your steel is loud, hunter, yet your penance barely begins.”'],
  p2:['Archbishop Malakor','“BEHOLD THE RED CHOIR — LET THE GLASS SHATTER!”'],
  desp:['Archbishop Malakor','“WITNESS THE FINAL VESPER — BURN IN THE RED CHOIR!”'],
  kill:['Archbishop Malakor','“Anointed in crimson. Remain upon the altar.”'],
  die:['Archbishop Malakor','“The moon... closes its eye... Night... eternal...”']
 }
}

export function enemyBox(e){
 const beast=e.type==='valen'&&e.phase===2
 const hw=e.type==='cleric'?36:beast?30:e.type==='malakor'?24:e.type==='troll'?20:e.variant==='crawler'?17:e.type==='dog'?19:e.type==='valen'?15:e.miniboss?14:e.type==='saw'?12:11
 const bh=e.type==='cleric'?132:e.type==='malakor'?116:beast?95:e.type==='troll'?76:e.type==='valen'?72:e.miniboss?66:e.type==='fork'?62:e.variant==='crawler'?20:e.type==='dog'?28:56
 const feet=e.y-e.offset
 return {x0:e.x-hw,x1:e.x+hw,y0:feet-bh,y1:feet}
}
export function hunterBox(h){
 const feet=h.y-h.offset
 const bh=h.crouch?22:46
 return {x0:h.x-9,x1:h.x+9,y0:feet-bh,y1:feet}
}
function segHitT(ax,ay,bx,by,x0,y0,x1,y1){
 let t0=0,t1=1,dx=bx-ax,dy=by-ay
 for(const [p,q] of [[-dx,ax-x0],[dx,x1-ax],[-dy,ay-y0],[dy,y1-ay]]){
  if(p===0){if(q<0)return null}
  else{const t=q/p;if(p<0){if(t>t1)return null;if(t>t0)t0=t}else{if(t<t0)return null;if(t<t1)t1=t}}
 }
 return t0<=t1?t0:null
}
function segHitsBox(ax,ay,bx,by,x0,y0,x1,y1){
 return segHitT(ax,ay,bx,by,x0,y0,x1,y1)!==null
}
export function weaponReach(wpn,ext,poseLen){
 if(wpn===2)return ext?74:38
 if(wpn===3)return ext?58:39
 if(wpn===4)return ext?29:33
 return poseLen
}
export function bladeOf(h,p){
 const fy=h.y-h.offset
 return {
  baseX:h.x+h.d*max(4,p.arm),baseY:fy-(p.gripV+p.shV-2)*.5,
  x:h.x+h.d*p.grip,y:fy-p.gripV,angle:p.angle,len:weaponReach(h.wpn||0,!!h.ext,p.length),d:h.d
 }
}
function sweepHitsBox(prev,cur,box){
 for(let k=0;k<=4;k++){
  const u=k*.25
  const bx=prev.baseX+(cur.baseX-prev.baseX)*u,by=prev.baseY+(cur.baseY-prev.baseY)*u
  const gx=prev.x+(cur.x-prev.x)*u,gy=prev.y+(cur.y-prev.y)*u
  const ang=prev.angle+(cur.angle-prev.angle)*u,len=prev.len+(cur.len-prev.len)*u
  const tx=gx+cos(ang)*len*cur.d,ty=gy-sin(ang)*len
  if(segHitsBox(gx,gy,tx,ty,box.x0,box.y0,box.x1,box.y1)||segHitsBox(bx,by,gx,gy,box.x0,box.y0,box.x1,box.y1))return true
 }
 return false
}
function sweepVolHitsBox(prev,cur,box){
 const r=cur.r||0
 const x0=box.x0-r,y0=box.y0-r,x1=box.x1+r,y1=box.y1+r
 if(cur.kind==='arc'){
  const p=prev?.kind==='arc'?prev:cur
  for(let k=0;k<=4;k++){
   const u=k*.25
   const bx=p.baseX+(cur.baseX-p.baseX)*u,by=p.baseY+(cur.baseY-p.baseY)*u
   const gx=p.x+(cur.x-p.x)*u,gy=p.y+(cur.y-p.y)*u
   const ang=p.angle+(cur.angle-p.angle)*u,len=p.len+(cur.len-p.len)*u
   const tx=gx+cos(ang)*len*cur.d,ty=gy-sin(ang)*len
   if(segHitsBox(gx,gy,tx,ty,x0,y0,x1,y1))return true
   if(!cur.skipArm&&segHitsBox(bx,by,gx,gy,x0,y0,x1,y1))return true
  }
  return false
 }
 const p=prev?.kind==='seg'?prev:cur
 for(let k=0;k<=4;k++){
  const u=k*.25
  const ax=p.ax+(cur.ax-p.ax)*u,ay=p.ay+(cur.ay-p.ay)*u
  const bx=p.bx+(cur.bx-p.bx)*u,by=p.by+(cur.by-p.by)*u
  if(segHitsBox(ax,ay,bx,by,x0,y0,x1,y1))return true
 }
 return false
}
function sweepVolsHitBox(prevList,curList,box){
 for(let i=0;i<curList.length;i++){
  if(sweepVolHitsBox(prevList?.[i],curList[i],box))return true
 }
 return false
}
const BIPED_TIP={torch:20,saw:28,fork:41,rifle:29,troll:34}
export function enemyStrikePhases(e,a){
 const w=a.wind,k=a.kind
 if(k==='shot'||k==='volley'||k==='pillars'||k==='chant')return []
 if(k==='combo'){
  return [
   {id:0,prime:w-1,start:w,end:w+3,dmg:a.dmg,ifr:32},
   {id:1,prime:w+11,start:w+12,end:w+16,dmg:a.dmg,ifr:26}
  ]
 }
 if(k==='rampage'){
  return [
   {id:0,prime:w-1,start:w,end:w+3,dmg:a.dmg,ifr:32},
   {id:1,prime:null,start:w+18,end:w+21,dmg:round(e.damage*1.15),ifr:32,lowSlam:true}
  ]
 }
 if(k==='flurry'){
  const phases=[
   {id:0,prime:w-1,start:w,end:w+2,dmg:a.dmg,ifr:8,claw:'near'},
   {id:1,prime:w+3,start:w+4,end:w+9,dmg:a.dmg,ifr:8,claw:'far'},
   {id:2,prime:w+14,start:w+15,end:w+18,dmg:a.dmg,ifr:a.desperation?10:30,claw:'near'}
  ]
  if(a.desperation==='frenzy'){
   phases.push({id:3,prime:w+24,start:w+25,end:w+29,dmg:round(e.damage*1.15),ifr:32,claw:'far'})
  }
  return phases
 }
 if(a.desperation==='cataclysm'&&k==='tremor'){
  return [
   {id:0,prime:null,start:w,end:w+4,dmg:a.dmg,ifr:24,lowSlam:true},
   {id:1,prime:null,start:w+22,end:w+26,dmg:round(a.dmg*1.1),ifr:32,lowSlam:true}
  ]
 }
 if(e.type==='valen'&&e.phase===1&&k==='spin'){
  return [{id:0,prime:w-3,start:w,end:w+4,dmg:a.dmg,ifr:32,holdPrime:true}]
 }
 if(e.type==='cleric'&&k==='backhand'){
  return [{id:0,prime:w-3,start:w,end:w+3,dmg:a.dmg,ifr:32,holdPrime:true}]
 }
 if(e.type==='dog'&&(k==='leap'||k==='dive')){
  return [{id:0,prime:w-3,start:w-2,end:w+3,dmg:a.dmg,ifr:32}]
 }
 const lowSlam=k==='slam'||k==='tremor'||k==='surge'
 const activeLen=k==='charge'||k==='sweep'||k==='flail'||k==='lance'?4:3
 return [{id:0,prime:lowSlam?null:w-1,start:w,end:w+activeLen,dmg:a.dmg,ifr:32,lowSlam}]
}
export function enemyVolumes(e,p,a,phase){
 const fy=e.y-e.offset,d=e.d,k=a.kind
 if(e.type==='dog'){
  const y=18-p.dip,sh=8+p.stretch*3,skX=sh+8+5*p.bite,skY=y+4+p.neck
  return [{kind:'seg',ax:e.x+d*(sh-2),ay:fy-y,bx:e.x+d*(skX+12),by:fy-skY,r:5}]
 }
 if(e.type==='cleric'){
  if(phase.lowSlam){
   const vols=[{
    kind:'seg',
    ax:e.x+d*max(12,p.clawU-28),ay:fy-max(6,p.clawV+8),
    bx:e.x+d*(p.clawU+18),by:fy-max(4,p.clawV),r:8
   }]
   if(k==='tremor'){
    vols.push({
     kind:'seg',
     ax:e.x+d*max(-4,p.farU-28),ay:fy-max(6,p.farV+8),
     bx:e.x+d*(p.farU+16),by:fy-max(4,p.farV),r:7
    })
   }
   return vols
  }
  const near={
   kind:'seg',
   ax:e.x+d*(p.clawU*.45+p.chestU*.55),ay:fy-(p.clawV*.45+p.chestV*.55),
   bx:e.x+d*(p.clawU+16),by:fy-(p.clawV-2),r:8
  }
  if(k==='leap'){
   return [near,{
    kind:'seg',
    ax:e.x+d*(p.farU*.45+p.chestU*.55),ay:fy-(p.farV*.45+p.chestV*.55),
    bx:e.x+d*(p.farU+14),by:fy-(p.farV-2),r:6
   }]
  }
  return [near]
 }
 if(e.type==='valen'&&e.phase===2){
  const makeClaw=(u,v)=>({
   kind:'seg',
   ax:e.x+d*(u*.4+p.chestU*.6),ay:fy-(v*.4+p.chestV*.6),
   bx:e.x+d*(u+13),by:fy-(v-2),r:7
  })
  if(k==='leap')return [makeClaw(p.nearU,p.nearV),makeClaw(p.farU,p.farV)]
  if(phase.claw==='far')return [makeClaw(p.farU,p.farV)]
  return [makeClaw(p.nearU,p.nearV)]
 }
 if(e.type==='valen'){
  const len=e.ext?46:30
  return [{
   kind:'arc',baseX:e.x+d*p.shoulder,baseY:fy-p.shV,
   x:e.x+d*p.handU,y:fy-p.handV,angle:p.wAng,len,d,r:e.ext?5:4,skipArm:false
  }]
 }
 if(e.type==='malakor'){
  if(k==='lance'){
   return [{
    kind:'arc',baseX:e.x+d*p.lean,baseY:fy-p.staffV,
    x:e.x+d*p.staffU,y:fy-p.staffV,angle:p.staffAng,len:44,d,r:4.5,skipArm:false
   }]
  }
  if(phase.lowSlam){
   return [
    {kind:'seg',ax:e.x+d*12,ay:fy-14,bx:e.x+d*(p.flailU+18),by:fy-max(6,p.flailV-6),r:7},
    {kind:'arc',baseX:e.x+d*p.staffU,baseY:fy-p.staffV,x:e.x+d*p.staffU,y:fy-p.staffV,angle:p.staffAng,len:36,d,r:6,skipArm:true}
   ]
  }
  const flail={
   kind:'seg',
   ax:e.x+d*(p.lean+4),ay:fy-(p.hover+38),
   bx:e.x+d*(p.flailU+18),by:fy-(p.flailV-6),r:7
  }
  if(k==='dive'){
   return [flail,{
    kind:'arc',baseX:e.x+d*p.lean,baseY:fy-p.staffV,
    x:e.x+d*p.staffU,y:fy-p.staffV,angle:p.staffAng,len:44,d,r:5,skipArm:false
   }]
  }
  return [flail]
 }
 const len=BIPED_TIP[e.type]||24
 const r=e.type==='troll'?6:e.type==='fork'||e.type==='rifle'?3.5:4
 return [{
  kind:'arc',baseX:e.x+d*p.arm,baseY:fy-p.y,
  x:e.x+d*p.hand,y:fy-p.height,angle:p.angle,len,d,r,skipArm:!!phase.lowSlam
 }]
}

export const zones=['Central Alley','Weeping Aqueduct','Great Iron Bridge',"Oedon’s Tombyard",'The Sanguine Nave']
export const attributes=['Vitality','Endurance','Strength','Bloodtinge']
export const bosses=['The Antlered Cleric Abomination','Father Valen, the Blood-Drunk Hunter','Archbishop Malakor, the Weeping Seraph']
export const key='vesper.hunt.3'
export const stats=p=>{
 const arm=ARMORS[p?.armor]||ARMORS.hunter
 const astro=hasRelic(p,'astrolabe')?1.12:1
 return {
  health:100+p.levels[0]*14+(arm.healthBonus||0)+(p?.districts?.tonic?12:0),
  stamina:96+p.levels[1]*11,
  power:(1+p.levels[2]*.13)*astro,
  gun:round((10+p.levels[3]*5)*(1+(arm.gunBonus||0))*astro)
 }
}
export const blank=(cycle=0,rush=false)=>({
 guestId:null,playTicks:0,deaths:0,updatedAt:0,
 clearedAt:{cleric:null,valen:null,malakor:null},bestRush:null,
 levels:[0,0,0,0],cycle,rush,echoes:0,lever:false,cleric:false,valen:false,malakor:false,
 lamp:0,stain:null,ext:false,wpn:0,
 armor:'hunter',armors:['hunter'],forge:[0,0,0,0,0],kills:{},
 musicBox:false,npcStep:0,loot:[],runes:[],equipped:[],
 districts:blankDistricts()
})
export const ARTS={
 cleaver:{name:'Vein cut',desc:'Low cut that restores rally health and builds bleed',cost:18,style:'rising',wind:9,recovery:18,power:22,poise:12,bleed:56,rallyMult:1,weight:4,drive:3},
 cleaverExt:{name:'Crook',desc:'Hook lighter foes and drag them within reach',cost:24,style:'cleaverSweep',wind:15,recovery:23,power:36,poise:54,rallyMult:.32,weight:5,drive:1},
 silver:{name:'Parting point',desc:'Piercing thrust followed by a retreat',cost:20,style:'thrust',thrust:true,pierce:true,wind:10,recovery:19,power:38,poise:30,rallyMult:.28,weight:4,drive:4},
 reliquary:{name:'Vesper bell',desc:'Armored blow that sends a shockwave both ways',cost:40,style:'greatCleave',heavy:true,playerArmor:true,wind:26,recovery:32,power:98,poise:112,rallyMult:.38,weight:8,drive:1},
 flail:{name:'Censer lash',desc:'Spinning iron snap that cracks shields and posture',cost:20,style:'overhead',shieldBreak:true,wind:12,recovery:20,power:44,poise:68,bleed:22,rallyMult:.45,weight:6,drive:2.5},
 flailExt:{name:'Chain sweep',desc:'Wide uncoiled whip arc that lashes distant crowds',cost:25,style:'cleaverSweep',wind:15,recovery:23,power:52,poise:56,bleed:34,rallyMult:.4,weight:6,drive:1.5},
 hammer:{name:'Sanctum strike',desc:'Crushing blunt blow that breaks guards and armor',cost:22,style:'overhead',heavy:true,crush:true,shieldBreak:true,wind:14,recovery:21,power:62,poise:84,rallyMult:.48,weight:7,drive:3},
 hammerExt:{name:'Bell toll',desc:'Armored earthshaker slam sending dual shockwaves',cost:42,style:'greatCleave',heavy:true,crush:true,shieldBreak:true,playerArmor:true,wind:28,recovery:34,power:112,poise:132,rallyMult:.5,weight:9,drive:.8},
 twins:{name:'Mercy lunge',desc:'Blinding forward stab that slips past armor',cost:16,style:'thrust',thrust:true,pierce:true,wind:8,recovery:15,power:32,poise:20,bleed:42,rallyMult:.48,weight:3,drive:5.5},
 twinsExt:{name:'Crimson flurry',desc:'Relentless dual-blade rush with rapid bleed and rally',cost:18,style:'lunge',multiHit:true,wind:7,recovery:16,power:25,poise:18,bleed:38,rallyMult:.78,weight:3,drive:4.8}
}
export function weaponStance(wpn,ext){
 if(wpn===1){
  return ext
   ?{id:'reliquary',name:'Greatblade · Reliquary',trait:'2H · ARMOR',twoHand:true,move:.42,stepCost:22,backCost:16,stepIfr:9,stepSpd:4.25,stepSpan:25}
   :{id:'silver',name:'Greatblade · Silver',trait:'1H · PIERCE',twoHand:false,move:.56,stepCost:14,backCost:11,stepIfr:13,stepSpd:5.35,stepSpan:19}
 }
 if(wpn===2){
  return ext
   ?{id:'flailExt',name:'Chain Flail · Uncoiled',trait:'1H · WHIP',twoHand:false,move:.47,stepCost:18,backCost:14,stepIfr:11,stepSpd:4.75,stepSpan:22}
   :{id:'flail',name:'Chain Flail · Coiled',trait:'1H · STAGGER',twoHand:false,move:.52,stepCost:16,backCost:13,stepIfr:12,stepSpd:5.05,stepSpan:21}
 }
 if(wpn===3){
  return ext
   ?{id:'hammerExt',name:'Church Hammer · Kirk',trait:'2H · CRUSH',twoHand:true,move:.39,stepCost:24,backCost:18,stepIfr:8,stepSpd:4.05,stepSpan:26}
   :{id:'hammer',name:'Church Hammer · Mace',trait:'1H · CRUSH',twoHand:false,move:.51,stepCost:16,backCost:13,stepIfr:12,stepSpd:4.95,stepSpan:21}
 }
 if(wpn===4){
  return ext
   ?{id:'twinsExt',name:'Twin Blades · Split',trait:'2H · FLURRY',twoHand:true,move:.61,stepCost:11,backCost:9,stepIfr:15,stepSpd:5.75,stepSpan:17}
   :{id:'twins',name:'Twin Blades · Linked',trait:'1H · SWIFT',twoHand:false,move:.58,stepCost:12,backCost:10,stepIfr:14,stepSpd:5.55,stepSpan:18}
 }
 return ext
  ?{id:'cleaverExt',name:'Cleaver · Extended',trait:'1H · REACH',twoHand:false,move:.48,stepCost:18,backCost:14,stepIfr:11,stepSpd:4.8,stepSpan:22}
  :{id:'cleaver',name:'Cleaver · Folded',trait:'1H · BLEED',twoHand:false,move:.54,stepCost:15,backCost:12,stepIfr:13,stepSpd:5.2,stepSpan:20}
}
export function bossRank(r){
 if(!r)return null
 const secs=r.ticks/60
 if(r.hits===0&&secs<=180)return 'S+'
 if(r.hits<=2&&secs<=210)return 'S'
 if(r.hits<=6&&secs<=280)return 'A'
 return 'B'
}

// [hp, range, speed, damage, wind, drop, poiseMax]
const family={
 torch:[74,34,1.12,16,36,85,34],
 saw:[92,40,1.26,20,33,105,44],
 fork:[105,58,1.02,20,42,115,48],
 rifle:[68,232,0,17,52,135,28],
 dog:[56,38,2.05,13,28,90,24],
 troll:[275,56,.92,34,54,420,120],
 cleric:[820,88,1.24,30,48,1600,240],
 valen:[920,58,1.72,24,34,2800,145],
 malakor:[1060,86,1.48,28,42,4800,220]
}
const VARIANTS={
 knight:[132,58,.96,22,40,185,66],
 crawler:[64,36,1.72,15,24,115,26],
 cantor:[86,135,.96,15,36,135,38],
 gargoyle:[78,145,1.55,18,30,165,34],
 ambusher:[82,44,1.38,22,26,145,40]
}
// [type, x, y=232, variant=null, extra=null]
const roster=[
 ['torch',390],['saw',579],['saw',680,232,'ambusher'],['fork',732],['rifle',786],
 ['torch',910,232,'cantor'],['torch',941],['rifle',1014],
 ['dog',1210,384],['dog',1360,384,'crawler'],['troll',1512,384],['dog',1690,384],['saw',1765,384],
 ['fork',1945,232,'knight'],['saw',2010],['cleric',2442],
 ['fork',2760,232,'knight',{miniboss:true,name:'Iron Inquisitor',offset:52,rewardArmor:'inquisitor',id:'miniboss-inquisitor'}],
 ['dog',2770,232,'gargoyle'],['dog',2795],['torch',2832],['valen',3285],
 ['fork',3648,232,'knight'],['malakor',4190]
]
const zoneAt=(x,y)=>x>=3575?4:x>=2790?3:x>=1980?2:y>257?1:0
const isBeastType=e=>e.type==='dog'||e.type==='cleric'||(e.type==='valen'&&e.phase===2)
const isArmoredType=e=>e.type==='troll'||e.type==='saw'||e.type==='fork'||(e.type==='valen'&&e.phase===1)||e.type==='malakor'
function hero(x,y){
 return {
  type:'hunter',x,y,offset:0,vy:0,crouch:false,d:1,vx:0,act:'idle',age:0,span:0,
  ifr:0,stepIfr:0,flash:0,stride:0,combo:0,comboTime:0,hitCombo:0,counterTime:0,wait:0,
  ext:false,wpn:0,rally:0,rallyTime:0,attack:null,backstep:false,dropThrough:0,
  fireBuff:0,bloodSoak:0,chargeTicks:0,chargeChimed:false
 }
}

export class Hunt {
 constructor(progress,notify=()=>{},save=()=>{}){
  this.p=progress;this.notify=notify;this.persist=save
  if(!Array.isArray(this.p.loot))this.p.loot=[]
  if(!Array.isArray(this.p.runes))this.p.runes=[]
  if(!Array.isArray(this.p.equipped))this.p.equipped=[]
  if(!Array.isArray(this.p.armors))this.p.armors=['hunter']
  if(!this.p.armors.includes('hunter'))this.p.armors.unshift('hunter')
  if(typeof this.p.armor!=='string'||!Object.hasOwn(ARMORS,this.p.armor)||!this.p.armors.includes(this.p.armor))this.p.armor='hunter'
  if(!Array.isArray(this.p.forge)||this.p.forge.length!==5){
   this.p.forge=Array.from({length:5},(_,i)=>bound((this.p.forge?.[i]|0)||0,0,MAX_FORGE))
  }
  if(!this.p.kills||typeof this.p.kills!=='object'||Array.isArray(this.p.kills))this.p.kills={}
  this.p.districts=sanitizeDistricts(this.p.districts)
  if(!this.p.rush){
   for(const [boss,id] of Object.entries(gifts)){
    if(this.p[boss]&&!this.p.runes.includes(id))this.p.runes.push(id)
   }
   if(this.p.valen&&!this.p.armors.includes('seraph'))this.p.armors.push('seraph')
  }
  this.clock=0;this.time=0;this.freeze=0;this.zone=-1;this.deaths=0
  this.room=-1;this.roomPlatforms=[];this.roomObjects=[];this.waterDepth=0
  this.roomTime=0;this.roomWaterCd=0;this._campaign=null;this._roomEntry=null;this._roomHintShown=false
  this.rushStats=this.p.rush?{ticks:0,hits:0,parries:0}:null
  this.start()
 }
 get maxVials(){
  const p=this.p
  const lampTier=p.rush?0:(p.valen?2:p.cleric?1:0)
  return 6+lampTier+(hasRelic(p,'chalice')?1:0)
 }
 get price(){let n=this.p.levels.reduce((a,b)=>a+b,0);return round(135+n*60+n*n*8)}
 get boss(){return this.enemies.find(e=>e.boss&&e.awake&&e.hp>0)}
 get armor(){return ARMORS[this.p.armor]||ARMORS.hunter}
 hasRune(id){return this.p.equipped?.includes(id)}
 toggleRune(id){
  if(!this.p.runes?.includes(id))return false
  const eq=this.p.equipped
  const idx=eq.indexOf(id)
  if(idx>=0)eq.splice(idx,1)
  else{if(eq.length>=2)eq.shift();eq.push(id)}
  this.save();this.emit('select');return true
 }
 equipArmor(id){
  if(typeof id!=='string'||!Object.hasOwn(ARMORS,id)||!this.p.armors.includes(id))return false
  const oldMax=stats(this.p).health
  this.p.armor=id
  const newMax=stats(this.p).health
  this.h.hp=bound(this.h.hp+max(0,newMax-oldMax),1,newMax)
  this.h.rally=min(this.h.rally,max(0,newMax-this.h.hp))
  this.save();this.emit('select');return true
 }
 forgeCost(index){
  if(!Number.isInteger(index)||index<0||index>=5)return null
  const rank=this.p.forge[index]|0
  if(rank>=MAX_FORGE)return null
  return round(220+rank*260+rank*rank*140)
 }
 forgeWeapon(index){
  const cost=this.forgeCost(index)
  if(cost===null||this.p.echoes<cost)return false
  this.p.echoes-=cost
  this.p.forge[index]=(this.p.forge[index]|0)+1
  this.save();this.emit('forge',this.h.x,this.h.y-this.h.offset-24,this.p.forge[index],this.h.d,{wpn:index})
  return true
 }
 grantArmor(id){
  if(!Object.hasOwn(ARMORS,id)||this.p.armors.includes(id))return false
  this.p.armors.push(id)
  return true
 }
 emit(type,x=this.h.x,y=this.h.y-this.h.offset,n=0,d=this.h.d,extra=null){
  this.notify(extra?{type,x,y,n,d,...extra}:{type,x,y,n,d})
 }
 banner(title,small='',duration=125){this.message={title,small,duration,left:duration}}
 say(speaker,text,voice='voiceBoss',duration=210){
  this.dialogue={speaker,text,duration,left:duration}
  this.emit(voice,this.h.x,this.h.y-40)
 }
 save(){if(!this.p.rush)this.persist({...this.p,ext:this.h.ext,wpn:this.h.wpn||0})}
 makeEnemy(type,ex,y,boss=false,variant=null,extra=null){
   const [hp,range,speed,damage,wind,drop,poiseMax]=(variant&&VARIANTS[variant])||family[type]
   const mb=!!extra?.miniboss
   const baseHp=mb?360:round(hp*(extra?.hpMult??1))
   const full=round(baseHp*(1+this.p.cycle*.36))
   const startOff=extra?.offset ?? (type==='rifle'?32:variant==='gargoyle'?44:0)
   return {
    ...hero(ex,y),type,variant:variant||null,boss,miniboss:mb,
    name:extra?.name||null,rewardArmor:extra?.rewardArmor||null,minibossId:extra?.id||null,
    hp:full,max:full,range,speed,
    damage:round((mb?26:damage)*(1+this.p.cycle*.21)),wind,drop:mb?900:drop,home:ex,d:-1,
    awake:false,delay:18,phase:1,poise:0,poiseMax:mb?110:poiseMax,poiseTimer:0,
    bleed:0,bleedMax:boss?220:mb?150:type==='troll'?140:80,bleedTimer:0,
    limb:0,limbsBroken:0,broken:false,sequence:0,hitsTaken:0,
    musicCount:0,midLine:false,
    offset:startOff,homeOffset:startOff,
    onPlatform:!!extra?.onPlatform,roomBounds:extra?.roomBounds||null,
    lurking:variant==='ambusher',
    shieldBreak:0,chantCd:variant==='cantor'?90:0,buffTimer:0,
    desperationReady:false,desperationUsed:false
   }
 }
 start(){
  const p=this.p
  this.room=-1;this.roomPlatforms=[];this.roomObjects=[];this.waterDepth=0
  this.roomTime=0;this.roomWaterCd=0;this._campaign=null;this._roomEntry=null;this._roomHintShown=false
  const lampX=p.lamp===2?3530:p.lamp===1?2688:140
  const x=p.rush?2085:lampX
  this.h=hero(x,232);this.h.ext=!!p.ext;this.h.wpn=(p.wpn>=0&&p.wpn<=4)?(p.wpn|0):0
  this.h.hp=stats(p).health;this.h.sp=stats(p).stamina
  this.motion=new HunterMotion();this.motion.update(this.h,this.time,false)
  this.enemyMotion=new EnemyMotion();this.bossMotion=new BossMotion()
  const lampTier=p.rush?0:(p.valen?2:p.cleric?1:0)
  this.vials=this.maxVials;this.bullets=14+lampTier*2;this.bloodBullets=0;this.bombs=4;this.papers=max(2,this.papers||2)
  this.darts=[];this.fires=[];this.waves=[];this.pillars=[];this.pending=null;this.victory=0;this.freeze=0
  this.dialogue=null;this.introTicks=0;this.introBoss=null;this.lightning=0
  if(p.rush&&!this.rushStats)this.rushStats={ticks:0,hits:0,parries:0}
  this.graves=[2882,2995,3109,3208,3345,3447].map((gx,i)=>({x:gx,h:[28,35,39,22,28,37][i],hp:2}))
  this.urns=p.rush?[]:WORLD_URNS.map(u=>({...u,hp:1}))
  this.props=p.rush?[]:WORLD_PROPS.map(pr=>({...pr,maxHp:pr.hp}))
  this.pickups=p.rush?[]:WORLD_LOOT.filter(l=>!p.loot.includes(l.id)).map(l=>({...l,taken:false}))
  this.enemies=[]
  for(const [type,ex,y=232,variant=null,extra=null] of roster){
   const boss=type==='cleric'||type==='valen'||type==='malakor'
   if(p.rush&&!boss||boss&&p[type])continue
   if(extra?.id&&p.loot.includes(extra.id))continue
   this.enemies.push(this.makeEnemy(type,ex,y,boss,variant,extra))
  }
  this.zone=zoneAt(x,232)
  if(p.rush)this.banner('Boss Rush','Three Great Foes')
  else if(p.malakor){this.victory=1;this.banner('Nightmare Slain')}
  else this.banner(zones[this.zone],p.lamp===2?'Lantern III':p.lamp===1?'Lantern II':'Lantern I',112)
 }
 warp(lampIndex){
  if(this.p.rush)return false
  if(lampIndex===1&&!this.p.cleric)return false
  if(lampIndex===2&&!this.p.valen)return false
  this.p.lamp=lampIndex
  this.start()
  this.h.x=lampIndex===2?3530:lampIndex===1?2688:94
  this.message=null;this.save();this.emit('travel')
  this.banner(zones[this.zone],lampIndex===2?'Lantern III':lampIndex===1?'Lantern II':'Lantern I',95)
  return true
 }
 level(i){
  if(this.price>this.p.echoes||i<0||i>3)return false
  this.p.echoes-=this.price;this.p.levels[i]++
  this.h.hp=stats(this.p).health;this.h.sp=stats(this.p).stamina;this.h.rally=0;this.save();this.emit('level');return true
 }
 interactable(duck=this.h.crouch){
  const h=this.h,p=this.p,near=(x,y=232,off=0)=>abs(h.x-x)<27&&abs(h.y-y)<15&&abs(h.offset-off)<16
  if(h.act==='climb')return {id:'climb',label:'Climb'}
  if(this.room>=0)return findRoomInteractable(h,this.roomObjects,p,duck)
  if(!p.rush&&p.stain&&p.stain.amount>0&&near(p.stain.x,p.stain.y))return {id:'stain',label:'Recover '+p.stain.amount+' echoes'}
  if(!p.rush){
   const shrine=shrines.find(a=>near(a.x,a.y,a.offset))
   if(shrine&&this.isGrounded()&&!this.boss){
    const other=shrines.find(a=>a!==shrine)
    const visited=p.loot.includes(shrine.id),linked=visited&&p.loot.includes(other.id)
    const trial=visited&&!p.loot.includes('trial-'+shrine.id)&&!this.enemies.some(e=>e.vow===shrine&&e.hp>0)
    if(trial&&duck)return {id:'trial',shrine,label:'Challenge '+shrine.title}
    return {id:'shrine',shrine,other,linked,trial,label:linked?'Bell passage · '+other.name:visited?'Read inscription':'Ring the votive bell'}
   }
   const item=this.pickups.find(l=>!l.taken&&near(l.x,l.y,l.offset))
   if(item)return {id:'loot',item,label:'Take '+item.label}
   for(const sc of shortcuts){
    const open=p.loot.includes(sc.id)
    if(near(sc.from.x,sc.from.y,sc.from.offset)){
     return {id:'shortcut',shortcut:sc,end:'from',open,label:open?'Use '+sc.name:'Release '+sc.name}
    }
    if(near(sc.to.x,sc.to.y,sc.to.offset)){
     return {id:'shortcut',shortcut:sc,end:'to',open,label:open?'Use '+sc.name:'Locked from above'}
    }
   }
  }
  if(!p.rush&&!this.boss&&near(278,232,0))return {id:'npc',label:'Speak at Red Lantern'}
  if(!p.rush&&(near(94)||p.cleric&&near(2688)||p.valen&&near(3530)))return {id:'rest',label:'Rest at lantern'}
  if(near(210)||near(1880))return {id:'gate',label:p.lever?(near(210)?'Crypt passage · Aqueduct Gate':'Return · Central Alley'):near(210)?'Inspect gate':'Pull gate lever'}
  for(const x of [1082,1836])if(near(x)||near(x,384))return {id:'ladder',x,label:h.y===232?'Descend ladder':'Ascend ladder'}
  if(!p.rush&&!this.boss&&this.isGrounded()){
   const door=findCampaignDoor(h)
   if(door)return door
  }
  return null
 }
 enterRoom(roomIndex,spawnX=EXIT_X+16){
  const def=DISTRICTS[roomIndex]
  if(!def||this.p.rush||this.boss)return false
  if(this.room<0){
   this._campaign={
    enemies:this.enemies,graves:this.graves,urns:this.urns,props:this.props,pickups:this.pickups
   }
   this._roomEntry={room:roomIndex,x:def.enter.x,y:def.enter.y}
  }
  this.room=roomIndex
  this.roomTime=0;this.roomWaterCd=0;this._roomHintShown=false
  this.p.districts.visited[roomIndex]=true
  this.graves=[];this.urns=[];this.props=[];this.pickups=[]
  this.darts=[];this.fires=[];this.waves=[];this.pillars=[]
  this.roomPlatforms=def.platforms.map(pl=>({...pl}))
  this.roomObjects=buildRoomObjects(roomIndex,this.p,0)
  this.waterDepth=computeWaterDepth(roomIndex,0,!!this.p.districts.puzzles.basilicaDrain)
  this.enemies=[]
  if(!this.p.districts.cleared[roomIndex]){
   for(const spec of def.enemies){
    this.enemies.push(this.makeEnemy(spec.type,spec.x,ROOM_GROUND_Y,false,spec.variant||null,spec))
   }
  }
  const h=this.h
  Object.assign(h,{
   x:bound(spawnX,ROOM_MIN_X,ROOM_MAX_X),y:ROOM_GROUND_Y,offset:0,vx:0,vy:0,
   crouch:false,dropThrough:0,d:spawnX>500?-1:1,ifr:max(h.ifr,24)
  })
  if(h.act!=='idle')this.act(h,'idle',0)
  this.motion.update(h,this.time,false)
  this.dialogue=null
  this.save()
  this.banner(def.name,def.subtitle,105)
  this.emit('travel')
  return true
 }
 exitRoom(){
  if(this.room<0)return false
  const def=DISTRICTS[this.room]
  const gateBoss=exitGateBoss(this.p,this.room)
  if(gateBoss){
   this.banner('Passage Sealed','Defeat '+bossDisplayName(gateBoss)+' first',115)
   this.emit('resist',this.h.x,this.h.y-28)
   return false
  }
  if(this._campaign){
   Object.assign(this,this._campaign)
   this._campaign=null
  }
  this.room=-1;this.roomPlatforms=[];this.roomObjects=[];this.waterDepth=0
  this.roomTime=0;this.roomWaterCd=0;this._roomEntry=null;this._roomHintShown=false
  this.darts=[];this.fires=[];this.waves=[];this.pillars=[]
  const h=this.h
  Object.assign(h,{x:def.enter.x,y:def.enter.y,offset:0,vx:0,vy:0,crouch:false,dropThrough:0,ifr:max(h.ifr,24)})
  if(h.act!=='idle')this.act(h,'idle',0)
  this.motion.update(h,this.time,false)
  this.zone=zoneAt(h.x,h.y)
  this.dialogue=null
  this.save()
  this.banner(zones[this.zone],'',90)
  this.emit('travel')
  return true
 }
 buyMerchantItem(index=this.p.districts.merchantIdx){
  if(!Number.isInteger(index)||index<0||index>=MERCHANT_STOCK.length)return false
  const item=MERCHANT_STOCK[index],p=this.p,d=p.districts,h=this.h
  if(item.unique&&d.tonic){
   this.banner('Already Owned',item.name,90);this.emit('resist');return false
  }
  if(p.echoes<item.cost){
   this.banner('Not Enough Echoes','Need '+(item.cost-p.echoes)+' more echoes',95);this.emit('resist');return false
  }
  if(item.id==='tonic'){
   d.tonic=true
   const maxHp=stats(p).health
   h.hp=min(maxHp,h.hp+12)
  }else if(item.id==='paper'){
   this.papers+=2
  }else if(item.id==='bombs'){
   this.bombs+=2
  }else if(item.id==='vials'){
   this.vials=min(this.maxVials+2,this.vials+2)
  }else if(item.id==='bullets'){
   this.bullets=min(20,this.bullets+6)
  }
  p.echoes-=item.cost
  if(this.room>=0)syncRoomObjects(this.room,this.roomObjects,p,this.roomTime)
  this.banner(item.name,item.desc,115)
  this.emit('level');this.save()
  return true
 }
 damageRoomWall(wall,dmg,dir=1){
  if(!wall||wall.broken||wall.hp<=0)return false
  wall.hp=max(0,wall.hp-dmg)
  const broken=wall.hp<=0
  const wy=wall.y-wall.offset-wall.h*.5
  this.emit('rubble',wall.x,wy,broken?18:6,dir)
  if(broken){
   wall.broken=true
   if(!this.p.districts.walls.includes(wall.id))this.p.districts.walls.push(wall.id)
   syncRoomObjects(this.room,this.roomObjects,this.p,this.roomTime)
   this.emit('break',wall.x,wy,0,dir)
   this.banner('Hidden Passage Revealed',wall.material==='vine'?'The Veiled Apothecary awaits':'Secret Ossuary Chamber opened',125)
   this.save()
  }
  return true
 }
 tickDistrict(){
  if(this.room<0)return
  this.roomTime++
  this.waterDepth=syncRoomObjects(this.room,this.roomObjects,this.p,this.roomTime)
  const h=this.h,p=this.p,d=p.districts
  if(h.act!=='dead'){
   // Room 0: Rising tide cold-surge hazard when standing submerged on low floor
   if(this.room===0){
    const w=this.roomObjects.find(o=>o.kind==='water')
    if(w&&w.depth>=30&&h.x>=w.x0&&h.x<=w.x1&&h.offset<w.depth-14){
     if(this.roomWaterCd<=0){
      this.hurt(8,h.d,true,30)
      this.roomWaterCd=45
     }else this.roomWaterCd--
    }else this.roomWaterCd=min(this.roomWaterCd,15)
   }
   // Room 2: Swinging pendulum blades hazard
   if(this.room===2){
    const hb=hunterBox(h)
    for(const obj of this.roomObjects){
     if(obj.kind!=='blade'||!obj.active)continue
     const cx=bound(obj.tipX,hb.x0,hb.x1),cy=bound(obj.tipY,hb.y0,hb.y1)
     const dx=obj.tipX-cx,dy=obj.tipY-cy
     if(dx*dx+dy*dy<=obj.radius*obj.radius){
      const dir=signTo(h.x-obj.tipX)
      if(this.hurt(obj.dmg,dir,false,34))this.emit('spark',obj.tipX,obj.tipY,5,dir)
     }
    }
   }
   // Room 3: Blooming martyr thorn flowers hazard
   if(this.room===3){
    for(const obj of this.roomObjects){
     if(obj.kind!=='flower'||!obj.hazard||obj.state!=='bloom')continue
     if(h.offset<16&&abs(h.x-obj.x)<obj.radius){
      const dir=signTo(h.x-obj.x)
      if(this.hurt(obj.dmg,dir,false,36))this.emit('blood',obj.x,obj.y-10,3,dir)
     }
    }
   }
  }
  // Room completion check -> permanently unlocks interconnected side door at x=938
  if(!d.cleared[this.room]){
   if(isRoomObjectiveMet(this.room,p,this.enemies)){
    d.cleared[this.room]=true
    this.waterDepth=syncRoomObjects(this.room,this.roomObjects,p,this.roomTime)
    const def=DISTRICTS[this.room],next=DISTRICTS[def.nextRoom]
    this.banner(def.name+' Cleared','Passage to '+next.name+' opened',140)
    this.emit('gate');this.emit('level');this.save()
   }else if(!this._roomHintShown&&this.enemies.length>0&&this.enemies.every(e=>e.hp<=0)){
    this._roomHintShown=true
    const hint=this.room===0?'Turn the Sluice Wheel to drain the basin':this.room===2?'Pull the Clockwork Brake above to open the door':'Align all three Star Dials to Zenith'
    this.banner('Guardians Felled',hint,120)
   }
  }
 }
 use(q){
  const p=this.p,h=this.h
  if(q.id==='stain'){
   p.echoes+=p.stain.amount;this.banner('Blood Echoes Retrieved','+ '+p.stain.amount);p.stain=null;this.emit('level');this.save()
  }else if(q.id==='trial'){
   const a=q.shrine
   const foe=this.makeEnemy(a.guardian,a.x+(a.y===232?-82:82),a.y)
   foe.vow=a;foe.hp=foe.max=round(foe.max*2.5);foe.poiseMax+=30
   foe.awake=true;foe.delay=55;foe.drop*=3
   this.enemies.push(foe)
   this.dialogue=null;this.banner(a.title,'Defeat the keeper below',90)
   this.emit('thunder',foe.x,a.y-30)
  }else if(q.id==='shrine'){
   const {shrine,other,linked}=q
   if(linked){
    Object.assign(h,{x:other.x,y:other.y,offset:other.offset,vx:0,vy:0,ifr:30})
    this.dialogue=null;this.emit('travel');this.emit('votive',h.x,h.y-h.offset-20)
   }else{
    if(!p.loot.includes(shrine.id)){
     p.loot.push(shrine.id)
     if(!p.runes.includes(shrine.rune))p.runes.push(shrine.rune)
     this.banner(RUNES[shrine.rune].name,p.loot.includes(other.id)?'Bell passage opened':'Rune found · Equip at a lantern',120)
     this.save()
    }
    this.say(shrine.name,shrine.line,'voiceNpc',180)
    this.emit('votive',h.x,h.y-h.offset-20)
   }
  }else if(q.id==='loot'){
   const it=q.item;it.taken=true;p.loot.push(it.id)
   if(it.kind==='echoes'){p.echoes+=it.amount;this.banner(it.label,'',100)}
   else if(it.kind==='paper'){this.papers+=it.amount;this.banner(it.label,'T · Ignite blade',105)}
   else if(it.kind==='cache'){p.echoes+=it.echoes;this.papers+=it.paper;this.banner(it.label,'',110)}
   else if(it.kind==='rune'){
    if(!p.runes.includes(it.rune))p.runes.push(it.rune)
    if(p.equipped.length<2&&!p.equipped.includes(it.rune))p.equipped.push(it.rune)
    this.banner(it.label,RUNES[it.rune].desc,135)
   }else if(it.kind==='armor'){
    this.grantArmor(it.armor)
    this.banner(it.label,ARMORS[it.armor].desc,135)
   }
   this.emit('level');this.save()
  }else if(q.id==='shortcut'){
   const {shortcut:sc,end,open}=q
   if(open){
    const dst=end==='from'?sc.to:sc.from
    Object.assign(h,{x:dst.x,y:dst.y,offset:dst.offset,vx:0,vy:0,ifr:24})
    this.emit('travel');this.banner(sc.name,'Shortcut passage',80)
   }else if(end==='to'){
    this.banner('Locked from above','',85)
   }else{
    p.loot.push(sc.id);this.save();this.banner('Shortcut Opened',sc.name,110);this.emit('gate')
   }
  }else if(q.id==='npc'){
   h.vx=0
   const idx=min(NPC_LINES.length-1,p.npcStep||0)
   this.say('Window of Central Alley',NPC_LINES[idx],'voiceNpc',240)
   if(idx===1&&!p.musicBox){
    p.musicBox=true
    this.banner('Tiny Music Box','G · Play near Father Valen',135)
    this.emit('musicBox',h.x,h.y-30)
   }
   p.npcStep=(p.npcStep||0)+1;this.save()
  }else if(q.id==='ladder'){
   this.act(h,'climb',0);h.x=q.x;h.offset=0;h.vy=0;h.crouch=false;h.climbing=0;h.vx=0
   h.y=bound(h.y+(h.y===232?6:-6),232,384)
   this.pending=null
  }else if(q.id==='rest'){
   p.lamp=h.x>3400?2:h.x>2000?1:0;p.ext=h.ext
   this.start();this.h.x=p.lamp===2?3530:p.lamp===1?2688:94
   this.h.bloodSoak=0;this.message=null;this.save();this.emit('dream')
  }else if(q.id==='gate'){
   if(p.lever){h.x=h.x<300?1898:192;h.vx=0;this.emit('travel');this.banner(h.x<300?'Central Alley':'Aqueduct Gate','Crypt Passage',75)}
   else if(h.x<300)this.banner('Locked from the other side','',85)
   else{p.lever=true;this.save();this.banner('Shortcut Opened','Central Alley');this.emit('gate')}
  }else if(q.id==='districtEnter'){
   this.enterRoom(q.room,EXIT_X+16)
  }else if(q.id==='roomExit'){
   this.exitRoom()
  }else if(q.id==='roomBack'){
   if(q.obj.locked){this.banner('Passage Sealed','Open from '+q.obj.targetName,95);this.emit('resist')}
   else this.enterRoom(q.obj.targetRoom,SIDE_X-24)
  }else if(q.id==='roomSide'){
   if(q.obj.locked){
    const def=DISTRICTS[this.room]
    const sub=this.enemies.some(e=>e.hp>0)?'Defeat the room guardians':def.requiresSwitch?'Activate the chamber mechanism':'Complete the room'
    this.banner('Side Door Locked',sub,105);this.emit('resist')
   }else{
    p.districts.links[this.room]=true
    this.enterRoom(q.obj.targetRoom,EXIT_X+16)
   }
  }else if(q.id==='roomSwitch'){
   const pz=p.districts.puzzles
   if(q.obj.id==='basilica-sluice'){
    pz.basilicaDrain=true
    this.waterDepth=syncRoomObjects(this.room,this.roomObjects,p,this.roomTime)
    this.banner('Sluice Opened','The flooded nave drains',115)
    this.emit('gate');this.save()
   }else if(q.obj.id==='clockwork-brake'){
    pz.clockworkBrake=true
    syncRoomObjects(this.room,this.roomObjects,p,this.roomTime)
    this.banner('Clockwork Halted','Swinging blades arrested',115)
    this.emit('gate');this.emit('anvil');this.save()
   }
  }else if(q.id==='roomDial'){
   const pz=p.districts.puzzles,idx=q.obj.index
   pz.dials[idx]=(pz.dials[idx]+1)%4
   const aligned=pz.dials[idx]===STAR_TARGET
   const solved=pz.dials.every(v=>v===STAR_TARGET)
   if(solved)pz.observatoryAligned=true
   syncRoomObjects(this.room,this.roomObjects,p,this.roomTime)
   this.emit(aligned?'votive':'shing',q.obj.x,q.obj.y-q.obj.offset-18)
   if(solved){
    this.banner('Constellation Aligned','The Pale Astrolabe is unsealed',135)
    this.emit('level');this.emit('thunder',h.x,60)
   }
   this.save()
  }else if(q.id==='roomRelic'){
   if(q.obj.locked){this.banner('Relic Sealed','Align all three Star Dials first',105);this.emit('resist');return}
   if(!p.districts.relics.includes(q.obj.relicId))p.districts.relics.push(q.obj.relicId)
   q.obj.taken=true;p.echoes+=q.obj.echoes
   if(q.obj.relicId==='chalice')this.vials=min(this.maxVials,this.vials+1)
   syncRoomObjects(this.room,this.roomObjects,p,this.roomTime)
   this.banner(q.obj.name,q.obj.desc+' · +'+q.obj.echoes+' echoes',145)
   this.emit('level');this.save()
  }else if(q.id==='roomStash'){
   if(!p.districts.stashes.includes(q.obj.id))p.districts.stashes.push(q.obj.id)
   q.obj.taken=true;p.echoes+=q.obj.echoes;this.papers+=q.obj.paper
   this.banner('Hidden Ossuary Cache','+'+q.obj.echoes+' echoes · Fire Paper ×'+q.obj.paper,125)
   this.emit('level');this.save()
  }else if(q.id==='roomFlower'){
   q.obj.used=true
   const maxHp=stats(p).health
   h.hp=min(maxHp,h.hp+25);h.rally=min(h.rally,maxHp-h.hp)
   this.banner('Pale Martyr Lily','+25 Health restored',95)
   this.emit('heal',h.x,h.y-h.offset-24)
  }else if(q.id==='merchantCycle'){
   p.districts.merchantIdx=(p.districts.merchantIdx+1)%MERCHANT_STOCK.length
   syncRoomObjects(this.room,this.roomObjects,p,this.roomTime)
   const it=MERCHANT_STOCK[p.districts.merchantIdx]
   this.say('Veiled Apothecary','“'+it.name+' — '+it.cost+' echoes. '+it.desc+'.”','voiceNpc',170)
   this.emit('tick');this.save()
  }else if(q.id==='merchantBuy'){
   this.buyMerchantItem(p.districts.merchantIdx)
  }
 }
 detonateUrn(u){
  if(u.hp<=0)return
  u.hp=0
  this.emit('ignite',u.x,u.y,8)
  this.emit('slam',u.x,u.y,6,1)
  this.fires.push({x:u.x,y:u.y,life:180})
  for(const e of this.enemies){
   if(e.hp<=0||(e.boss&&!e.awake)||abs(e.y-u.y)>34)continue
   if(abs(e.x-u.x)<76)this.hit(e,round(48*(isBeastType(e)?1.6:1)),6,42,'fire')
  }
  for(const pr of this.props){
   if(pr.hp>0&&abs(pr.y-u.y)<30&&abs(pr.x-u.x)<72)this.damageProp(pr,2,signTo(pr.x-u.x))
  }
 }
 damageProp(pr,dmg,dir=1){
  if(pr.hp<=0)return false
  pr.hp=max(0,pr.hp-dmg)
  const py=pr.y-pr.offset-pr.h*.5
  const broken=pr.hp<=0
  this.emit('scenery',pr.x,py,broken?12:4,dir,{id:pr.id,kind:pr.kind,broken})
  this.emit('rubble',pr.x,py,broken?12:4,dir)
  if(broken){
   if(pr.drop==='echoes'){this.p.echoes+=30;this.emit('level',pr.x,py)}
   else if(pr.drop==='vial'){if(this.vials<this.maxVials)this.vials++}
   else if(pr.drop==='bullet'){if(this.bullets<20)this.bullets=min(20,this.bullets+2)}
   else if(pr.drop==='fire'){this.fires.push({x:pr.x,y:pr.y,life:95});this.emit('ignite',pr.x,pr.y-pr.offset,4,dir)}
  }
  return true
 }
 impact(n,x,y,d,blood=true){
  this.freeze=max(this.freeze,n);this.emit(blood?'blood':'spark',x,y,n,d)
 }
 act(e,name,span,attack=null){e.act=name;e.age=0;e.span=span;e.attack=attack}
 clampPlayerX(x){
  const h=this.h
  if(this.room>=0){
   let cx=bound(x,ROOM_MIN_X,ROOM_MAX_X)
   const bh=h.crouch?22:46
   for(const obj of this.roomObjects){
    if(obj.kind!=='breakableWall'||obj.broken)continue
    if(h.offset<obj.offset+obj.h&&h.offset+bh>obj.offset){
     const pad=obj.w*.5+9
     if(h.x<=obj.x&&cx>obj.x-pad)cx=obj.x-pad
     else if(h.x>=obj.x&&cx<obj.x+pad)cx=obj.x+pad
    }
   }
   return cx
  }
  let lower=h.y>300
  let cx=lower?bound(x,1082,1836):x<1480?bound(x,27,1085):bound(x,1833,4455)
  if(this.boss){
   const [lo,hi]=this.boss.type==='cleric'?[2036,2611]:this.boss.type==='valen'?[2840,3415]:[3705,4420]
   cx=bound(cx,lo,hi)
  }
  return cx
 }
 executionReady(){
  const h=this.h
  return this.isGrounded()&&(h.act==='idle'||(h.act==='guard'&&h.counterTime>0))?this.visceralTarget():null
 }
 visceralTarget(){
  let t,dist=1e9,h=this.h
  for(let e of this.enemies){
   if(e.hp<=0||e.act!=='kneel'||abs((e.y-e.offset)-(h.y-h.offset))>=24||e.boss&&!e.awake)continue
   let dx=e.x-h.x,lim=e.type==='cleric'?58:e.type==='malakor'?54:e.type==='valen'&&e.phase===2?52:e.type==='troll'?50:44
   if(dx*h.d<-4||abs(dx)>lim)continue
   if(abs(dx)<dist){t=e;dist=abs(dx)}
  }return t
 }
 parry(e,grace=0){
  return e.act==='swing'&&(!e.attack.hit||grace>0)&&!!e.attack.parryable&&e.age>=e.attack.wind-(e.boss&&e.phase===2?13:16)&&e.age<=e.attack.wind+grace
 }
 unparryableWarn(e){
  return e.act==='swing'&&!e.attack.hit&&!e.attack.parryable&&e.attack.kind!=='shot'&&e.attack.kind!=='volley'&&e.attack.kind!=='pillars'&&e.age>=e.attack.wind-16&&e.age<=e.attack.wind
 }
 alertPack(src){
  if(src.boss||src.miniboss)return
  for(const o of this.enemies){
   if(o===src||o.boss||o.miniboss||o.lurking||o.hp<=0||o.awake)continue
   if(abs(o.y-src.y)<26&&abs(o.x-src.x)<145)o.awake=true
  }
 }
 bulletLineBlocked(sx,sy,ex,ey,floorY,target){
  for(const u of this.urns){
   if(u.hp<=0||abs(u.y-floorY)>=30)continue
   if(segHitT(sx,sy,ex,ey,u.x-10,u.y-20,u.x+10,u.y)!==null)return true
  }
  if(abs(floorY-232)<30){
   for(const g of this.graves){
    if(g.hp<=0)continue
    if(segHitT(sx,sy,ex,ey,g.x-8,232-g.h,g.x+8,232)!==null)return true
   }
  }
  if(this.room>=0){
   for(const obj of this.roomObjects){
    if(obj.kind!=='breakableWall'||obj.broken)continue
    const fy=obj.y-obj.offset
    if(segHitT(sx,sy,ex,ey,obj.x-obj.w*.5,fy-obj.h,obj.x+obj.w*.5,fy)!==null)return true
   }
  }
  for(const o of this.enemies){
   if(o===target||o.hp<=0||(o.boss&&!o.awake)||abs(o.y-floorY)>40)continue
   const b=enemyBox(o)
   const t=segHitT(sx,sy,ex,ey,b.x0,b.y0,b.x1,b.y1)
   if(t!==null&&t<1)return true
  }
  return false
 }
 gun(){
  let h=this.h
  if(this.bloodBullets>0)this.bloodBullets--
  else this.bullets--
  // Start collision origin at Hunter's center so close-range & lunging enemies never slip behind the barrel.
  const sx=h.x,fx=h.x+19*h.d,sy=h.y-h.offset-(h.crouch?17:31)
  const spd=18,maxRange=235,maxSlope=10.5
  let vy=0,bestDist=maxRange,bestParry=false
  const parryAttacks=new Map()
  for(const e of this.enemies){
   if(e.hp<=0||(e.boss&&!e.awake)||abs(e.y-h.y)>40)continue
   const box=enemyBox(e)
   const ahead=h.d>0?box.x1>=sx:box.x0<=sx
   if(!ahead)continue
   const rawDx=(e.x-sx)*h.d
   if(rawDx>maxRange)continue
   const isParry=this.parry(e)
   if(isParry)parryAttacks.set(e,e.attack)
   const evx=(e.act==='swing'&&(e.attack?.kind==='leap'||e.attack?.kind==='dive')&&e.age>=e.attack.wind-12&&e.age<=e.attack.wind)?e.attack.leap/13:e.vx
   const closing=max(6,spd-evx*h.d)
   const travel=max(1,max(0,rawDx)/closing)
   let predOff=e.offset
   if(e.act==='swing'&&(e.attack?.kind==='leap'||e.attack?.kind==='dive')){
    const pf=e.age+round(travel),w=e.attack.wind
    predOff=(pf>=w-12&&pf<=w)?round(sin(PI*(w-pf)/12)*(e.boss?54:18)):0
   }
   const bh=box.y1-box.y0,predFeet=e.y-predOff
   const py0=predFeet-bh,py1=predFeet,cy=(py0+py1)*.5
   const effDx=max(14,rawDx+evx*h.d*min(travel,5))
   const tTicks=effDx/spd
   const lowSamePlane=abs(e.offset-h.offset)<16&&py0>sy
   const slopeCap=lowSamePlane?14.5:maxSlope
   let aimVy=(cy-sy)/tTicks
   if(abs(aimVy)>slopeCap){
    const pad=min(5,max(2,(py1-py0)*.18))
    const clampedY=bound(sy,py0+pad,py1-pad)
    aimVy=(clampedY-sy)/tTicks
   }
   if(abs(aimVy)>slopeCap){
    if(lowSamePlane){
     const capVy=bound(aimVy,-slopeCap,slopeCap)
     const farX=h.d>0?max(box.x1,sx+spd*2):min(box.x0,sx-spd*2)
     const tFar=max(1,abs(farX-sx)/spd)
     if(segHitsBox(sx,sy,sx+h.d*spd*tFar,sy+capVy*tFar,box.x0,py0,box.x1,py1))aimVy=capVy
     else continue
    }else continue
   }
   const scoreDist=max(0,rawDx)
   const preferParry=isParry&&!this.bulletLineBlocked(sx,sy,sx+h.d*scoreDist,sy+aimVy*(scoreDist/spd),h.y,e)
   if((preferParry&&!bestParry)||(preferParry===bestParry&&scoreDist<bestDist)){
    vy=aimVy;bestDist=scoreDist;bestParry=preferParry
   }
  }
  this.darts.push({
   x:sx,y:sy,vx:h.d*spd,vy,life:15,playerBullet:true,
   dmg:stats(this.p).gun,floorY:h.y,parryAttacks
  })
  this.emit('shot',fx,sy,42,h.d)
  h.vx=-h.d*1.65
 }
 hasPlayerArmor(){
  const h=this.h
  return h.act==='swing'&&!!h.attack?.playerArmor&&h.age>=7&&h.age<=h.attack.wind+6
 }
 isShielded(e){
  return e.variant==='knight'&&e.hp>0&&(e.shieldBreak||0)<=0&&e.act!=='kneel'&&e.act!=='hurt'&&e.act!=='dead'&&!(e.act==='swing'&&e.age>=e.attack.wind-12)
 }
 hit(e,dmg,weight,poise,kind,rallyMult=.38,bleedAmt=0,pierce=false,charged=false){
  if(e.hp<=0||e.act==='change')return 0
  let h=this.h
  const melee=kind==='melee'||kind==='execute'
  const dir=signTo(e.x-h.x)
  const hitY=e.y-(e.type==='dog'?13:e.boss?36:25)-e.offset
  const fromFront=dir*e.d<0
  // Knight frontal shield block; counter via heavy/shield-break or attacking from behind!
  if(this.isShielded(e)&&fromFront&&kind!=='execute'&&kind!=='fire'){
   const guardBreak=kind==='melee'&&(!!h.attack?.heavy||charged||!!h.attack?.shieldBreak)
   if(guardBreak){
    e.shieldBreak=150
    poise+=32
    this.emit('break',e.x+e.d*10,hitY,0,dir)
   }else{
    e.awake=true;e.flash=2;e.vx=dir*1.1;this.alertPack(e)
    this.impact(3,e.x+e.d*10,hitY,dir,false)
    this.emit('shield',e.x+e.d*10,hitY,0,e.d,{blocked:true})
    return 0
   }
  }
  const arm=this.armor
  const forgeRank=this.p.forge?.[h.wpn||0]||0
  let mult=1
  if(kind==='melee'&&h.wpn===0&&isBeastType(e))mult=h.ext?1.10:1.25
  if(kind==='melee'){
   if(forgeRank>0){
    mult*=1+forgeRank*.12
    poise*=1+forgeRank*.06
    if(forgeRank>=3&&bleedAmt>0)bleedAmt*=1.10
   }
   if(this.p.loot.includes('trial-vestry')&&(h.wpn===0||bleedAmt>0))bleedAmt*=1.25
   if(this.p.loot.includes('trial-ossuary')&&(h.wpn===1||h.wpn===2||h.wpn===3))poise*=1.2
   if(h.attack?.morph&&this.hasRune('ash'))mult*=1.35
   if(h.attack?.heavy&&this.hasRune('antler'))poise*=1.3
   if(this.hasRune('choir')&&h.hp*2<stats(this.p).health)mult*=1.25
   if(this.hasRune('salt'))rallyMult*=1.5
   if(hasRelic(this.p,'marrow'))poise*=1.15
   if(hasRelic(this.p,'thornCrown')){rallyMult*=1.2;if(bleedAmt>0)bleedAmt*=1.2}
   if(arm.rallyBonus)rallyMult*=1+arm.rallyBonus
   if(arm.bleedBonus&&bleedAmt>0)bleedAmt*=1+arm.bleedBonus
   if(e.variant==='knight'&&!fromFront)mult*=1.25
  }
  if(kind==='melee'&&(pierce||h.attack?.crush)&&isArmoredType(e))mult*=1.20
  // Fire Paper active bonus (+25% normal, +50% vs Beasts!)
  const fireActive=kind==='melee'&&h.fireBuff>0
  if(fireActive)mult*=(isBeastType(e)?1.5:1.25)*(1+(arm.fireBonus||0))
  // Clawmark Rune boosts Visceral Execution damage by +35%
  if(kind==='execute'&&this.hasRune('clawmark'))mult*=1.35
  let counterBonus=false
  if(kind==='melee'&&h.counterTime>0){mult*=1.35;h.counterTime=0;counterBonus=true}
  if(e.buffTimer>0)poise*=.85
  const actual=max(1,round(dmg*mult))
  e.hp=max(0,e.hp-actual);e.flash=3
  if(e.lurking){e.lurking=false;this.emit('ambush',e.x,e.y-30,0,e.d)}
  e.awake=true;e.hitsTaken=(e.hitsTaken||0)+1
  this.alertPack(e)
  const armored=e.act==='swing'&&!!e.attack?.armor&&e.age>=6&&e.age<=e.attack.wind+8
  const prevPoise=e.poise
  if(poise>0){
   e.poiseTimer=150
   e.poise+=armored?poise*.65:poise
   if(e.type==='cleric'&&kind!=='execute')e.limb+=poise
  }
  if(melee){
   const cap=max(0,stats(this.p).health-h.hp)
   const healAmt=kind==='execute'?max(55,round(h.rally*.85)):max(6,round(actual*rallyMult))
   let gain=min(h.rally,cap,healAmt)
   if(gain){h.hp+=gain;h.rally-=gain;this.emit('rally',h.x,h.y-h.offset-23,gain)}
   if(kind==='melee')h.hitCombo=22
   if(kind==='execute'){
    h.bloodSoak=min(1,h.bloodSoak+.28)
    // Blood Rapture & Oedon Writhe Caryll Runes!
    if(this.hasRune('rapture')){
     const bonus=min(30,max(0,stats(this.p).health-h.hp))
     if(bonus){h.hp+=bonus;this.emit('heal',h.x,h.y-h.offset-26,bonus)}
    }
    if(this.hasRune('writhe')){
     this.bullets=min(20,this.bullets+3)
     this.emit('level',h.x,h.y-h.offset-30)
    }
   }
  }
  if(kind!=='fire')this.impact(weight,e.x,hitY,dir,!armored||kind==='execute')
  if(fireActive)this.emit('spark',e.x,hitY,4,dir)
  this.emit('dmg',e.x,hitY-10,actual,dir,{crit:kind==='execute'||mult>1||counterBonus||charged,kind:fireActive?'fire':kind,armored})
  // Arterial Bleed buildup -> Hemorrhage burst!
  if(bleedAmt>0&&e.hp>0&&e.bleedMax){
   e.bleedTimer=210
   e.bleed+=round(bleedAmt*(isBeastType(e)?1.25:1))
   if(e.bleed>=e.bleedMax){
    const burstDmg=max(36,round(e.max*(e.boss?.14:.34)))
    e.hp=max(0,e.hp-burstDmg);e.bleed=0
    if(e.boss)e.bleedMax=round(e.bleedMax*1.25)
    h.bloodSoak=min(1,h.bloodSoak+.25)
    this.freeze=max(this.freeze,6)
    this.emit('hemorrhage',e.x,hitY,burstDmg,dir)
    this.emit('dmg',e.x,hitY-22,burstDmg,dir,{bleed:true,crit:true})
   }
  }
  // Malakor mid-fight banter at ~75% HP
  if(e.type==='malakor'&&!e.midLine&&e.hp>0&&e.hp<e.max*.76&&e.hp>=e.max*.5){
   e.midLine=true;this.say(...BOSS_LINES.malakor.mid,'voiceBoss',180)
  }
  // Arm unique Boss Desperation move when Phase 2 HP falls to <=25%
  if(e.boss&&e.phase===2&&!e.desperationUsed&&!e.desperationReady&&e.hp>0&&e.hp<=e.max*.25){
   e.desperationReady=true;e.delay=min(e.delay,8)
  }
  if(e.hp===0){
   const reward=round(e.drop*(1+this.p.cycle*.4)*(1+(arm.echoBonus||0)))
   const killKey=e.variant||e.type
   this.p.kills[killKey]=(this.p.kills[killKey]||0)+1
   h.bloodSoak=min(1,h.bloodSoak+(e.boss?.35:.15))
   e.vx=dir*(e.boss?1.1:2.6);this.act(e,'dead',e.boss?68:44);this.p.echoes+=reward;this.emit('kill',e.x,e.y-20-e.offset,reward,dir,{key:killKey})
   if(e.vow){
    this.p.loot.push('trial-'+e.vow.id)
    this.banner('Oath fulfilled',e.vow.reward,160);this.emit('level');this.save()
   }
   if(e.miniboss){
    if(e.minibossId&&!this.p.loot.includes(e.minibossId))this.p.loot.push(e.minibossId)
    let sub='+ '+reward+' echoes'
    if(e.rewardArmor&&this.grantArmor(e.rewardArmor))sub='Attire earned: '+ARMORS[e.rewardArmor].name
    this.banner((e.name||'Miniboss')+' Felled',sub,165);this.emit('level');this.save()
   }
   if(e.boss){
    this.darts=[];this.waves=[];this.pillars=[];this.p[e.type]=true
    if(!this.p.clearedAt)this.p.clearedAt={cleric:null,valen:null,malakor:null}
    if(!this.p.clearedAt[e.type])this.p.clearedAt[e.type]=Date.now()
    if(BOSS_LINES[e.type]?.die)this.say(...BOSS_LINES[e.type].die,'voiceBoss',200)
    if(e.type==='cleric'){
     this.p.lamp=1;this.banner('Lantern Lit','Great Iron Bridge   ·   + '+reward,180)
     if(this.p.rush){this.vials=6;this.h.hp=stats(this.p).health;this.bullets=14;this.bloodBullets=0;this.bombs=4;this.papers=2}
    }else if(e.type==='valen'){
     this.p.lamp=2;this.banner('Lantern Lit','The Sanguine Nave Awaits   ·   + '+reward,195)
     if(!this.p.rush&&this.grantArmor('seraph'))this.message.small+=' · Attire: '+ARMORS.seraph.name
     if(this.p.rush){this.vials=6;this.h.hp=stats(this.p).health;this.bullets=14;this.bloodBullets=0;this.bombs=4;this.papers=2}
    }else{
     this.banner('Nightmare Slain','Archbishop Malakor   ·   + '+reward,224);this.victory=225
     if(this.p.rush&&this.rushStats){
      const rank=bossRank(this.rushStats),order={B:0,A:1,S:2,'S+':3}
      const prev=this.p.bestRush
      if(!prev||order[rank]>order[prev.rank]||(order[rank]===order[prev.rank]&&this.rushStats.ticks<prev.ticks)){
       this.p.bestRush={rank,ticks:this.rushStats.ticks,hits:this.rushStats.hits,parries:this.rushStats.parries,at:Date.now()}
      }
     }
    }
    const gift=gifts[e.type]
    if(!this.p.rush&&!this.p.runes.includes(gift)){
     this.p.runes.push(gift)
     this.message.small+=' · Rune of '+RUNES[gift].name
    }
    this.emit('level');this.save()
   }else if(!e.vow&&!e.miniboss){
    this.save()
   }
  }else if(e.boss&&e.phase===1&&e.hp*2<e.max){
   e.phase=2;this.act(e,'change',78);e.vx=0;e.limb=0;e.poise=0
   if(e.type==='valen')e.poiseMax=200
   this.lightning=24
   this.emit('roar',e.x,e.y-39,2);this.emit('thunder',e.x,e.y-100)
   if(BOSS_LINES[e.type]?.p2)this.say(...BOSS_LINES[e.type].p2,'voiceBoss',220)
  }else if(e.type==='cleric'&&e.limbsBroken<2&&e.limb>=(e.limbsBroken===0?195:240)){
   e.broken=true;e.limbsBroken++;e.limb=0;e.poise=0;this.act(e,'kneel',94);this.emit('break',e.x,e.y-31)
  }else if(charged&&(!e.boss||e.poise>=e.poiseMax)&&e.act!=='kneel'){
   // Charged Heavy (Hold R2) breaks posture straight into a Visceral kneel!
   if(e.type!=='rifle'&&!e.miniboss&&!e.onPlatform)e.offset=0
   this.act(e,'kneel',e.boss?88:112);e.vx=0;e.poise=0;this.emit('break',e.x,hitY)
  }else if(kind==='execute'){
   this.act(e,'hurt',36);e.poise=0;e.vx=dir*(e.boss?.65:2.1)
  }else if(e.act!=='kneel'&&(e.poise>=e.poiseMax||(armored&&poise>0&&prevPoise+poise>=e.poiseMax))){
   if(armored){
    if(e.poise>=e.poiseMax)e.poise=e.poiseMax-1
    if(this.time-(e.lastResist??-999)>=12){
     e.lastResist=this.time
     this.emit('resist',e.x,hitY,0,dir)
    }
   }else{
    this.act(e,'hurt',e.boss?16:15);e.poise=0;e.vx=dir*(e.boss?.52:1.75)
    if(this.time!==e.lastStagger){
     e.lastStagger=this.time
     this.emit('stagger',e.x,hitY,0,dir)
    }
   }
  }
  return actual
 }
 hurt(damage,dir,bypassStep=false,customIfr=32,attacker=null){
  const h=this.h
  if(h.ifr>0||(!bypassStep&&h.stepIfr>0)||h.act==='dead'||this.victory)return false
  const effDmg=max(1,round(damage*(this.armor.def??1)))
  // 2H Guard / Perfect Deflect (Reliquary Greatblade, Kirkhammer, Split Twin Blades)
  if(h.act==='guard'&&h.age<=24&&dir*h.d<=0){
   const gx=h.x+h.d*14,gy=h.y-h.offset-28
   if(h.age<=9){
    h.ifr=max(h.ifr,12);h.counterTime=28;h.vx=dir*.9
    if(this.hasRune('lullaby'))h.sp=min(stats(this.p).stamina,h.sp+30)
    if(this.rushStats)this.rushStats.parries++
    this.freeze=max(this.freeze,7);this.emit('deflect',gx,gy,0,h.d)
    if(attacker&&attacker.hp>0){
     if(attacker.attack?.parryable){
      if(attacker.type!=='rifle'&&!attacker.miniboss&&!attacker.onPlatform)attacker.offset=0
      this.act(attacker,'kneel',attacker.boss?90:112);attacker.vx=0;attacker.poise=0
     }else{
      attacker.poiseTimer=150;attacker.poise+=65
      if(attacker.type==='cleric')attacker.limb+=55
      attacker.vx=-dir*(attacker.boss?.5:2.2)
     }
    }
    return 'deflect'
   }
   const chip=max(1,round(effDmg*.3))
   if(this.rushStats)this.rushStats.hits++
   h.rally+=min(h.hp,chip);h.rallyTime=240;h.hp=max(0,h.hp-chip)
   const guardBroken=h.sp<14
   h.sp=max(0,h.sp-14);h.wait=guardBroken?48:38;h.ifr=max(h.ifr,14);h.vx=dir*1.1
   this.freeze=max(this.freeze,4);this.emit('block',gx,gy,chip,h.d)
   this.emit('dmg',h.x,h.y-h.offset-38,chip,dir,{player:true,blocked:true})
   if(h.hp<=0){this.onPlayerDeath(attacker)}
   else if(guardBroken){this.act(h,'hurt',18);this.pending=null}
   return 'block'
  }
  if(this.rushStats)this.rushStats.hits++
  // Player Hyper-Armor on 2H Reliquary & 2H Kirkhammer Heavy / Open-Morph
  if(this.hasPlayerArmor()){
   const reduced=max(1,round(effDmg*.7))
   h.rally+=min(h.hp,reduced);h.rallyTime=240;h.hp=max(0,h.hp-reduced)
   h.flash=3;h.ifr=customIfr;h.vx+=dir*.6
   this.impact(4,h.x,h.y-h.offset-24,dir,false);this.emit('armorTrade',h.x,h.y-h.offset-24,reduced,dir)
   this.emit('dmg',h.x,h.y-h.offset-38,reduced,dir,{player:true,armored:true})
   if(h.hp<=0)this.onPlayerDeath(attacker)
   return true
  }
  h.rally+=min(h.hp,effDmg);h.rallyTime=240;h.hp=max(0,h.hp-effDmg)
  h.flash=3;h.ifr=customIfr;h.stepIfr=0;h.vx=dir*2.45;h.comboTime=0;h.hitCombo=0;h.crouch=false
  // Armor and later hunt cycles shouldn't change the rhythm of a combo.
  const force=damage/(1+this.p.cycle*.21)
  const stop=customIfr<18?3:force>=30?8:force>=23?6:force>=16?5:3
  // Keep the death banner and quick-retry window on their original cadence.
  this.impact(h.hp<=0?5:stop,h.x,h.y-h.offset-24,dir)
  this.emit('wound',h.x,h.y-h.offset-24,stop,dir)
  this.emit('dmg',h.x,h.y-h.offset-38,effDmg,dir,{player:true})
  if(h.hp<=0)this.onPlayerDeath(attacker)
  else{this.act(h,'hurt',customIfr<18?11:17);this.pending=null}
  return true
 }
 onPlayerDeath(attacker){
  const h=this.h
  this.act(h,'dead',158);this.banner('You Died','',157);this.deaths++
  this.p.deaths=(this.p.deaths|0)+1
  const killer=attacker?.boss?attacker:this.boss
  if(killer&&BOSS_LINES[killer.type]?.kill)this.say(...BOSS_LINES[killer.type].kill,'voiceBoss',170)
  if(this.p.rush){
   this.p.cleric=false;this.p.valen=false;this.p.malakor=false;this.p.lamp=0
   this.rushStats={ticks:0,hits:0,parries:0}
  }else{
   if(this.p.echoes>0){
    let sx=round(h.x),sy=h.y
    if(this.room>=0){
     if(this._roomEntry&&canExitDistrict(this.p,this._roomEntry.room)){
      sx=this._roomEntry.x;sy=this._roomEntry.y
     }else if(canExitDistrict(this.p,this.room)){
      sx=DISTRICTS[this.room].enter.x;sy=DISTRICTS[this.room].enter.y
     }else{
      sx=DISTRICTS[0].enter.x;sy=DISTRICTS[0].enter.y
     }
    }
    this.p.stain={amount:this.p.echoes,x:sx,y:sy};this.p.echoes=0
   }
   this.save()
  }
  this.emit('death')
 }
 activePlatforms(){
  return this.room>=0?this.roomPlatforms:platforms
 }
 platformAt(x=this.h.x,y=this.h.y,off=this.h.offset){
  return this.activePlatforms().find(p=>p.y===y&&x>=p.x0&&x<=p.x1&&abs(off-p.offset)<1.5)||null
 }
 hasGroundFloor(x=this.h.x,y=this.h.y){
  if(this.room>=0)return y===ROOM_GROUND_Y
  return y===232||y===384
 }
 isGrounded(){
  const h=this.h
  if(h.act==='climb')return false
  if(h.offset<=0)return this.hasGroundFloor()
  return !!this.platformAt()&&h.vy<=0
 }
 crossedDashTarget(startX,dir){
  const h=this.h
  let crossed=false,ahead=false
  for(const e of this.enemies){
   if(e.hp<=0||(e.boss&&!e.awake)||abs((e.y-e.offset)-(h.y-h.offset))>=28)continue
   const relNow=(e.x-h.x)*dir
   if(relNow>0&&relNow<=72)ahead=true
   const relStart=(e.x-startX)*dir
   if(relStart>0&&relNow<0&&abs(e.x-h.x)<=84)crossed=true
  }
  return crossed&&!ahead
 }
 spendStamina(cost){
  const h=this.h
  if(cost<=0)return true
  if(h.sp<cost)return false
  h.sp=max(0,h.sp-cost)
  h.wait=h.sp<4?42:28
  return true
 }
 weaponProfile(wpn=this.h.wpn,ext=this.h.ext){
  if(wpn===1){
   return ext
    ?{lightCost:26,heavyCost:38,dashCost:20,plungeCost:24,lightWind:19,lastWind:19,lightPow:56,lastPow:56,lightPoise:62,heavyWind:30,chargeWind:16,heavyPow:94,heavyPoise:90,dashPow:62,dashPoise:56,plungePow:112,morphPow:64,morphPoise:62,rally:.62,heavyRally:.65,bleed:0,heavyBleed:0,chargeBleed:0,dashBleed:0,armor:true,shockwave:true,styleL:'greatSweep',styleLast:'greatSweep',styleH:'greatCleave',styleD:'greatSweep',weightL:6,weightH:8}
    :{lightCost:14,heavyCost:25,dashCost:13,plungeCost:18,lightWind:8,lastWind:11,lightPow:26,lastPow:36,lightPoise:24,heavyWind:19,chargeWind:12,heavyPow:60,heavyPoise:58,dashPow:34,dashPoise:28,plungePow:76,morphPow:42,morphPoise:26,rally:.34,heavyRally:.38,bleed:0,heavyBleed:0,chargeBleed:0,dashBleed:0,thrustLight:true,thrustHeavy:true,thrustDash:true,styleL:'slash',styleLast:'thrust',styleH:'thrust',styleD:'thrust',weightL:3,weightH:7}
  }
  if(wpn===2){
   return ext
    ?{lightCost:20,heavyCost:32,dashCost:17,plungeCost:21,lightWind:14,lastWind:16,lightPow:36,lastPow:42,lightPoise:38,heavyWind:24,chargeWind:14,heavyPow:66,heavyPoise:66,dashPow:44,dashPoise:40,plungePow:88,morphPow:54,morphPoise:46,rally:.38,heavyRally:.44,bleed:22,heavyBleed:28,chargeBleed:44,dashBleed:22,shieldBreakHeavy:true,styleL:'cleaverSweep',styleLast:'cleaverVert',styleH:'cleaverVert',styleD:'cleaverSweep',weightL:5,weightH:7}
    :{lightCost:13,heavyCost:24,dashCost:14,plungeCost:18,lightWind:8,lastWind:10,lightPow:24,lastPow:32,lightPoise:26,heavyWind:18,chargeWind:11,heavyPow:54,heavyPoise:56,dashPow:31,dashPoise:28,plungePow:74,morphPow:34,morphPoise:28,rally:.42,heavyRally:.48,bleed:14,heavyBleed:20,chargeBleed:32,dashBleed:16,shieldBreakHeavy:true,styleL:'slash',styleLast:'overhead',styleH:'overhead',styleD:'lunge',weightL:4,weightH:7}
  }
  if(wpn===3){
   return ext
    ?{lightCost:28,heavyCost:40,dashCost:22,plungeCost:26,lightWind:21,lastWind:21,lightPow:62,lastPow:62,lightPoise:74,heavyWind:32,chargeWind:18,heavyPow:104,heavyPoise:108,dashPow:68,dashPoise:66,plungePow:120,morphPow:70,morphPoise:74,rally:.65,heavyRally:.70,bleed:0,heavyBleed:0,chargeBleed:0,dashBleed:0,crush:true,shieldBreak:true,shieldBreakHeavy:true,armor:true,shockwave:true,styleL:'greatSweep',styleLast:'greatSweep',styleH:'greatCleave',styleD:'greatSweep',weightL:7,weightH:8}
    :{lightCost:14,heavyCost:25,dashCost:14,plungeCost:19,lightWind:9,lastWind:11,lightPow:28,lastPow:36,lightPoise:30,heavyWind:19,chargeWind:12,heavyPow:58,heavyPoise:64,dashPow:36,dashPoise:34,plungePow:80,morphPow:40,morphPoise:34,rally:.44,heavyRally:.50,bleed:0,heavyBleed:0,chargeBleed:0,dashBleed:0,crush:true,shieldBreakHeavy:true,styleL:'slash',styleLast:'overhead',styleH:'overhead',styleD:'lunge',weightL:4,weightH:7}
  }
  if(wpn===4){
   return ext
    ?{lightCost:12,heavyCost:22,dashCost:12,plungeCost:15,lightWind:5,lastWind:7,lightPow:14,lastPow:17,lightPoise:9,heavyWind:13,chargeWind:8,heavyPow:26,heavyPoise:24,dashPow:18,dashPoise:14,plungePow:70,morphPow:22,morphPoise:18,rally:.60,heavyRally:.62,bleed:26,heavyBleed:36,chargeBleed:52,dashBleed:28,multiHit:true,styleL:'slash',styleLast:'lunge',styleH:'lunge',styleD:'lunge',weightL:3,weightH:6}
    :{lightCost:9,heavyCost:18,dashCost:10,plungeCost:14,lightWind:5,lastWind:7,lightPow:18,lastPow:24,lightPoise:10,heavyWind:13,chargeWind:8,heavyPow:42,heavyPoise:30,dashPow:26,dashPoise:16,plungePow:58,morphPow:28,morphPoise:18,rally:.52,heavyRally:.54,bleed:26,heavyBleed:42,chargeBleed:62,dashBleed:30,thrustHeavy:true,thrustDash:true,pierceLast:true,styleL:'slash',styleLast:'thrust',styleH:'thrust',styleD:'thrust',weightL:3,weightH:6}
  }
  return ext
   ?{lightCost:19,heavyCost:30,dashCost:16,plungeCost:20,lightWind:13,lastWind:13,lightPow:38,lastPow:38,lightPoise:40,heavyWind:23,chargeWind:14,heavyPow:68,heavyPoise:60,dashPow:42,dashPoise:38,plungePow:82,morphPow:52,morphPoise:44,rally:.38,heavyRally:.42,bleed:0,heavyBleed:0,chargeBleed:0,dashBleed:0,styleL:'cleaverSweep',styleLast:'cleaverVert',styleH:'cleaverVert',styleD:'lunge',weightL:5,weightH:7}
   :{lightCost:11,heavyCost:22,dashCost:12,plungeCost:16,lightWind:6,lastWind:9,lightPow:22,lastPow:30,lightPoise:13,heavyWind:16,chargeWind:10,heavyPow:50,heavyPoise:38,dashPow:29,dashPoise:18,plungePow:66,morphPow:36,morphPoise:26,rally:.48,heavyRally:.54,bleed:32,heavyBleed:48,chargeBleed:70,dashBleed:36,styleL:'slash',styleLast:'overhead',styleH:'overhead',styleD:'lunge',weightL:3,weightH:7}
 }
 heavyCost(){
  return this.weaponProfile().heavyCost
 }
 releaseHeavy(charged){
  const h=this.h,wp=this.weaponProfile(),blade=h.wpn===1
  const cost=wp.heavyCost
  if(!this.spendStamina(cost))return false
  const thrust=!!wp.thrustHeavy
  const wind=charged?wp.chargeWind:wp.heavyWind
  const cMult=charged?1.45:1,pMult=charged?1.85:1
  const power=round(wp.heavyPow*cMult)
  const poise=round(wp.heavyPoise*pMult)
  const bleed=charged?wp.chargeBleed:wp.heavyBleed
  this.act(h,'swing',wind+26,{
   heavy:true,charged,morph:false,morphDir:null,blade,wpn:h.wpn,style:wp.styleH,thrust,
   pierce:thrust,crush:!!wp.crush,shieldBreak:!!wp.shieldBreakHeavy||!!wp.shieldBreak,
   multiHit:!!wp.multiHit,bleed,playerArmor:!!wp.armor,shockwave:!!wp.shockwave,
   air:false,reverse:false,wind,power,poise,
   rallyMult:wp.heavyRally,
   weight:charged?8:wp.weightH,hit:new Set(),smashed:new Set(),prevBlade:null
  })
  return true
 }
 startAction(name,axis,yAxis=0,holdHeavy=false){
  let h=this.h,m=h.act
  const mid=m==='swing'&&h.age>=h.attack.wind-4&&h.age<=h.attack.wind+12
  const lateCancel=m==='swing'&&h.age>=h.span-6
  const airborne=!this.isGrounded()
  if(name==='use'){
   if(m!=='idle'&&m!=='climb')return false
   const q=this.interactable(yAxis>0);if(q)this.use(q);return true
  }
  if(name==='jump'){
   if(m==='climb'){
    const off=max(1,384-h.y)
    h.y=384;h.offset=off
    this.act(h,'idle',0);h.vy=5.2;h.vx=axis*2.4;h.ifr=max(h.ifr,6);this.emit('jump');return true
   }
   if(m!=='idle'&&!(lateCancel&&!airborne))return false
   const plat=this.platformAt()
   if(plat&&yAxis>0){
    h.dropThrough=12;h.offset=plat.offset-2;h.vy=-1.2;h.crouch=false;return true
   }
   if(airborne)return false
   this.act(h,'idle',0);h.vy=6.35;h.offset=max(h.offset,1);h.crouch=false;h.comboTime=0;this.emit('jump');return true
  }
  const st=weaponStance(h.wpn,h.ext),arm=this.armor
  if(name==='step'){
   if(m!=='idle'&&!lateCancel)return false
   if(airborne)return false
   const back=axis===0
   const cost=max(4,(back?st.backCost:st.stepCost)+(arm.stepCostDelta||0))
   if(!this.spendStamina(cost))return false
   h.crouch=false;h.backstep=back
   if(!back){h.d=axis;h.stepStartX=h.x}
   const ifrBase=st.stepIfr+(arm.stepIfrDelta||0)
   h.stepIfr=back?max(7,ifrBase-3):ifrBase
   this.act(h,'step',back?16:st.stepSpan);this.emit('dodge')
   return true
  }
  const wp=this.weaponProfile()
  // Bloodborne Quickstep Dash-Attack! (Light pressed during frames 8..21 of a forward quickstep)
  if(name==='light'&&m==='step'&&!h.backstep&&h.age>=8){
   if(!this.spendStamina(wp.dashCost))return false
   const thrust=!!wp.thrustDash
   const dashStartX=h.stepStartX??h.x,dashDir=h.d
   const explicitReverse=axis!==0&&axis===-dashDir
   let dashTurned=false
   if(explicitReverse){
    h.d=axis;h.vx=0;dashTurned=true
   }else if(this.crossedDashTarget(dashStartX,dashDir)){
    h.d=-dashDir;h.vx=0;dashTurned=true
   }
   h.crouch=false;h.combo=1;h.comboTime=44;h.hitCombo=0
   this.act(h,'swing',22,{
    heavy:false,dashAttack:true,dashStartX,dashDir,explicitReverse,dashTurned,
    morph:false,morphDir:null,blade:h.wpn===1,wpn:h.wpn,style:wp.styleD,
    thrust,pierce:thrust,crush:!!wp.crush,shieldBreak:!!wp.shieldBreak,multiHit:!!wp.multiHit,
    bleed:wp.dashBleed||0,playerArmor:false,air:false,reverse:false,wind:6,
    power:wp.dashPow,poise:wp.dashPoise,
    rallyMult:.48,weight:5,hit:new Set(),smashed:new Set(),prevBlade:null
   })
   return true
  }
  // Crushing Plunging Attack when falling from high ledge/perch!
  if((name==='light'||name==='heavy')&&airborne&&m==='idle'&&h.offset>22&&h.vy<1.8){
   if(!this.spendStamina(wp.plungeCost))return false
   h.crouch=false;h.vy=-7.8;h.vx=h.d*1.6
   this.act(h,'plunge',60,{
    blade:h.wpn===1,wpn:h.wpn,power:wp.plungePow,poise:75,
    hit:new Set(),landed:false
   })
   this.emit('swoosh',h.x,h.y-h.offset,6);return true
  }
  const guardCancel=m==='guard'&&h.counterTime>0
  if(m!=='idle'&&!guardCancel&&!(mid&&name==='morph'&&!h.attack.morph))return false
  if(name==='light'&&!airborne){
   const target=this.visceralTarget()
   if(target){
    this.act(h,'execute',54);h.target=target;h.ifr=max(h.ifr,56);h.vx=0;h.crouch=false
    target.span=target.age+60
    h.x=this.clampPlayerX(target.x-h.d*17)
    this.emit('visceral',target.x,target.y-25-target.offset);return true
   }
  }
  if(name==='light'&&yAxis>0&&!airborne){
   const art=ARTS[st.id]
   if(!this.spendStamina(art.cost))return false
   h.crouch=false;h.combo=0;h.comboTime=0;h.hitCombo=0;h.vx=0
   this.act(h,'swing',art.wind+art.recovery,{...art,technique:st.id,blade:!!h.wpn,wpn:h.wpn,
    air:false,hit:new Set(),smashed:new Set(),prevBlade:null})
   return true
  }
  if(name==='swap'||name==='wpn0'||name==='wpn1'||name==='wpn2'||name==='wpn3'||name==='wpn4'){
   const next=name==='swap'?((h.wpn+1)%5):Number(name[3])
   if(next===h.wpn)return true
   h.wpn=next;h.ext=false;h.comboTime=0;h.hitCombo=0;this.p.wpn=h.wpn;this.p.ext=false;this.emit('shing',h.x+10*h.d,h.y-h.offset-24)
   this.act(h,'shift',10);return true
  }
  // Charged Heavy entry when player holds Heavy key/button
  if(name==='heavy'&&!airborne&&holdHeavy){
   if(h.sp<this.heavyCost())return false
   h.crouch=false;h.chargeTicks=0;h.chargeChimed=false
   this.act(h,'heavyCharge',38);return true
  }
  const morphStrike=name==='morph'&&(mid||h.hitCombo>0)&&!airborne
  let cost={
   light:wp.lightCost,
   heavy:wp.heavyCost,
   morph:morphStrike?(h.ext?13:18):0,
   gun:st.twoHand?10:0
  }[name]||0
  if(cost>0&&h.sp<cost)return false
  if(name==='heavy'&&!airborne){
   h.crouch=false;return this.releaseHeavy(false)
  }
  if(['light','heavy','morph'].includes(name)){
   let morph=name==='morph',heavy=name==='heavy'
   let morphDir=null
   if(morph){
    morphDir=h.ext?'close':'open'
    h.ext=!h.ext;this.p.ext=h.ext;this.emit('shing',h.x+12*h.d,h.y-h.offset-23)
    if(!morphStrike){h.comboTime=0;h.hitCombo=0;this.act(h,'shift',15);return true}
   }
   const awp=this.weaponProfile(h.wpn,h.ext)
   const blade=h.wpn===1
   h.crouch=false
   h.combo=h.comboTime>0?(h.combo+1)%3:0;h.comboTime=46;h.hitCombo=0
   let last=h.combo===2
   const thrust=(awp.thrustLight&&!airborne&&!morph&&(heavy||h.combo>=1))||(awp.pierceLast&&last&&!airborne&&!morph)
   const style=airborne?'air':morph?(morphDir==='close'?'retreat':'lunge'):heavy?awp.styleH:(last?awp.styleLast:(h.combo===1&&!thrust&&awp.styleL==='slash'?'rising':awp.styleL))
   let wind=airborne?(heavy?12:8):morph?(morphDir==='close'?(h.wpn===4?5:6):(h.wpn===4?7:9)):heavy?awp.heavyWind:(last?awp.lastWind:awp.lightWind)
   const airSingleMulti=airborne&&!!awp.multiHit&&!morph
   const power=(morph?awp.morphPow:heavy?awp.heavyPow:(last?awp.lastPow:awp.lightPow))*(airSingleMulti?2:1)
   const poise=(heavy?awp.heavyPoise:morph?awp.morphPoise:awp.lightPoise)*(airSingleMulti?2:1)
   const rallyMult=awp.rally
   const bleed=airborne?0:heavy?awp.heavyBleed:morph?(morphDir==='close'?(h.wpn===0?38:awp.bleed):awp.bleed):awp.bleed
   const pierce=thrust
   const playerArmor=!!awp.armor&&(heavy||morphDir==='open')
   if(morphDir==='close')h.stepIfr=max(h.stepIfr,h.wpn===4?8:7)
   this.act(h,'swing',wind+(airborne?16:heavy?26:morph?(morphDir==='close'?15:19):h.ext?(h.wpn===4?13:21):last?18:13),{
    heavy,morph,morphDir,blade,wpn:h.wpn,style,thrust,pierce,crush:!!awp.crush,
    shieldBreak:!!awp.shieldBreak||(heavy&&!!awp.shieldBreakHeavy),
    multiHit:!!awp.multiHit&&!airborne,bleed,playerArmor,shockwave:!!awp.shockwave,
    air:airborne,reverse:h.combo===1&&!heavy&&!airborne&&!thrust,wind,
    power,poise,rallyMult,
    weight:heavy?awp.weightH:morph?(morphDir==='close'?4:6):awp.weightL,
    hit:new Set(),smashed:new Set(),prevBlade:null
   })
  }else if(name==='gun'){
   if(st.twoHand){
    if(airborne)return false
    h.crouch=false;h.vx*=.4;this.act(h,'guard',26);this.emit('shing',h.x+10*h.d,h.y-28)
   }else{
    if(this.bullets+this.bloodBullets<=0){this.banner('No Quicksilver Bullets','C   ·   Exchange blood',62);return true}
    this.act(h,'gun',22);this.gun()
   }
  }else if(name==='heal'&&this.vials&&h.hp<stats(this.p).health&&!airborne){
   h.crouch=false;this.act(h,'heal',41)
  }else if(name==='sacrifice'&&h.hp>23&&this.bloodBullets<5&&!airborne){
   h.crouch=false;this.act(h,'sacrifice',29);h.hp-=23;h.rally+=23;h.rallyTime=240;this.bloodBullets=5;this.emit('blood',h.x,h.y-20,3)
  }else if(name==='bomb'&&this.bombs){
   h.crouch=false;this.act(h,'bomb',30,{throwAxis:axis})
  }else if(name==='paper'&&this.papers>0&&!airborne){
   h.crouch=false;this.act(h,'paper',24)
  }else if(name==='musicBox'&&this.p.musicBox&&!airborne){
   h.crouch=false;this.act(h,'musicBox',34);this.emit('musicBox',h.x,h.y-30)
   const valen=this.enemies.find(e=>e.type==='valen'&&e.awake&&e.hp>0)
   if(valen&&abs(valen.x-h.x)<270&&valen.musicCount<(valen.phase===2?3:2)){
    valen.musicCount++
    this.act(valen,'kneel',96);valen.vx=0;valen.poise=0
    this.say(...BOSS_LINES.valen.music,'voiceBoss',180)
    this.emit('break',valen.x,valen.y-34)
   }
  }else return true
  if(cost>0)this.spendStamina(cost)
  return true
 }
 advance(h){h.age++;if(h.age>=h.span&&h.act!=='idle'&&h.act!=='climb'&&h.act!=='dead'&&h.act!=='heavyCharge'&&h.act!=='plunge')this.act(h,'idle',0)}
 player(input){
  let h=this.h,p=this.p,s=stats(p),axis=input.x,yAxis=input.y
  this.advance(h)
  if(h.act==='dead'){
   // Quick-retry after death banner settles!
   if(h.age>=h.span||(h.age>48&&input.retry)){this.start();this.emit('travel')}
   else this.motion.update(h,this.time,false)
   return
  }
  if(h.rallyTime>0&&!--h.rallyTime)h.rally=0
  if(h.comboTime)h.comboTime--
  if(h.hitCombo)h.hitCombo--
  if(h.counterTime)h.counterTime--
  if(h.fireBuff)h.fireBuff--
  if(h.ifr)h.ifr--
  if(h.stepIfr)h.stepIfr--
  if(h.flash)h.flash--
  if(h.dropThrough)h.dropThrough--
  if(h.wait)h.wait--;else if(h.act!=='heavyCharge')h.sp=min(s.stamina,h.sp+(.72+p.levels[1]*.025)*(hasRelic(p,'escapement')?1.15:1))
  if(h.act==='idle'&&axis)h.d=axis
  // Charged Heavy Hold logic
  if(h.act==='heavyCharge'){
   h.vx*=.72;h.chargeTicks++
   if(h.chargeTicks===24&&!h.chargeChimed){
    h.chargeChimed=true;this.emit('chargeReady',h.x+h.d*8,h.y-h.offset-34)
   }
   if(!input.holdHeavy||h.chargeTicks>=36){
    if(!this.releaseHeavy(h.chargeTicks>=24))this.act(h,'idle',0)
   }
   this.motion.update(h,this.time,false)
   return
  }
  if(h.act==='idle'&&yAxis&&this.isGrounded()&&h.offset===0){
   let q=this.interactable()
   if(q?.id==='ladder'&&yAxis===(h.y===232?1:-1))this.use(q)
  }
  if(h.act==='climb'){
   if(this.pending?.name==='jump'||this.pending?.name==='step'){this.startAction('jump',axis,yAxis);this.pending=null}
   else{
    this.pending=null
    h.climbing=yAxis
    if(yAxis){
     h.y=bound(h.y+yAxis*1.75,232,384);h.stride+=.15
     if(h.y===232||h.y===384){this.act(h,'idle',0);h.ifr=max(h.ifr,6)}
    }
    this.motion.update(h,this.time,false)
    return
   }
  }
  if(this.pending&&(this.startAction(this.pending.name,axis,yAxis,!!input.holdHeavy)||--this.pending.life<=0))this.pending=null
  if(this.h!==h||h.act==='climb'){this.motion.update(this.h,this.time,false);return}
  const f=h.age,a=h.attack
  const st=weaponStance(h.wpn,h.ext)
  const grounded=this.isGrounded()
  h.crouch=grounded&&h.act==='idle'&&yAxis>0&&!(this.interactable()?.id==='ladder'&&h.y===232)
  h.vx*=grounded?.79:.91
  if(h.act==='idle'){
   if(h.crouch){h.vx*=.6;if(abs(h.vx)<.08)h.vx=0}
   else{
    const wade=this.room===0&&this.waterDepth>=18&&h.offset<this.waterDepth-10&&h.x>=135&&h.x<=905?.72:1
    h.vx+=axis*(grounded?max(.28,st.move+(this.armor.moveBonus||0))*wade:.34);if(abs(h.vx)<.08)h.vx=0
    if(grounded){
     h.stride+=abs(h.vx)*.134
     if(abs(h.vx)>1.4&&this.time%12===0)this.emit('foot')
    }
   }
  }else if(h.act==='step'){
   if(h.backstep)h.vx=-h.d*(f<10?4.35:f<13?1.2:0)
   else h.vx=h.d*(f<12?st.stepSpd:f<17?st.stepSpd*.33:0)
  }else if(h.act==='execute'&&f===19){
   if(h.target&&h.target.hp>0){
    this.hit(h.target,155*s.power+this.p.levels[3]*11,8,0,'execute')
    const target=h.target,low=target.type==='dog',high=target.boss||target.type==='troll'
    this.emit('crunch',target.x,target.y-(low?14:high?41:28)-target.offset,0,h.d)
    this.freeze=max(this.freeze,high?11:8)
   }
  }else if(h.act==='execute'&&f===33){
   const high=h.target.boss||h.target.type==='troll'
   this.emit('withdraw',h.x+h.d*15,h.y-h.offset-(high?40:h.target.type==='dog'?13:29),high?28:15,-h.d)
   h.vx=-h.d*(high?2.1:1.2)
  }else if(h.act==='swing'){
   if(a.dashAttack&&!a.dashTurned&&!a.explicitReverse&&f<a.wind&&this.crossedDashTarget(a.dashStartX,a.dashDir)){
    h.d=-a.dashDir;a.dashTurned=true
    h.vx=f<a.wind-4?0:h.d*2.8
   }
   if(f===a.wind-4){
    const thrustSpd=a.thrust?(a.heavy?5.6:3.9):null
    const morphSpd=a.morph?(a.morphDir==='close'?-4.5:6.4):null
    const dashSpd=a.dashAttack?4.8:null
    h.vx=h.d*(a.drive??(a.air?1.9:morphSpd??dashSpd??thrustSpd??(a.heavy?3.3:2.28)))
    this.emit('swoosh',h.x,h.y-h.offset,a.weight)
   }
   if(a.technique==='silver'&&f===a.wind+5)h.vx=-h.d*6
   if((a.technique==='reliquary'||a.technique==='hammerExt')&&f===a.wind+2){
    const waveDmg=a.technique==='hammerExt'?32:26
    for(const dir of [-1,1])this.waves.push({x:h.x+dir*18,y:h.y-h.offset,vx:dir*4.6,life:25,maxLife:25,dmg:round(waveDmg*s.power),dir,playerWave:true,hitSet:a.hit})
    this.emit('shockwave',h.x,h.y-h.offset,1,h.d)
   }
   if(f===a.wind&&a.shockwave&&h.ext&&(a.heavy||a.morphDir==='open')&&!a.air){
    this.emit('slam',h.x+h.d*62,h.y,6,h.d)
   }
   if(f===a.wind+2&&a.shockwave&&h.ext&&a.heavy&&!a.technique&&!a.air){
    const waveDmg=h.wpn===3?46:40
    this.waves.push({x:h.x+h.d*52,y:h.y,vx:h.d*5.2,life:22,maxLife:22,dmg:round(waveDmg*s.power),dir:h.d,playerWave:true,hitSet:a.hit})
    this.emit('shockwave',h.x+h.d*52,h.y,1,h.d)
   }
  }else if(h.act==='plunge'){
   h.vy=-8.2
   for(const e of this.enemies){
    if(e.hp<=0||a.hit.has(e)||(e.boss&&!e.awake)||abs(e.y-h.y)>32)continue
    const b=enemyBox(e)
    if(h.x+20>=b.x0&&h.x-20<=b.x1&&h.y-h.offset>=b.y0&&h.y-h.offset-36<=b.y1){
     a.hit.add(e)
     this.hit(e,a.power*s.power,7,a.poise,'melee',.55)
    }
   }
  }else if(h.act==='heal'&&f===19){
   this.vials--;h.hp=min(s.health,h.hp+round(s.health*(hasRelic(this.p,'chalice')?.55:.49)));h.rally=min(h.rally,s.health-h.hp);this.emit('heal')
  }else if(h.act==='paper'&&f===12){
   this.papers--;h.fireBuff=900;this.emit('ignite',h.x+h.d*18,h.y-h.offset-24,5,h.d)
  }else if(h.act==='bomb'&&f===10){
   this.bombs--
   const ta=a?.throwAxis||0
   const forward=ta*h.d>0,back=ta*h.d<0
   const vx=h.d*(forward?4.9:back?2.4:3.8),vy=forward?-4.1:back?-3.1:-3.55
   this.darts.push({x:h.x+8*h.d,y:h.y-h.offset-32,vx,vy,floor:h.y,bomb:true,life:92})
  }
  // Vertical integration across multi-tier platforms
  if(this.room<0&&h.y>232&&h.y<384){h.offset+=384-h.y;h.y=384}
  if(h.landing>0)h.landing--
  const prevOff=h.offset
  const platBefore=this.platformAt()
  if(h.offset>0||h.vy!==0){
   const onTop=platBefore&&h.vy===0&&!h.dropThrough
   if(!onTop){
    if(h.act!=='plunge')h.vy-=a?.air&&h.age<a.wind+4?.24:.36
    h.offset+=h.vy
   }
  }
  h.x=this.clampPlayerX(h.x+h.vx)
  if(platBefore&&h.vy===0&&!h.dropThrough&&(h.act==='gun'||h.act==='execute')){
   const clamped=bound(h.x,platBefore.x0,platBefore.x1)
   if(clamped!==h.x){h.x=clamped;h.vx=0}
  }
  if(h.y===232&&h.offset<18&&h.act!=='step'&&h.act!=='execute'){
   for(const g of this.graves)if(g.hp>0&&abs(h.x-g.x)<12){
    h.x=g.x+(h.x<g.x?-12:12);h.vx=0
   }
  }
  // Landing on any platform (sorted highest first)
  let landedPlat=null
  if(!h.dropThrough&&h.vy<=0&&h.act!=='plunge'){
   for(const pl of this.activePlatforms()){
    if(pl.y===h.y&&h.x>=pl.x0&&h.x<=pl.x1&&prevOff>=pl.offset&&h.offset<=pl.offset){
     if(!landedPlat||pl.offset>landedPlat.offset)landedPlat=pl
    }
   }
  }
  h.onLedge=!!landedPlat
  if(landedPlat){
   if(h.vy<-2.5){h.landing=8;this.emit('land',h.x,h.y-landedPlat.offset)}
   h.offset=landedPlat.offset;h.vy=0
  }else if(h.offset>0&&!this.platformAt()&&h.vy===0){
   h.vy=-.4
  }
  if(h.offset<=0){
   if(h.act==='plunge'){
    // Crushing plunge slam impact on ground!
    this.emit('slam',h.x+h.d*12,h.y,7,h.d)
    for(const e of this.enemies){
     if(e.hp<=0||a.hit.has(e)||(e.boss&&!e.awake)||abs(e.y-h.y)>32||e.offset>24)continue
     if(abs(e.x-h.x)<52){a.hit.add(e);this.hit(e,a.power*s.power,7,a.poise,'melee',.55)}
    }
    for(const u of this.urns)if(u.hp>0&&abs(u.y-h.y)<24&&abs(u.x-h.x)<52)this.detonateUrn(u)
    for(const pr of this.props)if(pr.hp>0&&abs(pr.y-h.y)<24&&pr.offset<20&&abs(pr.x-h.x)<52)this.damageProp(pr,2,h.d)
    if(this.room>=0){
     for(const obj of this.roomObjects){
      if(obj.kind==='breakableWall'&&!obj.broken&&obj.offset<20&&abs(obj.x-h.x)<52)this.damageRoomWall(obj,2,h.d)
     }
    }
    this.act(h,'hurt',8);h.vx=0 // brief grounded slam recovery
   }else if(h.vy<-2.5){h.landing=8;this.emit('land',h.x,h.y)}
   h.offset=0;h.vy=0
  }
  const pose=this.motion.update(h,this.time,false)
  if(h.act==='swing')this.sweepMelee(pose,s)
  if(this.room<0){
   let z=zoneAt(h.x,h.y)
   if(z!==this.zone){this.zone=z;this.banner(zones[z],z===1?'Lower Crypt':z===4?'Cathedral Climax':'',100)}
  }
 }
 sweepMelee(pose,s){
  const h=this.h,a=h.attack,f=h.age
  const activeEnd=a.wind+(a.multiHit?5:(a.heavy||h.ext?5:4))
  if(f<a.wind-1||f>activeEnd)return
  if(a.multiHit&&f===a.wind+2&&!a.secondHit){a.secondHit=true;a.hit.clear()}
  const cur=bladeOf(h,pose)
  if(f===a.wind-1){a.prevBlade=cur;return}
  const prev=a.prevBlade||cur
  for(let e of this.enemies){
   if(e.hp<=0||a.hit.has(e)||(e.boss&&!e.awake))continue
   if(abs(e.y-h.y)>32)continue
   if(sweepHitsBox(prev,cur,enemyBox(e))){
    a.hit.add(e)
    this.hit(e,a.power*s.power,a.weight,a.poise,'melee',a.rallyMult,a.bleed||0,!!a.pierce,!!a.charged)
    if(a.technique==='cleaverExt'&&e.hp&&!e.boss&&e.type!=='troll'&&e.type!=='rifle'&&!e.miniboss&&e.act==='hurt'){
     e.vx=bound((h.x+h.d*24-e.x)*.24,-8,8)
    }
   }
  }
  for(let u of this.urns){
   if(u.hp<=0||abs(u.y-h.y)>28)continue
   if(sweepHitsBox(prev,cur,{x0:u.x-10,x1:u.x+10,y0:u.y-20,y1:u.y}))this.detonateUrn(u)
  }
  for(let pr of this.props){
   if(pr.hp<=0||a.smashed.has(pr)||abs(pr.y-h.y)>28)continue
   const fy=pr.y-pr.offset
   if(sweepHitsBox(prev,cur,{x0:pr.x-pr.w*.5,x1:pr.x+pr.w*.5,y0:fy-pr.h,y1:fy})){
    a.smashed.add(pr);this.damageProp(pr,a.heavy?2:1,h.d)
   }
  }
  for(let g of this.graves){
   if(g.hp<=0||a.smashed.has(g))continue
   if(sweepHitsBox(prev,cur,{x0:g.x-10,x1:g.x+10,y0:230-g.h,y1:230})){
    a.smashed.add(g);g.hp-=a.heavy?2:1;this.emit('rubble',g.x,222,g.hp<=0?18:6,h.d)
   }
  }
  if(this.room>=0){
   for(const obj of this.roomObjects){
    if(a.smashed.has(obj))continue
    if(obj.kind==='breakableWall'&&!obj.broken){
     const fy=obj.y-obj.offset
     if(sweepHitsBox(prev,cur,{x0:obj.x-obj.w*.5,x1:obj.x+obj.w*.5,y0:fy-obj.h,y1:fy})){
      a.smashed.add(obj);this.damageRoomWall(obj,a.heavy?2:1,h.d)
     }
    }else if(obj.kind==='flower'&&obj.hazard&&obj.state!=='wilted'){
     const fy=obj.y-obj.offset
     if(sweepHitsBox(prev,cur,{x0:obj.x-18,x1:obj.x+18,y0:fy-34,y1:fy})){
      a.smashed.add(obj);obj.wiltTimer=240;obj.state='wilted';obj.bloomRatio=0
      this.emit('blood',obj.x,fy-10,3,h.d)
     }
    }
   }
  }
  a.prevBlade=cur
 }
 smash(x,d,r,dmg,y=232){
  for(let g of this.graves)if(g.hp>0&&abs(y-232)<24&&(g.x-x)*d>=-14&&(g.x-x)*d<r){
   g.hp-=dmg;this.emit('rubble',g.x,222,g.hp<=0?18:6,d)
  }
  for(let pr of this.props)if(pr.hp>0&&abs(pr.y-y)<26&&pr.offset<20&&(pr.x-x)*d>=-14&&(pr.x-x)*d<r){
   this.damageProp(pr,dmg,d)
  }
 }
 spawnWave(x,y,dir,dmg,life=36,attacker=null){
  this.waves.push({x,y,vx:dir*3.9,life,maxLife:life,dmg,dir,hit:false,attacker})
  this.emit('shockwave',x,y,1,dir)
 }
 pickAttack(e,dist,dir){
  const h=this.h,phase=e.phase===2,cleric=e.type==='cleric',valen=e.type==='valen',malakor=e.type==='malakor',beast=phase&&valen
  const bMult=e.buffTimer>0?1.2:1
  const dmg=n=>round(n*bMult)
  // Unique Boss Desperation moves before death (triggered once in Phase 2 at <= 25% HP)
  if(e.boss&&e.desperationReady&&!e.desperationUsed){
   e.desperationReady=false;e.desperationUsed=true
   this.lightning=22
   this.emit('desperation',e.x,e.y-44,0,e.d,{boss:e.type})
   this.emit('roar',e.x,e.y-44,3)
   if(BOSS_LINES[e.type]?.desp)this.say(...BOSS_LINES[e.type].desp,'voiceBoss',220)
   if(cleric){
    return {kind:'tremor',desperation:'cataclysm',wind:44,span:96,reach:98,parryable:false,armor:true,low:true,dmg:dmg(e.damage*1.25),twinWave:true}
   }
   if(valen){
    return {kind:'flurry',desperation:'frenzy',wind:26,span:82,reach:70,parryable:true,armor:true,low:false,dmg:dmg(e.damage*.62)}
   }
   if(malakor){
    return {kind:'pillars',desperation:'choir',wind:38,span:86,reach:280,parryable:false,armor:true,low:false,dmg:dmg(e.damage*1.2)}
   }
  }
  let seq=e.sequence++
  // Read the previous exchange only. Never retarget once the windup begins.
  if(e.boss&&seq>0){
   const retreats=e.retreats||0,pressure=e.pressure||0
   if(retreats>=2){
    seq=cleric?3:malakor?2:phase?2:1
    e.retreats=0
   }else if(pressure>=3&&dist<64){
    seq=cleric?(phase?2:0):malakor?1:phase?0:2
    e.pressure=0
   }else if(e.lastMove==='shot'&&dist<64)seq=0
   else if(e.lastMove==='leap'&&dist<65)seq=cleric?0:1
   else if(e.lastMove==='pillars'&&dist<90)seq=1
  }
  if(e.type==='rifle'){
   if(dist<38&&abs(h.offset-e.offset)<18){
    return {kind:'bayonet',wind:22,span:46,reach:42,parryable:true,armor:false,low:false,dmg:dmg(e.damage*.85)}
   }
   return {kind:'shot',wind:e.wind,span:e.wind+26,reach:240,parryable:false,armor:false,low:false,dmg:dmg(e.damage)}
  }
  if(e.variant==='cantor'){
   const hasAlly=this.enemies.some(o=>o!==e&&!o.boss&&o.hp>0&&abs(o.y-e.y)<26&&abs(o.x-e.x)<220)
   if(e.chantCd<=0&&(hasAlly||dist>52)){
    return {kind:'chant',wind:36,span:66,reach:180,parryable:true,armor:false,low:false,dmg:dmg(e.damage*.7),reverse:true}
   }
  }
  if(e.type==='torch'){
   if(seq%2===1)return {kind:'blaze',wind:42,span:72,reach:44,parryable:true,armor:false,low:true,dmg:dmg(e.damage),reverse:true}
   return {kind:'sweep',wind:32,span:58,reach:42,parryable:true,armor:false,low:false,dmg:dmg(e.damage),reverse:false}
  }
  if(e.type==='saw'){
   if(seq%3===2||e.vow&&seq%2===0)return {kind:'cleave',wind:42,span:72,reach:50,parryable:true,armor:true,low:false,dmg:dmg(e.damage*1.25),reverse:false}
   return {kind:'combo',wind:e.variant==='ambusher'?26:30,span:e.variant==='ambusher'?62:68,reach:46,parryable:true,armor:false,low:false,dmg:dmg(e.damage*.85),reverse:false}
  }
  if(e.type==='fork'){
   if(dist>46||e.vow&&seq%2===0||e.miniboss&&seq%2===1)return {kind:'charge',wind:38,span:70,reach:64,parryable:true,armor:true,low:true,dmg:dmg(e.damage*1.15),reverse:false}
   return {kind:'poke',wind:28,span:52,reach:56,parryable:true,armor:false,low:false,dmg:dmg(e.damage),reverse:true}
  }
  if(e.variant==='gargoyle'){
   if(dist>42||e.offset>18){
    return {kind:'dive',wind:30,span:62,reach:54,parryable:true,armor:false,low:false,dmg:dmg(e.damage),leap:dir*min(135,max(48,dist-8))}
   }
   return {kind:'bite',wind:24,span:50,reach:42,parryable:true,armor:false,low:true,dmg:dmg(e.damage)}
  }
  if(e.variant==='crawler'){
   if(dist>42)return {kind:'leap',wind:24,span:48,reach:44,parryable:false,armor:false,low:true,dmg:dmg(e.damage),leap:dir*min(96,max(38,dist-10)),lowHop:true}
   return {kind:'bite',wind:20,span:44,reach:38,parryable:true,armor:false,low:true,dmg:dmg(e.damage)}
  }
  if(e.type==='dog'){
   if(dist>46)return {kind:'leap',wind:28,span:54,reach:46,parryable:false,armor:false,low:true,dmg:dmg(e.damage),leap:dir*min(108,max(42,dist-10))}
   return {kind:'bite',wind:24,span:50,reach:40,parryable:true,armor:false,low:true,dmg:dmg(e.damage)}
  }
  if(e.type==='troll'){
   if(dist>82)return {kind:'charge',wind:44,span:78,reach:60,parryable:false,armor:true,low:false,dmg:dmg(e.damage*.95),leap:dir*min(115,dist-12)}
   if(seq%2===0)return {kind:'slam',wind:52,span:86,reach:72,parryable:false,armor:true,low:true,dmg:dmg(e.damage),wave:true}
   return {kind:'sweep',wind:42,span:72,reach:64,parryable:true,armor:false,low:false,dmg:dmg(e.damage*.85),reverse:true}
  }
  if(cleric){
   if(dist<46&&seq%3===0)return {kind:'backhand',wind:phase?26:32,span:phase?50:58,reach:78,parryable:true,armor:false,low:false,dmg:dmg(e.damage*.8),reverse:true}
   if(dist>132||(seq%4===3&&dist>75))return {kind:'leap',wind:phase?34:42,span:phase?60:72,reach:88,parryable:false,armor:true,low:false,dmg:dmg(e.damage*1.1),leap:dir*min(138,max(54,dist-18)),wave:true}
   if(phase&&seq%4===1)return {kind:'rampage',wind:30,span:74,reach:92,parryable:true,armor:true,low:false,dmg:dmg(e.damage*.85),secondWave:true}
   if(phase&&seq%4===2)return {kind:'tremor',wind:40,span:72,reach:94,parryable:false,armor:true,low:true,dmg:dmg(e.damage*1.15),twinWave:true}
   if(seq%3===1)return {kind:'slam',wind:phase?38:48,span:phase?64:78,reach:94,parryable:false,armor:true,low:true,dmg:dmg(e.damage*1.15),wave:true}
   return {kind:'sweep',wind:phase?32:42,span:phase?56:68,reach:88,parryable:true,armor:false,low:false,dmg:dmg(e.damage),reverse:seq%2===0}
  }
  if(malakor){
   if(phase&&seq%4===2)return {kind:'pillars',wind:36,span:68,reach:260,parryable:false,armor:true,low:false,dmg:dmg(e.damage*1.15)}
   if(phase&&(dist>115||seq%4===3))return {kind:'dive',wind:32,span:62,reach:86,parryable:true,armor:true,low:false,dmg:dmg(e.damage*1.1),leap:dir*min(148,max(64,dist-12))}
   if(phase&&seq%4===1)return {kind:'surge',wind:38,span:70,reach:84,parryable:false,armor:true,low:true,dmg:dmg(e.damage*1.2),twinWave:true}
   if(dist>118||seq%3===2)return {kind:'volley',wind:34,span:60,reach:260,parryable:false,armor:false,low:false,dmg:dmg(e.damage*.75)}
   if(seq%3===1)return {kind:'lance',wind:36,span:66,reach:92,parryable:false,armor:true,low:false,dmg:dmg(e.damage*1.1)}
   return {kind:'flail',wind:phase?30:36,span:phase?56:64,reach:86,parryable:true,armor:false,low:false,dmg:dmg(e.damage)}
  }
  if(valen&&!phase){
   const wantExt=seq%4>=2
   if(wantExt!==e.ext){e.ext=wantExt;this.emit('shing',e.x+10*e.d,e.y-28)}
   if(!e.ext&&(dist>96||seq%3===1)){
    return {kind:'shot',wind:28,span:54,reach:240,parryable:false,armor:false,low:false,dmg:dmg(e.damage*.85)}
   }
   if(e.ext){
    if(seq%2===0)return {kind:'spin',wind:36,span:66,reach:76,parryable:true,armor:true,low:false,dmg:dmg(e.damage*1.2),reverse:true}
    return {kind:'overhead',wind:40,span:72,reach:74,parryable:false,armor:true,low:false,dmg:dmg(e.damage*1.3),reverse:false}
   }
   return {kind:'combo',wind:28,span:64,reach:58,parryable:true,armor:false,low:false,dmg:dmg(e.damage*.85),reverse:false}
  }
  if(dist>78||seq%3===2)return {kind:'leap',wind:26,span:52,reach:68,parryable:false,armor:true,low:false,dmg:dmg(e.damage*1.15),leap:dir*min(126,max(48,dist-14)),wave:true}
  if(seq%3===0)return {kind:'flurry',wind:24,span:62,reach:66,parryable:true,armor:true,low:false,dmg:dmg(e.damage*.58)}
  return {kind:'rend',wind:24,span:50,reach:68,parryable:true,armor:true,low:false,dmg:dmg(e.damage),reverse:true}
 }
 sweepEnemyMelee(e,pose,inPlane){
  const a=e.attack,f=e.age
  if(!a||e.act!=='swing')return
  const phases=enemyStrikePhases(e,a)
  if(!phases.length)return
  if(!a.struck)a.struck=new Set()
  if(!a.prevVols)a.prevVols={}
  const hb=inPlane?hunterBox(this.h):null
  for(const ph of phases){
   if(ph.prime!==null&&f===ph.prime){
    a.prevVols[ph.id]=enemyVolumes(e,pose,a,ph)
    continue
   }
   if(f<ph.start||f>ph.end)continue
   const cur=enemyVolumes(e,pose,a,ph)
   const prev=a.prevVols[ph.id]||cur
   if(hb&&!a.struck.has(ph.id)&&sweepVolsHitBox(prev,cur,hb)){
    const dir=signTo(this.h.x-e.x)
    const res=this.hurt(ph.dmg??e.damage,dir,false,ph.ifr??32,e)
    if(res)a.struck.add(ph.id)
    if(e.act!=='swing')return
   }
   if(!ph.holdPrime||f>=ph.start)a.prevVols[ph.id]=cur
  }
 }
 enemy(e){
  let h=this.h,dx=h.x-e.x,dist=abs(dx),dir=signTo(dx),phase=e.phase===2,beast=phase&&e.type==='valen',cleric=e.type==='cleric',malakor=e.type==='malakor'
  this.advance(e)
  if(e.flash)e.flash--
  if(e.shieldBreak>0)e.shieldBreak--
  if(e.chantCd>0)e.chantCd--
  if(e.buffTimer>0)e.buffTimer--
  if(e.poiseTimer>0)e.poiseTimer--
  else if(e.poise>0&&e.hp>0)e.poise=max(0,e.poise-.55)
  if(e.bleedTimer>0)e.bleedTimer--
  else if(e.bleed>0&&e.hp>0)e.bleed=max(0,e.bleed-.35)
  if(e.variant==='gargoyle'){
   if(!e.hp||e.act==='hurt'||e.act==='kneel'||e.act==='dead')e.offset=max(0,e.offset-5)
   else if(e.act==='idle'){
    const hover=(e.homeOffset||44)+sin(this.time*.08+e.home)*4
    e.offset+=bound(hover-e.offset,-2.5,2.5)
   }
  }else if(e.type!=='rifle'&&!e.miniboss&&!e.onPlatform&&e.act!=='swing'&&e.offset>0){
   e.offset=max(0,e.offset-6)
  }
  if(!e.hp){
   if(e.act==='dead'&&e.age<16&&abs(e.vx)>.05){
    e.vx*=.82;e.x+=e.vx
    if(this.room>=0){const [lo,hi]=e.roomBounds||[ROOM_MIN_X+4,ROOM_MAX_X-4];e.x=bound(e.x,lo,hi)}
    else if(e.type==='rifle')e.x=bound(e.x,e.home-16,e.home+16)
    else if(e.miniboss)e.x=bound(e.x,2672,2830)
    else if(e.boss){const [l,hi]=cleric?[2060,2588]:malakor?[3730,4390]:[2864,3392];e.x=bound(e.x,l,hi)}
    else e.x=bound(e.x,e.home-245,e.home+245)
   }
   return
  }
  const aliveHero=h.act!=='dead'&&h.act!=='climb'
  const inPlane=abs(h.y-e.y)<26&&aliveHero
  const atSafeLantern=this.room<0&&!e.boss&&!this.p.rush&&h.y===232&&(abs(h.x-94)<44||(this.p.cleric&&abs(h.x-2688)<48)||(this.p.valen&&abs(h.x-3530)<48))
  const atSafeNpcDialogue=this.room<0&&!e.boss&&!e.miniboss&&!this.p.rush&&h.y===232&&h.offset===0&&h.act==='idle'&&abs(h.vx)<.2&&abs(h.x-278)<28&&this.dialogue?.speaker==='Window of Central Alley'
  const bossInArena=cleric?(h.x>=2064&&h.x<=2615):malakor?(h.x>=3740&&h.x<=4425):(h.x>=2868&&h.x<=3420)
  const wakeDist=e.variant==='ambusher'?64:e.type==='rifle'?225:e.variant==='gargoyle'?172:146
  const canWake=e.boss?bossInArena:e.miniboss?(dist<115&&h.offset>=40&&abs(h.offset-e.offset)<18):(dist<wakeDist)
  if(atSafeNpcDialogue&&e.awake&&e.act==='idle')e.awake=false
  if(!e.awake&&inPlane&&!atSafeLantern&&!atSafeNpcDialogue&&canWake){
   e.awake=true
   if(e.lurking){
    e.lurking=false;e.d=dir;e.delay=0
    this.emit('ambush',e.x,e.y-30,0,e.d)
    this.act(e,'swing',58,{kind:'combo',wind:24,span:58,reach:46,parryable:true,armor:false,low:false,dmg:round(e.damage*1.1),reverse:false,hit:false,hit2:false,hit3:false})
   }else{
    this.alertPack(e)
   }
   if(e.miniboss){
    this.banner(e.name||'Optional Miniboss','High Belfry Guardian',95)
    this.emit('roar',e.x,e.y-40-e.offset)
   }
   if(e.boss){
    this.message=null;this.emit('roar',e.x,e.y-44)
    this.introBoss=e;this.introTicks=54
    if(BOSS_LINES[e.type]?.wake)this.say(...BOSS_LINES[e.type].wake,'voiceBoss',225)
   }
  }
  if(!inPlane||dist>380&&!e.boss||(e.miniboss&&abs(h.offset-e.offset)>42)){
   if(!aliveHero&&e.boss)e.vx=0
   else if(!e.boss)e.awake=false
  }
  const phasing=h.act==='step'||h.act==='execute'||e.act==='step'||(e.act==='swing'&&(e.attack.kind==='leap'||e.attack.kind==='dive')&&e.offset>5)||h.offset>=30
  if(e.delay>0)e.delay--
  if(e.boss&&e.awake&&aliveHero){
   if(h.act==='step'&&h.age===0){
    if(this.time-(e.lastStep??-500)>180)e.retreats=0
    e.lastStep=this.time
    if((h.backstep?-h.d:h.d)===dir)e.retreats=(e.retreats||0)+1
    if(e.act==='swing'&&e.age<e.attack.wind-8)e.earlyStep=true
   }
   if(h.act==='swing'&&h.age===0&&dist<80)e.pressure=(e.pressure||0)+1
   if(dist>120)e.pressure=0
  }
  if(e.act==='idle'){
   e.vx=0
   if(!e.awake||!aliveHero){
    if(!e.boss&&!e.lurking&&!e.miniboss&&e.speed){e.d=signTo(sin((this.time+e.home)*.012));e.vx=e.d*.38}
   }else{
    if(e.variant==='knight'&&dir!==e.d){
     e.turnDelay=(e.turnDelay||0)+1
     if(e.turnDelay>=20){e.d=dir;e.turnDelay=0}
    }else{e.d=dir;e.turnDelay=0}
    if((e.type==='valen'&&!phase||malakor)&&e.delay>6&&e.delay<20&&dist<66&&e.hitsTaken>=2){
     e.hitsTaken=0;this.act(e,'step',17,{stepDir:-dir});this.emit('dodge',e.x,e.y);return
    }
    if(e.type==='torch'&&e.hitsTaken>=2&&dist<48&&e.delay>0){
     e.hitsTaken=0;this.act(e,'step',14,{stepDir:-dir});return
    }
    const wantShot=e.type==='rifle'||(e.type==='valen'&&!phase&&!e.ext&&(e.sequence%3===1||dist>96))||(malakor&&(dist>118||e.sequence%3===2))
    const wantLeap=cleric&&dist>125||beast&&dist>75||e.type==='dog'&&dist>46||e.type==='troll'&&dist>82||(malakor&&phase&&dist>115)||e.variant==='gargoyle'&&dist>42
    const wantDesp=e.boss&&e.desperationReady&&!e.desperationUsed
    const triggerRange=wantDesp?260:wantShot?246:wantLeap?176:e.variant==='cantor'&&e.chantCd<=0?175:e.type==='valen'&&e.ext?74:e.range+4
    // A second attacker hangs back until the first commits. Hounds close
    // during recovery, while musketeers wait for a clean firing lane.
    const ally=!e.boss&&!e.miniboss&&e.variant!=='cantor'&&this.enemies.find(o=>o!==e&&!o.boss&&!o.miniboss&&o.hp>0&&o.y===e.y&&o.act==='swing'&&
     o.type!=='rifle'&&abs(o.x-h.x)<115&&o.age<o.attack.wind+5)
    const hold=ally&&dist<175&&(e.type==='rifle'?abs(ally.x-e.x)<dist:dist>=abs(ally.x-h.x)-12)
    if(hold){
     if(e.speed&&dist<e.range+15)e.vx=-dir*e.speed*.52
     else if(e.speed&&dist>e.range+37)e.vx=dir*e.speed*.46
    }else if(e.delay<=0&&dist<=triggerRange){
     const spec=this.pickAttack(e,dist,dir)
     if(e.boss){
      // A premature dodge invites a held windup next exchange.
      if(e.earlyStep&&spec.kind!=='pillars'&&!spec.desperation){
       spec.wind+=10;spec.span+=10;spec.held=true;e.earlyStep=false
      }
      e.lastMove=spec.kind
     }
     e.vx=0
     this.act(e,'swing',spec.span,{...spec,hit:false,hit2:false,hit3:false,hit4:false})
    }else if(e.speed>0){
     if(dist>e.range*.65)e.vx=dir*e.speed*(phase?1.36:1)*(e.delay>0?.65:1)
     else if(e.delay>0&&(e.type==='fork'||e.variant==='cantor'||e.type==='valen'&&!phase||malakor)&&dist<e.range*.5)e.vx=-dir*e.speed*.45
    }
   }
  }else if(e.act==='step'){
   const sd=e.attack?.stepDir||-e.d
   e.vx=e.age<10?sd*(malakor?4.9:4.1):0
  }else if(e.act==='swing'){
   let a=e.attack,f=e.age,w=a.wind
   e.vx=0
   if(a.parryable&&f===w-(phase?13:16))this.emit('glint',e.x,e.y-32-e.offset)
   if(!a.parryable&&a.kind!=='shot'&&a.kind!=='volley'&&a.kind!=='pillars'&&a.kind!=='chant'&&f===w-16)this.emit('unparryable',e.x,e.y-34-e.offset,0,e.d)
   if((a.kind==='shot'||a.kind==='volley')&&f===w-14)this.emit('aim',e.x+e.d*16,e.y-28-e.offset,0,e.d)
   if(e.variant==='gargoyle'&&a.kind==='dive'){
    if(f>=w-14&&f<=w){
     e.vx=a.leap/15
     e.offset=round(44-(40*(f-(w-14))/14))
    }else if(f>w&&f<=w+12){
     e.offset=4
    }else if(f>w+12){
     e.offset=min(44,e.offset+3)
    }
   }else if((a.kind==='leap'||a.kind==='dive')&&f>=w-12&&f<=w){
    const arcH=a.lowHop?10:(e.boss?54:18)
    e.vx=a.leap/13;e.offset=round(sin(PI*(w-f)/12)*arcH)
   }else if(a.kind==='charge'&&f>=w-8&&f<=w+2){
    e.vx=e.d*(e.type==='troll'?4.8:4.2)
   }else if(a.kind==='lance'&&f>=w-6&&f<=w+2){
    e.vx=e.d*4.6
   }else if(a.kind==='flurry'&&f>=w-4&&f<w+(a.desperation?30:20)){
    e.vx=e.d*(a.desperation?2.65:2.35)
   }else if(a.kind==='rampage'&&((f>=w-4&&f<=w+2)||(f>=w+14&&f<=w+20))){
    e.vx=e.d*2.8
   }else if(a.kind==='combo'&&((f>=w-4&&f<=w+1)||(f>=w+10&&f<=w+15))){
    e.vx=e.d*2.5
   }else if(a.kind!=='shot'&&a.kind!=='volley'&&a.kind!=='pillars'&&a.kind!=='chant'&&f>=w-4&&f<=w+1){
    e.vx=e.d*(e.boss?1.8:e.type==='troll'?1.6:1.9)
   }
   if(f===w){
    a.hit=true
    if(a.kind==='chant'){
     e.chantCd=240
     this.emit('votive',e.x,e.y-36-e.offset,0,e.d)
     this.emit('chant',e.x,e.y-36-e.offset,0,e.d)
     for(const o of this.enemies){
      if(o===e||o.boss||o.hp<=0||abs(o.y-e.y)>26||abs(o.x-e.x)>220)continue
      o.hp=min(o.max,o.hp+round(o.max*.18))
      o.buffTimer=300
     }
     if(dist<72)this.spawnWave(e.x+e.d*18,e.y,e.d,round(e.damage*.6),20,e)
    }else if(a.kind==='shot'){
     const bx=e.x+e.d*15,by=e.y-e.offset-(e.type==='rifle'?24:33)
     this.emit('enemyShot',bx,by,0,e.d)
     if(e.type==='valen'){
      for(const spread of [-.42,0,.32])this.darts.push({x:bx,y:by,vx:e.d*6.2,vy:spread,life:52,dmg:a.dmg})
     }else{
      const targetY=this.room>=0?(h.y-h.offset-32):200,spd=5.8,travel=max(14,dist/spd)
      const vy=bound((targetY-by)/travel,this.room>=0?-1.8:-.6,2.2)
      this.darts.push({x:bx,y:by,vx:e.d*spd,vy,life:58,dmg:a.dmg})
     }
    }else if(a.kind==='volley'){
     // Malakor incense ember spread aimed at standing chest height (duckable/jumpable!)
     const bx=e.x+e.d*18,by=e.y-52
     this.emit('ignite',bx,by,4,e.d)
     for(const sp of [-.28,0,.28]){
      const travel=max(18,dist/5.4)
      this.darts.push({x:bx,y:by,vx:e.d*5.4,vy:bound((199-by)/travel,-.4,1.6)+sp,life:62,dmg:a.dmg,holy:true})
     }
    }else if(a.kind==='pillars'){
     // Malakor Phase 2 Crimson Light Pillars (3 normal, 5 + holy embers during Choir of Ruin desperation!)
     this.emit('thunder',e.x,e.y-90)
     const offs=a.desperation==='choir'?[-152,-76,0,76,152]:[-82,0,82]
     const placed=[]
     for(const off of offs){
      const px=bound(h.x+off,3735,4395)
      if(placed.some(ox=>abs(ox-px)<40))continue
      placed.push(px)
      this.pillars.push({x:px,y:232,warn:a.desperation?46:42,active:22,dmg:a.dmg,hit:false})
     }
     if(a.desperation==='choir'){
      const bx=e.x+e.d*18,by=e.y-52
      this.emit('ignite',bx,by,6,e.d)
      for(const sp of [-.32,0,.32]){
       const travel=max(18,dist/5.4)
       this.darts.push({x:bx,y:by,vx:e.d*5.4,vy:bound((199-by)/travel,-.4,1.6)+sp,life:64,dmg:round(e.damage*.7),holy:true})
      }
     }
    }else{
     this.smash(e.x,e.d,a.reach,beast||a.kind==='overhead'?3:1,e.y)
     if(a.kind==='blaze'){
      this.fires.push({x:e.x+e.d*28,y:e.y,life:58,enemyFire:true,dmg:10})
      this.emit('ignite',e.x+e.d*28,e.y,3,e.d)
     }
     if(a.wave)this.spawnWave(e.x+e.d*24,e.y,e.d,round(e.damage*.72),e.boss?44:32)
     if(a.twinWave){
      this.spawnWave(e.x-18,e.y,-1,round(e.damage*.72),46)
      this.spawnWave(e.x+18,e.y,1,round(e.damage*.72),46)
     }
     if(a.kind==='slam'||a.kind==='tremor'||a.kind==='surge'||a.kind==='overhead'||(a.kind==='leap'&&e.boss))
      this.emit('slam',e.x+e.d*17,e.y,6,e.d)
     else this.emit('swoosh',e.x,e.y,4,e.d)
    }
    e.delay=e.type==='rifle'?56:(phase?20:32)
   }
   // Cleric Desperation Cataclysm aftershock second twin-wave slam!
   if(a.desperation==='cataclysm'&&f===w+22&&!a.hit2){
    a.hit2=true
    this.emit('thunder',e.x,e.y-90);this.emit('slam',e.x+e.d*18,e.y,8,e.d)
    this.spawnWave(e.x-24,e.y,-1,round(e.damage*.78),50)
    this.spawnWave(e.x+24,e.y,1,round(e.damage*.78),50)
    this.smash(e.x,e.d,a.reach+24,3,e.y)
   }
   if(e.type==='valen'&&a.kind==='combo'&&f===w+5&&dist>70){
    a.hit2=true;e.span=w+10
    e.delay=0;e.retreats=2
   }
   if(a.kind==='combo'&&f===w+13&&!a.hit2){
    a.hit2=true;a.reverse=true
    this.emit('swoosh',e.x,e.y,4,e.d)
   }
   if(a.kind==='rampage'&&f===w+19&&!a.hit2){
    a.hit2=true;a.parryable=false
    this.spawnWave(e.x+e.d*28,e.y,e.d,round(e.damage*.75),46)
    this.emit('slam',e.x+e.d*22,e.y,7,e.d)
   }
   if(a.kind==='flurry'&&(f===w+4&&!a.hit2||f===w+15&&!a.hit3)){
    if(f===w+4)a.hit2=true;else a.hit3=true
    this.smash(e.x,e.d,a.reach,3,e.y)
    this.emit('swoosh',e.x,e.y,5,e.d)
   }
   // Valen Desperation Frenzy 4th claw + crimson wave finisher!
   if(a.desperation==='frenzy'&&f===w+26&&!a.hit4){
    a.hit4=true;a.parryable=false
    this.smash(e.x,e.d,a.reach+16,3,e.y)
    this.spawnWave(e.x+e.d*26,e.y,e.d,round(e.damage*.78),46)
    this.emit('slam',e.x+e.d*22,e.y,7,e.d)
   }
  }else{
   e.vx*=.78
   if(e.act==='kneel')e.vx=0
   if(e.act==='change'&&e.age===40){
    this.emit('burst',e.x,e.y-40,8)
    if(inPlane&&dist<115){
     h.vx=dir*6.2
     if(dist<75)this.hurt(round(e.damage*.45),dir,false,24,e)
    }
    if(cleric||malakor){
     this.spawnWave(e.x-22,e.y,-1,round(e.damage*.6),42)
     this.spawnWave(e.x+22,e.y,1,round(e.damage*.6),42)
    }
    for(const g of this.graves)if(g.hp>0&&abs(g.x-e.x)<115){g.hp=0;this.emit('rubble',g.x,222,18,signTo(g.x-e.x))}
   }
  }
  e.x+=e.vx
  if(this.room>=0){
   const [lo,hi]=e.roomBounds||[ROOM_MIN_X+4,ROOM_MAX_X-4]
   e.x=bound(e.x,lo,hi)
  }else if(e.type==='rifle'){
   e.x=bound(e.x,e.home-16,e.home+16)
  }else if(e.miniboss){
   e.x=bound(e.x,2672,2830)
  }else if(e.boss){
   const [l,hi]=cleric?[2060,2588]:malakor?[3730,4390]:[2864,3392]
   e.x=bound(e.x,l,hi)
   if(e.type==='valen'&&!phase&&e.act==='idle'){
    for(const g of this.graves)if(g.hp>0&&abs(e.x-g.x)<18){
     e.x=g.x+(e.x<g.x?-18:18);e.vx=0
    }
   }
  }else{
   const lo=e.home>=3600?3590:e.home>=1900&&e.home<2060?1860:e.home>=2700&&e.home<2860?2700:e.y===232?34:1110
   const hi=e.home>=3600?3705:e.home>=1900&&e.home<2060?2048:e.home>=2700&&e.home<2860?2848:e.y===232?1055:1809
   e.x=bound(e.x,max(e.home-245,lo),min(e.home+245,hi))
  }
  // Update animation pose and evaluate swept enemy melee volumes against the hunter
  const motion=e.boss?this.bossMotion:this.enemyMotion
  if(e.act==='swing'&&e.age>=6){
   const prevState=motion.cast.get(e)
   if(prevState&&prevState.attack!==e.attack)motion.cast.delete(e)
  }
  const mState=e.boss?this.bossMotion.update(e,this.time,true):this.enemyMotion.update(e,this.time,h,true)
  if(e.act==='swing')this.sweepEnemyMelee(e,mState.pose,inPlane)
  if(e.awake&&inPlane&&!phasing&&e.type!=='rifle'&&abs(h.offset-e.offset)<22){
   const clearance=cleric?36:beast?30:malakor?26:e.type==='troll'?26:e.type==='dog'?22:19
   const overlap=clearance-(h.x-e.x)*dir
   if(overlap>0){
    const bounds=this.room>=0?(e.roomBounds||[ROOM_MIN_X+4,ROOM_MAX_X-4]):e.boss?(cleric?[2050,2590]:malakor?[3720,4400]:[2854,3394]):e.miniboss?[2672,2830]:e.y===384?[1104,1810]:e.home>=3600?[3590,3705]:e.home>=1900&&e.home<2060?[1855,2050]:e.home>=2700&&e.home<2860?[2700,2850]:[30,1059]
    const push=e.act==='hurt'?.73:e.boss?.12:.32
    const old=e.x
    e.x=bound(e.x-dir*overlap*push,...bounds)
    h.x=this.clampPlayerX(h.x+dir*overlap+(e.x-old))
    if(h.vx*dir<0)h.vx=0
   }
  }
  e.stride+=abs(e.vx)*.123
 }
 stepPlayerBullets(){
  const h=this.h
  for(const a of this.darts){
   if(!a.playerBullet||a.life<=0)continue
   const px=a.x,py=a.y,floorY=a.floorY??h.y
   a.x+=a.vx;a.y+=a.vy;a.life--
   let bestT=2,bestHit=null
   for(const u of this.urns){
    if(u.hp<=0||abs(u.y-floorY)>=30)continue
    const t=segHitT(px,py,a.x,a.y,u.x-10,u.y-20,u.x+10,u.y)
    if(t!==null&&t<bestT){bestT=t;bestHit={kind:'urn',obj:u}}
   }
   if(abs(floorY-232)<30){
    for(const g of this.graves){
     if(g.hp<=0)continue
     const t=segHitT(px,py,a.x,a.y,g.x-8,232-g.h,g.x+8,232)
     if(t!==null&&t<bestT){bestT=t;bestHit={kind:'grave',obj:g}}
    }
   }
   for(const pr of this.props){
    if(pr.hp<=0||abs(pr.y-floorY)>=30)continue
    const fy=pr.y-pr.offset
    if(segHitT(px,py,a.x,a.y,pr.x-pr.w*.5,fy-pr.h,pr.x+pr.w*.5,fy)!==null)this.damageProp(pr,1,signTo(a.vx))
   }
   if(this.room>=0){
    for(const obj of this.roomObjects){
     if(obj.kind!=='breakableWall'||obj.broken)continue
     const fy=obj.y-obj.offset
     const t=segHitT(px,py,a.x,a.y,obj.x-obj.w*.5,fy-obj.h,obj.x+obj.w*.5,fy)
     if(t!==null&&t<bestT){bestT=t;bestHit={kind:'wall',obj}}
    }
   }
   for(const e of this.enemies){
    if(e.hp<=0||(e.boss&&!e.awake)||abs(e.y-floorY)>40)continue
    const b=enemyBox(e)
    const t=segHitT(px,py,a.x,a.y,b.x0,b.y0,b.x1,b.y1)
    if(t!==null&&t<bestT){bestT=t;bestHit={kind:'enemy',obj:e}}
   }
   if(bestHit){
    a.life=0
    if(bestHit.kind==='urn'){
     this.detonateUrn(bestHit.obj)
    }else if(bestHit.kind==='grave'){
     const gr=bestHit.obj;gr.hp--
     this.emit('rubble',gr.x,222,gr.hp<=0?14:4,signTo(a.vx))
    }else if(bestHit.kind==='wall'){
     this.damageRoomWall(bestHit.obj,1,signTo(a.vx))
    }else{
     const e=bestHit.obj
     const sameParryAttack=e.act==='swing'&&!!e.attack?.parryable&&a.parryAttacks?.get(e)===e.attack
     if(this.parry(e)||sameParryAttack){
      if(e.type!=='rifle'&&!e.miniboss&&!e.onPlatform)e.offset=0;this.act(e,'kneel',e.boss?105:124);e.vx=0;e.poise=0
      if(this.hasRune('lullaby'))h.sp=min(stats(this.p).stamina,h.sp+30)
        if(this.rushStats)this.rushStats.parries++
      this.impact(8,e.x,e.y-32-e.offset,signTo(a.vx),false);this.emit('parry',e.x,e.y-28-e.offset);h.ifr=max(h.ifr,10)
     }else{
      this.hit(e,a.dmg,3,e.type==='cleric'?14:0,'pistol')
     }
    }
    continue
   }
   if(a.y>=floorY)a.life=0
  }
 }
 ordnance(){
  const h=this.h,hb=hunterBox(h)
  for(let a of this.darts){
   if(a.playerBullet)continue
   const px=a.x,py=a.y
   a.x+=a.vx;a.y+=a.vy;a.life--
   if(a.bomb){
    a.vy+=.239
    const hitUrn=this.urns.find(u=>u.hp>0&&abs(u.y-a.floor)<26&&abs(u.x-a.x)<16&&abs(u.y-10-a.y)<18)
    if(hitUrn){this.detonateUrn(hitUrn);a.life=0;continue}
    const direct=this.enemies.some(e=>{
     if(e.hp<=0||(e.boss&&!e.awake)||abs(e.y-a.floor)>30)return false
     const b=enemyBox(e)
     return a.x>=b.x0-5&&a.x<=b.x1+5&&a.y>=b.y0-5&&a.y<=b.y1+5
    })||(this.room>=0&&this.roomObjects.some(obj=>{
     if(obj.kind!=='breakableWall'||obj.broken)return false
     const fy=obj.y-obj.offset
     return a.x>=obj.x-obj.w*.5-6&&a.x<=obj.x+obj.w*.5+6&&a.y>=fy-obj.h-6&&a.y<=fy+6
    }))
    if(a.y>=a.floor||direct){
     this.fires.push({x:a.x,y:a.floor,life:162});a.life=0;this.emit('ignite',a.x,a.floor,6)
     for(const pr of this.props)if(pr.hp>0&&abs(pr.y-a.floor)<26&&abs(pr.x-a.x)<44)this.damageProp(pr,2,signTo(pr.x-a.x))
     if(this.room>=0){
      for(const obj of this.roomObjects){
       if(obj.kind==='breakableWall'&&!obj.broken&&abs(obj.x-a.x)<48&&abs((obj.y-obj.offset)-a.y)<obj.h+24){
        this.damageRoomWall(obj,2,signTo(obj.x-a.x))
       }
      }
     }
    }
   }else{
    const hitGrave=this.graves.find(g=>g.hp>0&&segHitsBox(px,py,a.x,a.y,g.x-7,232-g.h,g.x+7,232))
    if(hitGrave){hitGrave.hp--;a.life=0;this.emit('rubble',hitGrave.x,222,hitGrave.hp<=0?14:4,signTo(a.vx));continue}
    if(this.room>=0){
     const hitWall=this.roomObjects.find(obj=>obj.kind==='breakableWall'&&!obj.broken&&segHitsBox(px,py,a.x,a.y,obj.x-obj.w*.5,obj.y-obj.offset-obj.h,obj.x+obj.w*.5,obj.y-obj.offset))
     if(hitWall){a.life=0;continue}
    }
    if(a.y>=232){a.life=0;continue}
    if(h.act!=='dead'&&h.act!=='climb'&&segHitsBox(px,py,a.x,a.y,hb.x0,hb.y0,hb.x1,hb.y1)){
     const dashingInto=h.act==='step'&&!h.backstep&&h.vx*a.vx<0
     if(this.hurt(a.dmg,sign(a.vx),dashingInto)){a.life=0}
    }
   }
  }
  for(let f of this.fires){
   if(f.enemyFire){
    if(f.life%18===0&&h.act!=='dead'&&h.offset<14&&abs(h.y-f.y)<22&&abs(h.x-f.x)<22)
     this.hurt(f.dmg,signTo(h.x-f.x),false,22)
   }else if(f.life%27===0){
    for(let e of this.enemies)if(e.hp>0&&(!e.boss||e.awake)&&abs((e.y-e.offset)-f.y)<18&&abs(e.x-f.x)<41)
     this.hit(e,(f.life===162?34:7)*(isBeastType(e)?1.7:1),0,4,'fire')
   }
   f.life--
  }
  for(let w of this.waves){
   w.x+=w.vx;w.life--
   if(w.playerWave){
    for(const e of this.enemies){
     if(e.hp<=0||w.hitSet.has(e)||(e.boss&&!e.awake)||abs(e.y-w.y)>28||e.offset>24)continue
     if(abs(e.x-w.x)<22){
      w.hitSet.add(e)
      this.hit(e,w.dmg,5,46,'melee',.35,0,false)
     }
    }
    for(const u of this.urns)if(u.hp>0&&abs(u.y-w.y)<24&&abs(u.x-w.x)<18)this.detonateUrn(u)
    for(const pr of this.props)if(pr.hp>0&&abs(pr.y-w.y)<24&&pr.offset<20&&abs(pr.x-w.x)<20)this.damageProp(pr,2,w.dir)
    for(const g of this.graves)if(g.hp>0&&abs(g.x-w.x)<14){g.hp-=2;this.emit('rubble',g.x,222,16,w.dir)}
    if(this.room>=0){
     for(const obj of this.roomObjects){
      if(obj.kind==='breakableWall'&&!obj.broken&&obj.offset<20&&abs(obj.x-w.x)<20&&!w.hitSet.has(obj)){
       w.hitSet.add(obj);this.damageRoomWall(obj,2,w.dir)
      }
     }
    }
   }else if(!w.hit&&h.act!=='dead'&&h.act!=='climb'&&h.offset<15&&abs(h.y-w.y)<20&&abs(h.x-w.x)<15){
    if(this.hurt(w.dmg,w.dir,false,26,w.attacker||null))w.hit=true
   }
  }
  // Archbishop Malakor Phase 2 Crimson Light Pillars
  for(let pl of this.pillars){
   if(pl.warn>0){
    pl.warn--
    if(pl.warn===0)this.emit('slam',pl.x,pl.y,6,1)
   }else{
    pl.active--
    if(!pl.hit&&h.act!=='dead'&&abs(h.x-pl.x)<18&&abs(h.y-pl.y)<24){
     if(this.hurt(pl.dmg,signTo(h.x-pl.x),false,28))pl.hit=true
    }
   }
  }
  this.darts=this.darts.filter(a=>a.life>0)
  this.fires=this.fires.filter(f=>f.life>0)
  this.waves=this.waves.filter(w=>w.life>0)
  this.pillars=this.pillars.filter(p=>p.warn>0||p.active>0)
 }
 tick(input){
  this.clock++
  if(input.action){
   const life=this.h.act==='hurt'?max(8,this.h.span-this.h.age):8
   this.pending={name:input.action,life}
  }
  if(this.freeze>0){this.freeze--;return}
  this.time++
  if(!this.victory)this.p.playTicks=(this.p.playTicks|0)+1
  if(this.p.rush&&!this.victory&&this.h.act!=='dead'&&this.rushStats)this.rushStats.ticks++
  if(this.introTicks>0)this.introTicks--
  if(this.lightning>0)this.lightning--
  else if(this.room<0&&(this.boss?.phase===2||this.zone===3)&&this.time%340===190){this.lightning=16;this.emit('thunder',this.h.x,40)}
  if(this.message&&!--this.message.left)this.message=null
  if(this.dialogue&&!--this.dialogue.left)this.dialogue=null
  if(this.victory<0)return
  if(this.victory){
   for(let e of this.enemies)if(e.act==='dead'){e.age++;e.flash=0}
   this.advance(this.h);this.motion.update(this.h,this.time,false)
   if(!--this.victory){this.emit('win');this.victory=-1}return
  }
  this.player(input)
  this.stepPlayerBullets()
  const postX=this.h.x
  for(let e of this.enemies)this.enemy(e)
  if(this.h.act!=='dead'&&this.h.x!==postX&&this.motion.path.length)this.motion.path[0].x+=this.h.x-postX
  this.ordnance()
  if(this.room>=0)this.tickDistrict()
 }
}
