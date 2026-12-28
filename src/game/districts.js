// Optional interconnected district interiors (5 rooms indexed 0..4) for Sanguine Vesper.
//
// ============================================================================
// RENDERER / MAIN.JS INTEGRATION CONTRACT (World Coordinates)
// ============================================================================
// 1. Hunt runtime properties maintained by hunt.js:
//    - g.room          : integer, -1 = normal campaign, 0..4 = active interior room.
//    - g.roomPlatforms : Array<{ x0, x1, y, offset, kind }> (same schema as `platforms`).
//                        Empty [] when g.room === -1. All room floors use y = 232.
//    - g.roomObjects   : Array<{ kind, id, x, y, offset, label, ... }> in world coords
//                        where visual ground/anchor y is `obj.y - obj.offset` (y = 232).
//                        Empty [] when g.room === -1.
//    - g.waterDepth    : number (pixels of floodwater rising up from y = 232).
//                        0 outside Room 0 (Drowned Basilica).
//    - g.p.districts   : JSON-persistable object on campaign progress `g.p`.
//                        In main.js `sanitizeSave(raw)`, transfer via:
//                        `base.districts = sanitizeDistricts(raw.districts)`
//
// 2. Room bounds & doors:
//    - Every room reuses world x range [32..976] with ground y = 232.
//    - Exterior campaign entrances (F to enter when g.room === -1 && !g.boss && !g.p.rush):
//      DISTRICTS[i].enter = { x, y, offset: 0 }
//        0: Drowned Basilica    -> x = 489,  y = 232 (Central Alley)
//        1: Ossuary             -> x = 1580, y = 384 (Weeping Aqueduct)
//        2: Clockwork Monastery -> x = 1960, y = 232 (Great Iron Bridge Approach)
//        3: Garden of Martyrs   -> x = 3460, y = 232 (Oedon's Tombyard; exit gated by Cleric+Valen)
//        4: Observatory         -> x = 3660, y = 232 (Sanguine Nave; exit gated by Cleric+Valen)
//    - Interior doors (all present in g.roomObjects while g.room >= 0):
//        - kind: 'exitDoor' at x = 64,  y = 232, offset = 0  (exits to campaign; locked on 3 & 4 if bosses alive)
//        - kind: 'backDoor' at x = 116, y = 232, offset = 0  (rooms 1..4; returns to previous room if linked)
//        - kind: 'sideDoor' at x = 938, y = 232, offset = 0  (unlocked when room completed; room 4 loops to room 0)
//    - Events: Hunt emits `{ type: 'travel', ... }` AFTER mutating g.room, g.h, g.roomPlatforms,
//      g.roomObjects, g.waterDepth, and g.enemies so camera snaps cleanly.
//
// 3. g.roomObjects `kind` reference (every entry has { kind, id, x, y, offset, label }):
//    - 'exitDoor'      : { locked, gateBoss, targetX, targetY, roomName }
//    - 'backDoor'      : { locked, targetRoom, targetName }
//    - 'sideDoor'      : { locked, targetRoom, targetName, loop }
//    - 'water'         : { x0, x1, depth, maxDepth, highTide, drained }
//    - 'switch'        : { activated, variant: 'wheel' | 'lever' }
//    - 'breakableWall' : { w, h, hp, maxHp, broken, material: 'bone' | 'vine' }
//    - 'stash'         : { taken, echoes, paper }
//    - 'gear'          : { radius, angle, speed, stopped }
//    - 'blade'         : { pivotX, pivotY, tipX, tipY, length, angle, radius, active, dmg }
//                        (x === tipX, y === 232, offset === 232 - tipY updated every tick)
//    - 'flower'        : { hazard, state: 'bud'|'bloom'|'wilted'|'sacred', radius, bloomRatio, used }
//    - 'merchant'      : { revealed, selected, item, stock }
//    - 'starDial'      : { index, state, target, aligned, angle, phaseName }
//    - 'orrery'        : { states, targets, alignedCount, solved }
//    - 'relic'         : { relicId, name, desc, taken, locked, echoes }
// ============================================================================

const {abs,min,max,sin,cos,round,PI}=Math

export const ROOM_MIN_X=32
export const ROOM_MAX_X=976
export const ROOM_GROUND_Y=232
export const EXIT_X=64
export const BACK_X=116
export const SIDE_X=938

export const STAR_PHASES=['Nadir','Waxing','Zenith','Waning']
export const STAR_TARGET=2

export const RELICS={
 chalice:{
  id:'chalice',room:0,name:'Sunken Chalice',
  desc:'+1 Blood Vial cap & +12% vial healing',echoes:250
 },
 marrow:{
  id:'marrow',room:1,name:'Marrow Reliquary',
  desc:'+15% melee posture damage',echoes:300
 },
 escapement:{
  id:'escapement',room:2,name:'Brass Escapement',
  desc:'+15% stamina recovery speed',echoes:350
 },
 thornCrown:{
  id:'thornCrown',room:3,name:'Crown of Martyrs',
  desc:'+20% rally recovery & +20% bleed buildup',echoes:400
 },
 astrolabe:{
  id:'astrolabe',room:4,name:'Pale Astrolabe',
  desc:'+12% melee & pistol damage',echoes:600
 }
}

export const MERCHANT_STOCK=[
 {id:'tonic',name:'Apothecary’s Tonic',desc:'Permanently +12 max health',cost:400,unique:true},
 {id:'paper',name:'Fire Paper ×2',desc:'Ignite blade with hunter flame',cost:250,unique:false},
 {id:'bombs',name:'Molotov Urns ×2',desc:'Incendiary glass flasks',cost:200,unique:false},
 {id:'vials',name:'Blood Vials +2',desc:'Replenish crimson vials',cost:180,unique:false},
 {id:'bullets',name:'Quicksilver ×6',desc:'Silver-cast pistol rounds',cost:160,unique:false}
]

export const DISTRICTS=[
 {
  id:0,key:'basilica',name:'Drowned Basilica',subtitle:'Flooded Under-Nave',
  enter:{x:489,y:232,offset:0},
  nextRoom:1,prevRoom:-1,exitGate:[],
  requiresSwitch:'basilicaDrain',
  platforms:[
   {x0:155,x1:250,y:232,offset:36,kind:'stone'},
   {x0:290,x1:405,y:232,offset:54,kind:'catwalk'},
   {x0:445,x1:560,y:232,offset:38,kind:'stone'},
   {x0:595,x1:710,y:232,offset:72,kind:'catwalk'},
   {x0:730,x1:830,y:232,offset:38,kind:'stone'}
  ],
  enemies:[
   {type:'dog',x:350,offset:0,variant:'crawler',roomBounds:[145,720]},
   {type:'torch',x:505,offset:38,variant:'cantor',onPlatform:true,roomBounds:[455,550]},
   {type:'saw',x:865,offset:0,variant:null,roomBounds:[725,920]}
  ],
  relic:{id:'relic-chalice',relicId:'chalice',x:652,y:232,offset:72}
 },
 {
  id:1,key:'ossuary',name:'The Ossuary',subtitle:'Catacomb of Ash & Bone',
  enter:{x:1580,y:384,offset:0},
  nextRoom:2,prevRoom:0,exitGate:[],
  requiresSwitch:null,
  platforms:[
   {x0:165,x1:260,y:232,offset:34,kind:'stone'},
   {x0:280,x1:390,y:232,offset:68,kind:'catwalk'},
   {x0:415,x1:525,y:232,offset:36,kind:'stone'},
   {x0:425,x1:550,y:232,offset:100,kind:'stone'},
   {x0:575,x1:685,y:232,offset:68,kind:'catwalk'},
   {x0:730,x1:880,y:232,offset:68,kind:'stone'},
   {x0:735,x1:815,y:232,offset:34,kind:'wood'}
  ],
  enemies:[
   {type:'saw',x:345,offset:0,variant:'ambusher',roomBounds:[155,685]},
   {type:'rifle',x:490,offset:100,variant:null,onPlatform:true,roomBounds:[474,506]},
   {type:'fork',x:855,offset:0,variant:'knight',roomBounds:[732,920]}
  ],
  relic:{id:'relic-marrow',relicId:'marrow',x:845,y:232,offset:68}
 },
 {
  id:2,key:'monastery',name:'Clockwork Monastery',subtitle:'Pendulum Belfry',
  enter:{x:1960,y:232,offset:0},
  nextRoom:3,prevRoom:1,exitGate:[],
  requiresSwitch:'clockworkBrake',
  platforms:[
   {x0:175,x1:270,y:232,offset:36,kind:'catwalk'},
   {x0:295,x1:390,y:232,offset:72,kind:'catwalk'},
   {x0:430,x1:605,y:232,offset:104,kind:'catwalk'},
   {x0:635,x1:735,y:232,offset:72,kind:'catwalk'},
   {x0:755,x1:870,y:232,offset:38,kind:'stone'}
  ],
  enemies:[
   {type:'fork',x:325,offset:0,variant:null,roomBounds:[160,620]},
   {type:'dog',x:530,offset:44,variant:'gargoyle',roomBounds:[320,740]},
   {type:'troll',x:820,offset:0,variant:null,hpMult:.8,roomBounds:[670,920]}
  ],
  relic:{id:'relic-escapement',relicId:'escapement',x:815,y:232,offset:38}
 },
 {
  id:3,key:'garden',name:'Garden of Martyrs',subtitle:'Overgrown Conservatory',
  enter:{x:3460,y:232,offset:0},
  nextRoom:4,prevRoom:2,exitGate:['cleric','valen'],
  requiresSwitch:null,
  platforms:[
   {x0:130,x1:280,y:232,offset:70,kind:'stone'},
   {x0:295,x1:390,y:232,offset:36,kind:'wood'},
   {x0:405,x1:460,y:232,offset:38,kind:'wood'},
   {x0:470,x1:595,y:232,offset:70,kind:'catwalk'},
   {x0:660,x1:795,y:232,offset:40,kind:'stone'}
  ],
  enemies:[
   {type:'dog',x:380,offset:0,variant:null,roomBounds:[165,580]},
   {type:'torch',x:560,offset:0,variant:'cantor',roomBounds:[380,760]},
   {type:'saw',x:760,offset:0,variant:'ambusher',roomBounds:[580,920]}
  ],
  relic:{id:'relic-thornCrown',relicId:'thornCrown',x:735,y:232,offset:40}
 },
 {
  id:4,key:'observatory',name:'The Observatory',subtitle:'Vault of the Pale Stars',
  enter:{x:3660,y:232,offset:0},
  nextRoom:0,prevRoom:3,exitGate:['cleric','valen'],
  requiresSwitch:'observatoryAligned',
  platforms:[
   {x0:235,x1:350,y:232,offset:38,kind:'stone'},
   {x0:380,x1:450,y:232,offset:58,kind:'catwalk'},
   {x0:460,x1:575,y:232,offset:76,kind:'catwalk'},
   {x0:605,x1:675,y:232,offset:94,kind:'catwalk'},
   {x0:685,x1:795,y:232,offset:110,kind:'stone'},
   {x0:765,x1:830,y:232,offset:36,kind:'stone'},
   {x0:805,x1:895,y:232,offset:74,kind:'stone'}
  ],
  enemies:[
   {type:'dog',x:420,offset:44,variant:'gargoyle',roomBounds:[220,680]},
   {type:'fork',x:640,offset:0,variant:'knight',roomBounds:[360,880]},
   {type:'rifle',x:860,offset:74,variant:null,onPlatform:true,roomBounds:[844,876]}
  ],
  relic:{id:'relic-astrolabe',relicId:'astrolabe',x:850,y:232,offset:74}
 }
]

const VALID_WALLS=new Set(['ossuary-wall','garden-wall'])
const VALID_STASHES=new Set(['ossuary-stash'])

export function blankDistricts(){
 return {
  visited:[false,false,false,false,false],
  cleared:[false,false,false,false,false],
  links:[false,false,false,false,false],
  relics:[],
  walls:[],
  stashes:[],
  puzzles:{
   basilicaDrain:false,
   clockworkBrake:false,
   dials:[1,0,3],
   observatoryAligned:false
  },
  tonic:false,
  merchantIdx:0
 }
}

export function sanitizeDistricts(raw){
 const base=blankDistricts()
 if(!raw||typeof raw!=='object')return base
 for(const key of ['visited','cleared','links']){
  if(Array.isArray(raw[key]))base[key]=Array.from({length:5},(_,i)=>!!raw[key][i])
 }
 if(Array.isArray(raw.relics)){
  base.relics=[...new Set(raw.relics.filter(id=>typeof id==='string'&&Object.hasOwn(RELICS,id)))]
 }
 if(Array.isArray(raw.walls)){
  base.walls=[...new Set(raw.walls.filter(id=>typeof id==='string'&&VALID_WALLS.has(id)))]
 }
 if(Array.isArray(raw.stashes)){
  base.stashes=[...new Set(raw.stashes.filter(id=>typeof id==='string'&&VALID_STASHES.has(id)))]
 }
 const pz=raw.puzzles
 if(pz&&typeof pz==='object'){
  base.puzzles.basilicaDrain=!!pz.basilicaDrain
  base.puzzles.clockworkBrake=!!pz.clockworkBrake
  if(Array.isArray(pz.dials)&&pz.dials.length===3){
   base.puzzles.dials=pz.dials.map(v=>((v|0)%4+4)%4)
  }
  base.puzzles.observatoryAligned=!!pz.observatoryAligned||base.puzzles.dials.every(v=>v===STAR_TARGET)
 }
 base.tonic=!!raw.tonic
 const mi=raw.merchantIdx|0
 base.merchantIdx=((mi%MERCHANT_STOCK.length)+MERCHANT_STOCK.length)%MERCHANT_STOCK.length
 return base
}

export function hasRelic(p,relicId){
 return !!p?.districts?.relics?.includes(relicId)
}

export function exitGateBoss(p,roomIndex){
 const def=DISTRICTS[roomIndex]
 if(!def||!def.exitGate.length)return null
 for(const bossKey of def.exitGate){
  if(!p?.[bossKey])return bossKey
 }
 return null
}

export function canExitDistrict(p,roomIndex){
 return exitGateBoss(p,roomIndex)===null
}

export function bossDisplayName(bossKey){
 if(bossKey==='cleric')return 'the Antlered Cleric'
 if(bossKey==='valen')return 'Father Valen'
 if(bossKey==='malakor')return 'Archbishop Malakor'
 return 'the district guardian'
}

export function merchantItemAt(d){
 const idx=((d.merchantIdx|0)%MERCHANT_STOCK.length+MERCHANT_STOCK.length)%MERCHANT_STOCK.length
 return MERCHANT_STOCK[idx]
}

export function computeWaterDepth(roomIndex,roomTime,drained){
 if(roomIndex!==0)return 0
 if(drained)return 6
 // Smooth deterministic 420-tick (7s) tide cycle from 6px low tide to 44px high tide.
 const wave=.5-.5*cos(roomTime*2*PI/420)
 return round(6+wave*38)
}

export function buildRoomObjects(roomIndex,p,roomTime=0){
 const def=DISTRICTS[roomIndex]
 if(!def)return []
 const d=p.districts
 const objs=[]

 // 1. Exterior Exit Door at x = 64
 const gateBoss=exitGateBoss(p,roomIndex)
 objs.push({
  kind:'exitDoor',
  id:`exit-${roomIndex}`,
  x:EXIT_X,y:ROOM_GROUND_Y,offset:0,
  locked:gateBoss!==null,
  gateBoss,
  targetX:def.enter.x,
  targetY:def.enter.y,
  roomName:def.name,
  label:gateBoss?`Sealed — defeat ${bossDisplayName(gateBoss)}`:`Exit ${def.name}`
 })

 // 2. Return Door to previous room at x = 116 (rooms 1..4)
 if(def.prevRoom>=0){
  const prev=DISTRICTS[def.prevRoom]
  const open=!!(d.cleared[def.prevRoom]||d.links[def.prevRoom])
  objs.push({
   kind:'backDoor',
   id:`back-${roomIndex}`,
   x:BACK_X,y:ROOM_GROUND_Y,offset:0,
   locked:!open,
   targetRoom:def.prevRoom,
   targetName:prev.name,
   label:open?`Return to ${prev.name}`:`Sealed from ${prev.name}`
  })
 }

 // 3. Interconnected Side Door to next room at x = 938
 const next=DISTRICTS[def.nextRoom]
 const sideOpen=!!d.cleared[roomIndex]
 const loop=def.nextRoom===0
 objs.push({
  kind:'sideDoor',
  id:`side-${roomIndex}`,
  x:SIDE_X,y:ROOM_GROUND_Y,offset:0,
  locked:!sideOpen,
  targetRoom:def.nextRoom,
  targetName:next.name,
  loop,
  label:sideOpen
   ?(loop?`Circuit Passage · ${next.name}`:`Enter ${next.name}`)
   :`Locked — complete ${def.name}`
 })

 // 4. Room-specific interactables, hazards, hidden walls, merchant, puzzle pieces
 if(roomIndex===0){
  const drained=!!d.puzzles.basilicaDrain
  const depth=computeWaterDepth(0,roomTime,drained)
  objs.push({
   kind:'water',
   id:'basilica-tide',
   x:520,y:ROOM_GROUND_Y,offset:0,
   x0:135,x1:905,
   depth,maxDepth:44,
   highTide:depth>=30,
   drained,
   label:drained?'Drained Basin':'Rising Tide'
  })
  objs.push({
   kind:'switch',
   id:'basilica-sluice',
   x:780,y:ROOM_GROUND_Y,offset:38,
   activated:drained,
   variant:'wheel',
   label:drained?'Sluice Drained':'Turn Sluice Wheel'
  })
 }else if(roomIndex===1){
  const broken=d.walls.includes('ossuary-wall')
  objs.push({
   kind:'breakableWall',
   id:'ossuary-wall',
   x:710,y:ROOM_GROUND_Y,offset:0,
   w:22,h:64,hp:broken?0:3,maxHp:3,
   broken,material:'bone',
   label:broken?'Shattered Bone Wall':'Cracked Bone Wall'
  })
  const stashTaken=d.stashes.includes('ossuary-stash')
  objs.push({
   kind:'stash',
   id:'ossuary-stash',
   x:770,y:ROOM_GROUND_Y,offset:0,
   taken:stashTaken,echoes:450,paper:2,
   label:'Hidden Ossuary Cache (+450 Echoes · Fire Paper ×2)'
  })
 }else if(roomIndex===2){
  const stopped=!!d.puzzles.clockworkBrake
  for(const [id,x,offset,radius,speed,label] of [
   ['gear-1',280,48,34,.035,'Escapement Gear'],
   ['gear-2',520,68,42,-.028,'Mainspring Wheel'],
   ['gear-3',760,52,36,.032,'Belfry Cog']
  ]){
   objs.push({kind:'gear',id,x,y:ROOM_GROUND_Y,offset,radius,angle:0,speed,stopped,label})
  }
  for(const [id,pivotX,pivotY,length,maxAngle,freq,phase,label] of [
   ['blade-1',390,66,148,.72,.042,0,'Swinging Pendulum'],
   ['blade-2',655,66,144,.75,.048,PI,'Belfry Scythe']
  ]){
   const ang=stopped?0:sin(roomTime*freq+phase)*maxAngle
   const tipX=pivotX+sin(ang)*length
   const tipY=pivotY+cos(ang)*length
   objs.push({
    kind:'blade',id,
    x:tipX,y:ROOM_GROUND_Y,offset:ROOM_GROUND_Y-tipY,
    pivotX,pivotY,tipX,tipY,length,maxAngle,freq,phase,angle:ang,
    radius:16,active:!stopped,dmg:22,label
   })
  }
  objs.push({
   kind:'switch',
   id:'clockwork-brake',
   x:520,y:ROOM_GROUND_Y,offset:104,
   activated:stopped,
   variant:'lever',
   label:stopped?'Clockwork Halted':'Pull Clockwork Brake'
  })
 }else if(roomIndex===3){
  const wallBroken=d.walls.includes('garden-wall')
  objs.push({
   kind:'breakableWall',
   id:'garden-wall',
   x:232,y:ROOM_GROUND_Y,offset:70,
   w:20,h:48,hp:wallBroken?0:2,maxHp:2,
   broken:wallBroken,material:'vine',
   label:wallBroken?'Parted Thorn Trellis':'Overgrown Thorn Wall'
  })
  const curItem=merchantItemAt(d)
  objs.push({
   kind:'merchant',
   id:'garden-merchant',
   x:168,y:ROOM_GROUND_Y,offset:70,
   revealed:wallBroken,
   selected:d.merchantIdx,
   item:curItem,
   stock:MERCHANT_STOCK,
   label:`Veiled Apothecary · ${curItem.name} (${curItem.cost})`
  })
  for(const [id,x,phaseOffset] of [
   ['flower-1',275,0],['flower-2',455,90],['flower-3',625,180]
  ]){
   objs.push({
    kind:'flower',id,
    x,y:ROOM_GROUND_Y,offset:0,
    hazard:true,state:'bud',phaseOffset,
    wiltTimer:0,radius:20,dmg:12,bloomRatio:0,used:false,
    label:'Martyr Briar'
   })
  }
  objs.push({
   kind:'flower',id:'flower-lily',
   x:535,y:ROOM_GROUND_Y,offset:70,
   hazard:false,state:'sacred',phaseOffset:0,
   wiltTimer:0,radius:18,dmg:0,bloomRatio:1,used:false,
   label:'Inhale Pale Martyr Lily (+25 HP)'
  })
 }else if(roomIndex===4){
  const solved=!!d.puzzles.observatoryAligned
  const dials=d.puzzles.dials
  const alignedCount=dials.filter(v=>v===STAR_TARGET).length
  objs.push({
   kind:'orrery',
   id:'observatory-orrery',
   x:515,y:ROOM_GROUND_Y,offset:138,
   states:[...dials],targets:[STAR_TARGET,STAR_TARGET,STAR_TARGET],
   alignedCount,solved,
   label:solved?'Constellation Aligned':`Star Orrery (${alignedCount}/3)`
  })
  for(const [index,id,x,offset,name] of [
   [0,'star-dial-0',290,38,'Lunar Dial'],
   [1,'star-dial-1',515,76,'Solar Dial'],
   [2,'star-dial-2',740,110,'Astral Dial']
  ]){
   const state=dials[index]
   const aligned=state===STAR_TARGET
   objs.push({
    kind:'starDial',id,index,
    x,y:ROOM_GROUND_Y,offset,
    state,target:STAR_TARGET,aligned,
    angle:state*PI*.5,
    phaseName:STAR_PHASES[state],
    label:solved?`${name} · Aligned`:`${name} (${STAR_PHASES[state]} → ${STAR_PHASES[STAR_TARGET]})`
   })
  }
 }

 // 5. Room Relic
 const relSpec=def.relic,relData=RELICS[relSpec.relicId]
 const taken=d.relics.includes(relSpec.relicId)
 const locked=roomIndex===4&&!d.puzzles.observatoryAligned
 objs.push({
  kind:'relic',
  id:relSpec.id,
  relicId:relSpec.relicId,
  x:relSpec.x,y:relSpec.y,offset:relSpec.offset,
  name:relData.name,
  desc:relData.desc,
  echoes:relData.echoes,
  taken,
  locked,
  label:locked?`Sealed Relic — Align the Stars`:`Claim ${relData.name}`
 })

 return objs
}

export function syncRoomObjects(roomIndex,objs,p,roomTime){
 const def=DISTRICTS[roomIndex]
 if(!def)return 0
 const d=p.districts
 let waterDepth=0
 for(const obj of objs){
  if(obj.kind==='exitDoor'){
   const gateBoss=exitGateBoss(p,roomIndex)
   obj.locked=gateBoss!==null
   obj.gateBoss=gateBoss
   obj.label=gateBoss?`Sealed — defeat ${bossDisplayName(gateBoss)}`:`Exit ${def.name}`
  }else if(obj.kind==='backDoor'){
   const prev=DISTRICTS[obj.targetRoom]
   const open=!!(d.cleared[obj.targetRoom]||d.links[obj.targetRoom])
   obj.locked=!open
   obj.label=open?`Return to ${prev.name}`:`Sealed from ${prev.name}`
  }else if(obj.kind==='sideDoor'){
   const next=DISTRICTS[obj.targetRoom]
   const open=!!d.cleared[roomIndex]
   obj.locked=!open
   obj.label=open
    ?(obj.loop?`Circuit Passage · ${next.name}`:`Enter ${next.name}`)
    :`Locked — complete ${def.name}`
  }else if(obj.kind==='water'){
   obj.drained=!!d.puzzles.basilicaDrain
   obj.depth=computeWaterDepth(roomIndex,roomTime,obj.drained)
   obj.highTide=obj.depth>=30
   obj.label=obj.drained?'Drained Basin':'Rising Tide'
   waterDepth=obj.depth
  }else if(obj.kind==='switch'){
   if(obj.id==='basilica-sluice'){
    obj.activated=!!d.puzzles.basilicaDrain
    obj.label=obj.activated?'Sluice Drained':'Turn Sluice Wheel'
   }else if(obj.id==='clockwork-brake'){
    obj.activated=!!d.puzzles.clockworkBrake
    obj.label=obj.activated?'Clockwork Halted':'Pull Clockwork Brake'
   }
  }else if(obj.kind==='breakableWall'){
   obj.broken=d.walls.includes(obj.id)||obj.hp<=0
   if(obj.broken)obj.hp=0
  }else if(obj.kind==='stash'){
   obj.taken=d.stashes.includes(obj.id)
  }else if(obj.kind==='gear'){
   obj.stopped=!!d.puzzles.clockworkBrake
   if(!obj.stopped)obj.angle=(obj.angle+obj.speed)%(PI*2)
  }else if(obj.kind==='blade'){
   obj.active=!d.puzzles.clockworkBrake
   const ang=obj.active?sin(roomTime*obj.freq+obj.phase)*obj.maxAngle:0
   obj.angle=ang
   obj.tipX=obj.pivotX+sin(ang)*obj.length
   obj.tipY=obj.pivotY+cos(ang)*obj.length
   obj.x=obj.tipX
   obj.y=ROOM_GROUND_Y
   obj.offset=ROOM_GROUND_Y-obj.tipY
  }else if(obj.kind==='flower'&&obj.hazard){
   if(obj.wiltTimer>0){
    obj.wiltTimer--
    obj.state='wilted'
    obj.bloomRatio=0
   }else{
    // 240-tick cycle: 140 ticks bud, 100 ticks active crimson spore bloom
    const cyc=(roomTime+obj.phaseOffset)%240
    const blooming=cyc>=140
    obj.state=blooming?'bloom':'bud'
    obj.bloomRatio=blooming?sin(PI*(cyc-140)/100):0
   }
  }else if(obj.kind==='merchant'){
   obj.revealed=d.walls.includes('garden-wall')
   obj.selected=d.merchantIdx
   obj.item=merchantItemAt(d)
   const soldOut=obj.item.unique&&d.tonic
   obj.label=soldOut
    ?`Veiled Apothecary · ${obj.item.name} (Owned)`
    :`Buy ${obj.item.name} (${obj.item.cost} echoes)`
  }else if(obj.kind==='starDial'){
   const solved=!!d.puzzles.observatoryAligned
   const name=['Lunar','Solar','Astral'][obj.index]
   obj.state=d.puzzles.dials[obj.index]
   obj.aligned=obj.state===STAR_TARGET
   obj.angle=obj.state*PI*.5
   obj.phaseName=STAR_PHASES[obj.state]
   obj.label=solved?`${name} Dial · Aligned`:`Rotate ${name} Dial (${obj.phaseName})`
  }else if(obj.kind==='orrery'){
   obj.states=[...d.puzzles.dials]
   obj.alignedCount=obj.states.filter(v=>v===STAR_TARGET).length
   obj.solved=!!d.puzzles.observatoryAligned
   obj.label=obj.solved?'Constellation Aligned':`Star Orrery (${obj.alignedCount}/3)`
  }else if(obj.kind==='relic'){
   obj.taken=d.relics.includes(obj.relicId)
   obj.locked=roomIndex===4&&!d.puzzles.observatoryAligned
   obj.label=obj.locked?'Sealed Relic — Align the Stars':`Claim ${obj.name}`
  }
 }
 return waterDepth
}

export function isRoomObjectiveMet(roomIndex,p,enemies){
 const def=DISTRICTS[roomIndex]
 if(!def)return false
 const allDead=enemies.every(e=>e.hp<=0)
 if(!allDead)return false
 if(def.requiresSwitch&&!p.districts.puzzles[def.requiresSwitch])return false
 return true
}

export function findCampaignDoor(h){
 for(const def of DISTRICTS){
  const e=def.enter
  if(abs(h.x-e.x)<22&&abs(h.y-e.y)<15&&abs(h.offset-e.offset)<16){
   return {id:'districtEnter',room:def.id,district:def,label:`Enter ${def.name}`}
  }
 }
 return null
}

export function findRoomInteractable(h,roomObjects,p,duck=false){
 const near=(obj,rx=26)=>abs(h.x-obj.x)<rx&&abs(h.y-obj.y)<15&&abs(h.offset-obj.offset)<18
 // Priority: relics, stashes, switches, star dials, merchant, sacred flower, then doors
 for(const obj of roomObjects){
  if(obj.kind==='relic'&&!obj.taken&&near(obj,26)){
   return {id:'roomRelic',obj,label:obj.label}
  }
  if(obj.kind==='stash'&&!obj.taken&&near(obj,26)){
   return {id:'roomStash',obj,label:`Take ${obj.label}`}
  }
  if(obj.kind==='switch'&&!obj.activated&&near(obj,26)){
   return {id:'roomSwitch',obj,label:obj.label}
  }
  if(obj.kind==='starDial'&&!p.districts.puzzles.observatoryAligned&&near(obj,26)){
   return {id:'roomDial',obj,label:obj.label}
  }
  if(obj.kind==='merchant'&&near(obj,28)){
   if(!p.districts.walls.includes('garden-wall')&&h.x>220)continue
   const idx=p.districts.merchantIdx
   const nextItem=MERCHANT_STOCK[(idx+1)%MERCHANT_STOCK.length]
   if(duck){
    return {id:'merchantCycle',obj,label:`Next ware · ${nextItem.name} (${nextItem.cost})`}
   }
   return {id:'merchantBuy',obj,label:`${obj.label} · ↓+F next`}
  }
  if(obj.kind==='flower'&&!obj.hazard&&!obj.used&&near(obj,24)){
   return {id:'roomFlower',obj,label:obj.label}
  }
 }
 for(const obj of roomObjects){
  if(obj.kind==='exitDoor'&&near(obj,24)){
   return {id:'roomExit',obj,label:obj.label}
  }
  if(obj.kind==='backDoor'&&near(obj,22)){
   return {id:'roomBack',obj,label:obj.label}
  }
  if(obj.kind==='sideDoor'&&near(obj,26)){
   return {id:'roomSide',obj,label:obj.label}
  }
 }
 return null
}
