import {tactics,learn} from './game/tactics.js'
import {createGuestStorage,exportSaveCode,importSaveCode} from './game/storage.js'
import {createApp} from '../engine/app/app.js'
import {Interface} from './ui/interface.js'
import {fit,view} from './ui/display.js'
import {W,H,END,bake,bakeInterior,stack,lighting,clamp,lamps} from './world/city.js'
import {Stage} from './render/stage.js'
import {Hunt,blank,key} from './game/hunt.js'
import {pilot} from './game/pilot.js'
import {Cathedral} from './audio/audio.js'
import {CombatLab} from './game/lab.js'
import {LabOverlay} from './render/lab-overlay.js'
import {LabPanel} from './ui/lab-panel.js'

const node=!!globalThis.__PX_NODE_RUN__,canvas=document.getElementById('view')
const labMode=!node&&new URLSearchParams(location.search).get('lab')==='1'
const storage=createGuestStorage({disabled:node||labMode})
const load=(id)=>storage.loadJson(id)
const store=(id,data)=>storage.saveJson(id,data)
const defaultKeys={
 light:'KeyJ',heavy:'KeyL',jump:'KeyW',step:'Space',gun:'KeyU',
 morph:'KeyE',swap:'KeyV',heal:'KeyQ',bomb:'KeyR',sacrifice:'KeyC',
 paper:'KeyT',musicBox:'KeyG',use:'KeyF'
}
const savedOpts=load('vesper.settings')||{}
const options={
 sound:true,music:true,sfxVol:1,musicVol:1,padMode:false,
 reduced:!node&&matchMedia('(prefers-reduced-motion:reduce)').matches,
 ...savedOpts,
 keys:{...defaultKeys,...(savedOpts.keys||{})}
}
const audio=new Cathedral(options)
const priority=['step','jump','gun','light','heavy','morph','swap','wpn0','wpn1','wpn2','wpn3','wpn4','heal','sacrifice','bomb','paper','musicBox','use']
const input={
 preset:'menu',
 keys:{
  ArrowLeft:['left'],KeyA:['left'],ArrowRight:['right'],KeyD:['right'],
  ArrowUp:['up'],KeyW:['up'],ArrowDown:['down'],KeyS:['down'],
  Enter:['confirm'],NumpadEnter:['confirm'],KeyZ:['confirm'],
  Escape:['cancel','pause'],Backspace:['cancel']
 },
 extraActions:priority,
 padButtons:{
  0:['jump','confirm'],1:['step','cancel'],2:['light'],3:['heal'],
  4:['gun'],5:['morph'],6:['heavy'],7:['heavy'],8:['sacrifice'],
  9:['pause'],10:['use'],11:['swap'],
  12:['up'],13:['down'],14:['left'],15:['right']
 }
}
let ui,mode='title',title=true,game=null,stage,instance,back='title',controlsBack='settings',saveNotice=''
let pointer=null,keyQueue=[],rebinding=null,localSave=labMode?null:storage.loadSave(),demo=false,muted=false
let cachedStreet=null,cachedStreetDawn=null
let heavyHoldKeys=new Set(),heavyHoldMouse=false,retryTap=false
let lab=null,labOverlay=null,labPanel=null,labAccum=0,labLastRaf=0
const labPerf={dts:[],lastDt:0,meanDt:0,p95Dt:0,maxDt:0,drops25:0,drops33:0,samples:0}
const labInputLat={samples:[],lastMs:0,meanMs:0,maxMs:0}
let lastKeyDownMs=0
const recordLabDt=(dt)=>{
 if(!(dt>0)||dt>500)return
 labPerf.lastDt=dt;labPerf.samples++
 if(dt>25)labPerf.drops25++
 if(dt>33.333)labPerf.drops33++
 labPerf.dts.push(dt)
 if(labPerf.dts.length>240)labPerf.dts.shift()
 let sum=0,mx=0
 for(const v of labPerf.dts){sum+=v;if(v>mx)mx=v}
 const s=labPerf.dts.slice().sort((a,b)=>a-b)
 labPerf.meanDt=sum/labPerf.dts.length
 labPerf.p95Dt=s[Math.floor(0.95*(s.length-1))]||0
 labPerf.maxDt=mx
}
const resetLabPerf=()=>{
 labPerf.dts.length=0;labPerf.lastDt=0;labPerf.meanDt=0;labPerf.p95Dt=0;labPerf.maxDt=0
 labPerf.drops25=0;labPerf.drops33=0;labPerf.samples=0;labLastRaf=0
 labInputLat.samples.length=0;labInputLat.lastMs=0;labInputLat.meanMs=0;labInputLat.maxMs=0
}
const cam={x:0,y:0,shakeX:0,shakeY:0}
const report={events:{},zones:new Set(),phases:new Set()}

function resolveKeyAction(code){
 const k=options.keys
 for(const act of priority){if(k[act]===code)return act}
 const boundCodes=new Set(Object.values(k))
 if(!boundCodes.has(code)){
  if(code==='KeyX')return 'heavy'
  if(code==='ArrowUp')return 'jump'
  if(code==='ShiftLeft'||code==='ShiftRight'||code==='KeyK')return 'step'
  if(code==='Tab')return 'morph'
  if(code==='Digit1')return 'wpn0'
  if(code==='Digit2')return 'wpn1'
  if(/^Digit[567]$/.test(code))return 'wpn'+(+code[5]-3)
  if(code==='Digit3')return 'paper'
  if(code==='Digit4')return 'musicBox'
 }
 return null
}
function open(name,keep=false){
 mode=name;pointer=null;keyQueue.length=0;heavyHoldKeys.clear();heavyHoldMouse=false;retryTap=false
 if(name!=='controls')rebinding=null
 if(name!=='settings')saveNotice=''
 if(name!=='play'&&game)game.pending=null
 ui?.open(mode,game,localSave,title,keep,rebinding,saveNotice)
 if(!node&&name==='play')canvas.focus({preventScroll:true})
}
function onEvent(e){
 report.events[e.type]=(report.events[e.type]||0)+1
 if(e.type==='voiceNpc'&&game?.dialogue?.speaker==='Window of Central Alley'&&game.p.valen&&(game.p.musicBox||game.p.vow)){
  if(!game.p.vow&&!demo){game.dialogue=null;open('promise')}
  else game.dialogue.text=game.p.vow==='return'?'“Listen. It still knows his hands.”':'“I hear the tune through the wall.”'
 }
 if(e.type==='level'&&game?.room===3&&game.message?.title==='Apothecary’s Tonic'){
  game.say('Veiled Apothecary','“I planted a lily for each name the choir stole. Yours has yet to bloom.”','voiceNpc',195)
 }
 if(e.type==='win')open('win')
 else if(e.type==='dream')open('dream')
 else if(e.type==='travel')track(true)
 stage.react(e);audio.play(e.type,Number.isFinite(e.x)?(e.x-cam.x-W/2)/(W/2):0,e.n)
 if(e.type==='dmg'&&e.kind==='melee'&&!e.player)audio.play(['serration','steel','links','anvil','steel'][game.h.wpn])
 if(e.type==='shield')audio.play('anvil')
 if(e.type==='ambush')audio.play('wail')
 if(e.type==='scenery'&&e.broken)audio.play(e.kind==='candelabra'?'links':'splinter')
}
let street,loadedRoom=-1
function track(snap=false){
 const id=game.room??-1
 if(id!==loadedRoom){
  const world=id>=0?bakeInterior(id):street
  instance.setLayers(world)
  stage.solids=id>=0?null:street.mask
  for(const key of ['particles','stains','ghosts','fragments','floats','shots'])stage[key].length=0
  stage.travelFade=16;loadedRoom=id;snap=true
 }
 const h=game.h,b=game.boss
 // Dramatic Boss Intro Camera Pan toward the awakening boss!
 const introFocus=game.introTicks>0&&game.introBoss&&!options.reduced
 const look=h.d*(30+26*clamp(Math.abs(h.vx)/2.4))
 cam.look=snap||cam.look==null?look:cam.look+(look-cam.look)*.12
 const direction=cam.look
 const focusX=introFocus?(h.x*.32+game.introBoss.x*.68):h.x+(b?clamp((b.x-h.x)*.37,-88,88):direction)
 const limit=id>=0?1024:END
 const target=clamp(focusX-W*.5,0,limit-W)
 let tx=target,ty=clamp(h.y-232,0,144)
 tx=clamp(clamp(tx,h.x+view.cut+26-W,h.x-view.cut-26),0,limit-W)
 cam.x=snap||Math.abs(tx-cam.x)<.1?tx:cam.x+(tx-cam.x)*(introFocus?.08:.103)
 cam.y=snap||Math.abs(ty-cam.y)<.1?ty:cam.y+(ty-cam.y)*.142
}
function setup(app,home,p){
 stage?.dispose()
 title=home;pointer=null;keyQueue.length=0;heavyHoldKeys.clear();heavyHoldMouse=false
 app.input?.reset?.()
 report.events={};report.zones.clear();report.phases.clear()
 const dawn=!!(title&&localSave?.malakor||p?.cycle)
 const env=lighting(title)
 let world,solid
 if(!title&&cachedStreet&&cachedStreetDawn===dawn){
  world=cachedStreet;solid=cachedStreet.mask
 }else{
  world=bake(title,dawn)
  const map=world.buffers.surface
  solid=new Uint8Array(map.w*map.h)
  for(let i=0;i<solid.length;i++)solid[i]=+(map.albedo[i*4+3]>=128)
  if(!title){world.mask=solid;cachedStreet=world;cachedStreetDawn=dawn}
 }
 app.renderer.setEnvironment(env)
 street=title?null:world;loadedRoom=-1
 app.setLayers(world)
 Object.assign(cam,{x:0,y:0,shakeX:0,shakeY:0})
 if(!node)canvas.style.setProperty('--zoom','1')
 stage=new Stage(app,env,title,solid)
 if(!title){
  if(p&&!p.guestId)p.guestId=storage.guestId
  game=new Hunt(p,onEvent,saved=>{
   if(demo||labMode)return
   if(saved.rush){
    if(saved.bestRush&&localSave){localSave.bestRush=structuredClone(saved.bestRush);localSave=storage.saveHunt(localSave)||localSave}
    return
   }
   localSave=storage.saveHunt(saved)||structuredClone(saved)
  })
  if(!p.rush)game.save()
  track(true)
 }else game=null
 open(home?'title':'play')
}
function syncLabWorld(){
 game=lab.game
 for(const k of ['particles','stains','ghosts','fragments','floats','shots'])stage[k].length=0
 stage.travelFade=0
 track(true)
}
function stepLabInput(inp){
 if(inp.action&&lastKeyDownMs>0)lab.recordInputQueued(inp.action,lastKeyDownMs)
 const prevConsumed=lab.lastConsumed
 lab.tick(inp)
 labPanel?.syncWeapon()
 if(lab.lastConsumed&&lab.lastConsumed!==prevConsumed&&lab.lastConsumed.queuedMs>0){
  const ms=Math.max(0,lab.lastConsumed.consumedMs-lab.lastConsumed.queuedMs)
  labInputLat.lastMs=ms
  labInputLat.samples.push(ms)
  if(labInputLat.samples.length>120)labInputLat.samples.shift()
  let sum=0,mx=0
  for(const v of labInputLat.samples){sum+=v;if(v>mx)mx=v}
  labInputLat.meanMs=sum/labInputLat.samples.length
  labInputLat.maxMs=mx
  lastKeyDownMs=0
 }
 track()
 stage.tick(game,cam,options)
}
function setupLab(app){
 stage?.dispose();labOverlay?.dispose();labPanel?.dispose()
 title=false;demo=false;pointer=null;keyQueue.length=0;heavyHoldKeys.clear();heavyHoldMouse=false
 app.input?.reset?.()
 report.events={};report.zones.clear();report.phases.clear()
 const env=lighting(false),world=bake(false,false)
 app.renderer.setEnvironment(env)
 const map=world.buffers.surface
 const solid=new Uint8Array(map.w*map.h)
 for(let i=0;i<solid.length;i++)solid[i]=+(map.albedo[i*4+3]>=128)
 street=world;street.mask=solid;loadedRoom=-1
 app.setLayers(world)
 Object.assign(cam,{x:0,y:0,shakeX:0,shakeY:0})
 canvas.style.setProperty('--zoom','1')
 stage=new Stage(app,env,false,solid)
 const params=new URLSearchParams(location.search)
 lab=new CombatLab({
  actorId:params.get('actor')||'torch',
  attackId:params.get('attack')||undefined,
  distance:params.has('dist')?Number(params.get('dist')):undefined,
  wpn:params.has('wpn')?Number(params.get('wpn')):0,
  ext:params.get('ext')==='1',
  notify:onEvent
 })
 game=lab.game
 resetLabPerf();track(true)
 const stageEl=document.getElementById('stage')
 labOverlay=new LabOverlay(stageEl)
 labPanel=new LabPanel(stageEl,lab,{
  onWorldSync:syncLabWorld,
  stepOnce:()=>{stepLabInput({x:0,y:0,action:null,holdHeavy:false})},
  setOverlay:(v)=>{lab.showOverlay=v;labOverlay.visible=v}
 })
 open('play')
 globalThis.__svLab={
  get lab(){return lab},
  snapshot:()=>lab.snapshot(),
  perf:()=>({...labPerf,inputLatency:{...labInputLat}}),
  resetPerf:resetLabPerf,
  selectActor:(id,atk=null,resetDist=true)=>{lab.selectActor(id,atk,resetDist);syncLabWorld();labPanel.sync()},
  selectAttack:(id,trigger=true,resetDist=false)=>{lab.selectAttack(id,trigger,resetDist);syncLabWorld();labPanel.sync()},
  setDistance:(d)=>{lab.setDistance(d);syncLabWorld();labPanel.sync()},
  setWeapon:(w,ext=false)=>{lab.setWeapon(w,ext);labPanel.sync()},
  setPaused:(v)=>{lab.paused=!!v;labPanel.sync()},
  setTimeScale:(v)=>{lab.timeScale=Number(v)||1;labPanel.sync()},
  setOverlay:(v)=>{lab.showOverlay=!!v;labOverlay.visible=!!v;labPanel.sync()},
  setPanelCollapsed:(v)=>labPanel.collapse(!!v),
  setInfHp:(p,e)=>{lab.infPlayerHp=!!p;lab.infEnemyHp=!!e;labPanel.sync()},
  repeat:()=>{lab.reset(true);syncLabWorld();labPanel.sync()},
  reset:(trigger=false)=>{lab.reset(trigger);syncLabWorld();labPanel.sync()},
  step:(n=1,inp={x:0,y:0,action:null,holdHeavy:false})=>{
   for(let i=0;i<n;i++)stepLabInput(i===0?inp:{x:inp.x||0,y:inp.y||0,action:null,holdHeavy:!!inp.holdHeavy})
   labPanel.sync()
  },
  runScenario:(id,opts)=>lab.runScenario(id,opts)
 }
}
function change(home,p){
 mode='loading'
 let cover=document.getElementById('loading')
 if(cover)cover.hidden=false
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  try{setup(instance,home,p)}
  finally{if(cover)cover.hidden=true}
 }))
}
function stepVolume(v){
 const steps=[0,.25,.5,.75,1]
 const cur=steps.findIndex(s=>Math.abs(s-(v??1))<.05)
 return steps[(cur+1)%steps.length]
}
function startNewHunt(){
 demo=false
 const fresh=blank()
 fresh.guestId=storage.guestId
 if(localSave?.bestRush)fresh.bestRush=structuredClone(localSave.bestRush)
 change(false,fresh)
}
function command(id){
 if(mode==='loading')return
 if(id==='tick'){audio.play('tick');return}
 if(id==='back'&&mode==='title')return
 audio.play('select')
 if(id?.startsWith('rebind:')){
  rebinding=id.slice(7);open('controls',true);return
 }
 if(mode==='training'&&id?.startsWith('study:')){
  const [,weapon,branch]=id.split(':')
  learn(game,+weapon,+branch);open('training',true);return
 }
 if(mode==='workshop'&&id?.startsWith('wear:')){game.equipArmor(id.slice(5));open('workshop',true);return}
 if(mode==='workshop'&&id?.startsWith('forge:')){game.forgeWeapon(+id.slice(6));open('workshop',true);return}
 if(id?.startsWith('rune:')){
  game?.toggleRune(id.slice(5));open('dream',true);return
 }
 switch(id){
  case 'begin':
   if(localSave&&!demo){back=mode;open('confirmBegin');break}
   startNewHunt();break
  case 'confirmNewHunt':startNewHunt();break
  case 'continue':demo=false;change(false,structuredClone(localSave||blank()));break
  case 'exportSave':{
   const src=(!title&&game&&!game.p.rush)?game.p:localSave
   if(!src){saveNotice='No saved hunt to export yet.';open('settings',true);break}
   const code=exportSaveCode(src)
   if(navigator.clipboard?.writeText){
    navigator.clipboard.writeText(code).then(()=>{saveNotice='Save code copied to clipboard.';if(mode==='settings')open('settings',true)})
     .catch(()=>{window.prompt('Copy your guest save code:',code);saveNotice='Save code ready.';open('settings',true)})
   }else{
    window.prompt('Copy your guest save code:',code);saveNotice='Save code ready.';open('settings',true)
   }
   break
  }
  case 'importSave':{
   const raw=window.prompt('Paste a guest save code (SV1....):')
   if(raw===null)break
   const res=importSaveCode(raw,storage.guestId)
   if(!res.ok){saveNotice='Import failed: '+res.error;open('settings',true);break}
   localSave=storage.saveHunt(res.save)||res.save
   saveNotice='Guest save imported. Select Continue or resume to play.'
   if(!title)change(false,structuredClone(localSave))
   else open('settings',true)
   break
  }
  case 'training':open('training');break
  case 'workshop':open('workshop');break
  case 'relics':case 'moves':case 'chart':case 'ledger':case 'memory':case 'satchel':open(id);break
  case 'return':case 'keep':
   game.p.vow=id
   if(id==='return'){game.p.musicBox=false;game.p.echoes+=800;game.banner('The winding key','+800 echoes')}
   else game.banner('A promise kept','Carry the tune into the Nave')
   game.save();open('play');break
  case 'guide':case 'settings':back=mode;open(id);break
  case 'controls':controlsBack=mode;rebinding=null;open('controls');break
  case 'resetKeys':
   options.keys={...defaultKeys};store('vesper.settings',options);open('controls',true);break
  case 'full':
   if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
   else document.documentElement.requestFullscreen?.().catch(()=>{})
   break
  case 'music':case 'mute':case 'motion':{
   const k=id==='mute'?'sound':id==='motion'?'reduced':'music'
   options[k]=!options[k];audio.set();store('vesper.settings',options);open(mode,true);break
  }
  case 'sfxVol':case 'musicVol':{
   options[id]=stepVolume(options[id]);audio.set();store('vesper.settings',options);open(mode,true);break
  }
  case 'back':
   if(['moves','chart','ledger','memory','satchel'].includes(mode))open('pause')
   else if(mode==='relics')open('chart')
   else if(mode==='training')open('workshop')
   else if(mode==='workshop')open('dream')
   else if(mode==='promise')open('play')
   else if(mode==='controls'){rebinding=null;open(controlsBack)}
   else if(mode==='guide'||mode==='settings'||mode==='confirmBegin')open(back)
   else if(mode==='pause'||mode==='dream')open('play')
   else if(mode==='win'){if(!title)change(true);else open('title')}
   break
  case 'victory':open('win');break
  case 'title':
   if(!title){if(game&&!game.p.rush)game.save();change(true)}
   else open('title')
   break
  case 'play':open('play');break
  case 'warp0':case 'warp1':case 'warp2':
   if(game?.warp(+id[4])){track(true);open('play')}
   break
   case 'ng':case 'rush':{
   demo=false
   const p=blank((localSave?.cycle||0)+(id==='ng'?1:0),id==='rush')
   p.guestId=storage.guestId
   if(localSave){
    for(const prop of ['armor','armors','forge','kills','training','clearedAt','bestRush'])if(localSave[prop]!=null)p[prop]=structuredClone(localSave[prop])
    p.playTicks=localSave.playTicks||0;p.deaths=localSave.deaths||0
    p.levels=[...localSave.levels];p.wpn=localSave.wpn||0;p.ext=!!localSave.ext
    p.runes=[...(localSave.runes||[])];p.equipped=[...(localSave.equipped||[])]
    p.musicBox=!!localSave.musicBox
    p.loot=(localSave.loot||[]).filter(id=>id.startsWith('trial-'))
   }
   if(id==='ng')p.echoes=localSave?.echoes||0
   change(false,p);break
  }
  default:
   if(id?.startsWith('stat')){
    let ok=game.level(+id[4]);open('dream',true)
    if(!ok)document.getElementById('description').textContent='Need '+(game.price-game.p.echoes)+' more echoes'
   }
 }
}
function nextAction(I){
 const cand=[]
 if(pointer)cand.push(pointer)
 if(keyQueue.length)cand.push(...keyQueue)
 for(const a of priority)if(I.pressed(a))cand.push(a)
 pointer=null;keyQueue.length=0
 if(!cand.length)return null
 for(const p of priority){
  if(!cand.includes(p))continue
  if(p==='jump'&&game&&(game.h.act==='climb'||(game.h.y===384&&game.interactable()?.id==='ladder'&&I.axisY()<0)))continue
  return p
 }
 return null
}
function level(app){
 instance=app;demo=app.param('demo',false);muted=app.param('mute',false)
 return {camera:cam,
  enter(){if(labMode)setupLab(app);else setup(app,!node&&!demo&&!app.param('play',false),blank())},
  exit(){stage?.dispose();labOverlay?.dispose();labPanel?.dispose()},
  update(dt){
   if(mode==='loading')return
   const I=app.input
   if(!node&&typeof navigator!=='undefined'&&navigator.getGamepads){
    const pads=navigator.getGamepads()
    for(let pi=0;pi<pads.length;pi++){
     const gp=pads[pi];if(!gp)continue
     if(gp.buttons.some(b=>b.pressed)||gp.axes.some(a=>Math.abs(a)>.35)){options.padMode=true;break}
    }
   }
   if(labMode&&lab){
    if(I.pressed('pause')){lab.paused=!lab.paused;labPanel?.sync();return}
    if(lab.paused)return
    labAccum+=lab.timeScale
    if(labAccum<1)return
    labAccum-=1
    const holdHeavy=heavyHoldKeys.size>0||heavyHoldMouse||I.held?.('heavy')
    const inp={x:Math.sign(I.axisX()),y:Math.sign(I.axisY()),action:nextAction(I),holdHeavy,retry:false}
    audio.space(game.room??-1)
    stepLabInput(inp)
    if(!muted&&!node)audio.sync(game.boss?.phase||0,game.zone===1||game.zone===4,game.boss?.type||null,false)
    return
   }
   if(mode!=='play'){
    ui?.key(I,mode)
    if(title)stage.tick(null,cam,options)
    if(!muted&&!node)audio.sync(0,false,null,mode!=='title')
    return
   }
   if(I.pressed('pause')){open('pause');return}
   const holdHeavy=heavyHoldKeys.size>0||heavyHoldMouse||I.held?.('heavy')
   const retry=retryTap||I.pressed('confirm')||I.pressed('step')
   retryTap=false
   const inp=demo?pilot(game):{x:Math.sign(I.axisX()),y:Math.sign(I.axisY()),action:nextAction(I),holdHeavy,retry}
   audio.space(game.room??-1)
   tactics(game);game.tick(inp);track()
   if(!demo&&!labMode&&!game.p.rush&&game.time>0&&game.time%900===0)game.save()
   if(!muted&&!node&&!game.boss&&game.time!==stage.lastAmbience){
    stage.lastAmbience=game.time
    if(game.room===0&&game.time%166===21)audio.play('undertow')
    if(game.room===2&&!game.p.districts?.puzzles?.clockworkBrake&&game.time%42===0)audio.play('gearClick',game.time%84?.46:-.46)
    if(!game.p.cleric&&game.time%1320===385)audio.play('votive')
    if(game.time%1850===831&&game.zone<3)audio.play('wail')
   }
   if(game.boss)report.phases.add(game.boss.type+game.boss.phase)
   report.zones.add(game.zone)
   stage.tick(game,cam,options)
   if(!muted&&!node)audio.sync(game.boss?.phase||0,game.room>=0||game.zone===1||game.zone===4,game.boss?.type||null,false)
  },
  render(r){
   if(labMode&&lab){
    const now=performance.now()
    if(labLastRaf>0)recordLabDt(now-labLastRaf)
    labLastRaf=now
   }
   stage.scene(r,game,r.camera,options)
   if(node)return
   if(labMode&&lab&&labOverlay)labOverlay.draw(lab.snapshot(),cam,labPerf)
   const h=game?.h
   const beat=!options.reduced&&h?.act==='execute'?h.age:0
   const push=clamp(Math.min(beat/18,(54-beat)/21))
   const arrival=options.reduced||!game?0:Math.sin(Math.PI*game.introTicks/54)
   const zoom=(h?.target?.boss ? .20 : .29)*push*push*(3-2*push)+.055*arrival
   if(zoom||canvas.style.getPropertyValue('--zoom')!=='1'){
    canvas.style.setProperty('--zoom',1+zoom)
    if(!title)canvas.style.setProperty('--focus',((h.x+h.d*9-cam.x)/W*100)+'% '+((h.y-h.offset-30-cam.y)/H*100)+'%')
   }
   if(!title&&mode==='play'&&app.hud!==false)ui.hud(game)
  },
  boxes(){
   if(title)return [{name:'hunter',x:310,y:93,w:188,h:134,state:'watch'}]
   let boxes=[]
   for(let e of [game.h,...game.enemies]){
    if(!e.hp||e.x<cam.x-30||e.x>cam.x+W+30)continue
    let h=e.type==='cleric'?142:e.type==='malakor'?122:e.type==='valen'&&e.phase===2?95:e.type==='dog'?28:e.type==='troll'?68:50,w=e.boss?h*.72:e.type==='dog'?43:25
    boxes.push({name:e===game.h?'hero':e.type+e.home,state:e.act,role:e===game.h?'hero':'enemy',x:e.x-w/2,y:e.y-h-e.offset,w,h})
   }
   for(const [x,y,kind] of lamps)if(x>=cam.x&&x<=cam.x+W&&y>=cam.y&&y<cam.y+H)
     boxes.push({name:(kind||'gas')+x,x:x-9,y:y-15,w:18,h:30})
   return boxes
  },
  inspect(){
   const h=game?.h
   return {mode,x:h?.x||382,y:h?.y||224,offset:h?.offset||0,crouch:!!h?.crouch,vx:h?.vx||0,camX:cam.x,state:h?.act||'watch',hp:h?.hp,zone:game?.zone,boss:game?.boss?.type,phase:game?.boss?.phase,
    dialogue:game?.dialogue?.text||null,fireBuff:h?.fireBuff||0,bloodSoak:h?.bloodSoak||0,
    events:report.events,zones:[...report.zones],phases:[...report.phases],done:mode==='win',gate:game?.p.lever,clock:game?.clock,action:h?.attack,resources:[game?.vials,game?.bullets,game?.bloodBullets,game?.bombs,game?.papers],form:h?.ext,stamina:h?.sp,echoes:game?.p.echoes,levels:game?.p.levels,
    effects:stage.particles.length,shake:[cam.shakeX,cam.shakeY],life:stage.life.stats}
  }
 }
}
if(!node){
 fit();window.addEventListener('resize',fit)
 document.addEventListener('fullscreenchange',()=>{fit();if(mode==='settings')open(mode,true)})
 window.addEventListener('keydown',e=>{
  options.padMode=false
  if(labMode && labPanel?.el.contains(e.target)){
   if(e.code==='Escape'){e.target.blur();canvas.focus();e.stopImmediatePropagation();return}
   if(e.code==='Tab'||e.code==='Space'||e.code==='Enter'||e.key.startsWith('Arrow')){
    e.stopImmediatePropagation();return
   }
  }
  if(labMode&&e.code==='F2'&&labPanel){
   e.preventDefault();e.stopImmediatePropagation()
   labPanel.collapse(false)
   labPanel.el.querySelector('select').focus()
   return
  }
  if(e.code==='Tab'||e.code==='Space'||e.key.startsWith('Arrow'))e.preventDefault()
  if(!muted)audio.unlock()
  if(rebinding&&mode==='controls'){
   e.preventDefault();e.stopImmediatePropagation()
   if(e.code==='Escape'){rebinding=null;open('controls',true);return}
   if(e.code==='KeyA'||e.code==='KeyD'||e.code==='KeyS'||e.code==='ArrowLeft'||e.code==='ArrowRight'||e.code==='ArrowDown')return
   for(const [k,v] of Object.entries(options.keys))if(v===e.code&&k!==rebinding)options.keys[k]=options.keys[rebinding]
   options.keys[rebinding]=e.code;rebinding=null
   store('vesper.settings',options);open('controls',true);return
  }
  if(mode==='play'&&!e.repeat){
   if(labMode&&lab?.paused)return
   if(labMode)lastKeyDownMs=performance.now()
   if(game?.h?.act==='dead'&&(e.code==='Enter'||e.code==='Space')){retryTap=true;return}
   const act=resolveKeyAction(e.code)
   if(act==='heavy')heavyHoldKeys.add(e.code)
   if(act)keyQueue.push(act)
  }
 },true)
 window.addEventListener('keyup',e=>{heavyHoldKeys.delete(e.code)})
 window.addEventListener('pointerdown',()=>{options.padMode=false;if(!muted)audio.unlock()})
 canvas.addEventListener('pointerdown',e=>{
  if(mode!=='play')return
  if(game?.h?.act==='dead'){retryTap=true;return}
  let act=null
  if(e.button===0)act=e.shiftKey?'heavy':'light'
  else if(e.button===1||e.button===3)act='heavy'
  else if(e.button===2)act='gun'
  else if(e.button===4)act='morph'
  if(!act)return
  if(act==='heavy')heavyHoldMouse=true
  pointer=act;e.preventDefault()
 })
 window.addEventListener('pointerup',()=>{heavyHoldMouse=false})
 canvas.addEventListener('contextmenu',e=>e.preventDefault())
 const persistNow=()=>{if(!title&&!demo&&!labMode&&game&&!game.p.rush)game.save()}
 window.addEventListener('pagehide',persistNow)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)persistNow()})
 window.addEventListener('blur',()=>{heavyHoldKeys.clear();heavyHoldMouse=false;persistNow();if(mode==='play'&&!demo&&!labMode)open('pause')})
 ui=new Interface(command,options)
 storage.hydrateFromBackup().then(restored=>{
  if(!restored)return
  if(!localSave||(restored.updatedAt||0)>(localSave.updatedAt||0)){
   localSave=restored
   if(title&&mode==='title')open('title',true)
  }
 })
}
const app=await createApp({canvas,width:W,height:H,seed:1871,scenes:{level},initial:'level',input,rendererOptions:{depth:stack.depth,quality:'med',subpixel:false}})
if(!node){
 app.renderer.setAutoQuality(true)
 globalThis.__px.life=()=>stage.life.stats
 document.getElementById('loading').hidden=true
}
app.start()
