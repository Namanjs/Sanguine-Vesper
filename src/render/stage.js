import {entrances,sanctuary,flood} from '../world/interiors.js'
import {regalia,remains,haunt,furnishings,windlass,fragment} from './vestments.js'
import {createWind} from '../../engine/live/core.js'
import {createLife} from '../../engine/live/life.js'
import {createLamp} from '../../engine/live/lamps.js'
import {createBlades} from '../../engine/live/foliage.js'
import {createCritters} from '../../engine/live/critters.js'
import {createCollider} from '../../engine/fxkit/collide.js'
import {bridgeLife} from '../../engine/live/bridge.js'
import {hash2,makeRng} from '../../engine/core/rng.js'
import {makeStyle,liveStyle} from '../../engine/gfx/batch.js'
import {human,beast,captureHunterGhost,drawHunterGhost,resetHunterGhosts} from './figures.js'
import {EnemyMotion} from '../animation/enemy-motion.js'
import {BossMotion} from '../animation/boss-motion.js'
import {W,H,END,HEIGHT,clamp,lamps,stack} from '../world/city.js'
import {platforms,shrines,shortcuts} from '../game/hunt.js'
const {abs,sin,cos,round,max,min,PI}=Math
const glow=[1,.35,.083],scarlet=[1,.024,.019],ice=[.44,.63,1]
const spray=[0x520d21,0x7d0e22,0xb10c22,0xe0142c,0xa30416]
const sparks=[0xffda75,0xffe9be,0xfa8e39,0xff631a]
const ash=[0x393342,0x8b8080,0xc9bba0]
const dustCols=[0x82777a,0x7e8299,0xbb9883]
const swath={cell:[52,10],levels:3,dither:0,grain:.78,edge:.93,seed:18}
const smoke={cell:[14,16],levels:3,grain:.71,edge:.63,seed:25}
const cover={cell:[67,9],levels:4,dither:0,grain:.84,edge:.78,seed:3}
const MIRROR_STYLE={row:2,jitter:2,stretch:3.6,gap:.38,src:[.3,.49],seed:18}
const SIDES=[-1,1],VOTIVE_DY=[3,7,36,40],NAVE_BEAMS=[3760,4052,4344],NAVE_CENSERS=[3825,4052,4278],GATES_X=[210,1880]

const S_FIRE=makeStyle({z:.444,occ:0,outline:null,shade:'flat',emis:95})
const S_EMIS0=makeStyle({emis:0})
const S_GRAVE=makeStyle({z:.446,occ:0,outline:null,shade:'bevel',emis:0})
const S_FLAT=makeStyle({shade:'flat'})
const S_URN=makeStyle({z:.442,occ:0,outline:null,shade:'bevel',emis:0})
const S_EMIS85=makeStyle({emis:85})
const S_PLAT=makeStyle({z:.458,occ:0,outline:null,shade:'bevel',emis:0})
const S_VOTIVE=makeStyle({z:.457,occ:0,outline:null,shade:'bevel',emis:0})
const S_EMIS185=makeStyle({emis:185})
const S_EMIS170=makeStyle({emis:170})
const S_EMIS32=makeStyle({emis:32})
const S_GATE=makeStyle({z:.445,occ:0,emis:0,shade:'bevel'})
const S_EMIS65=makeStyle({emis:65})
const S_BIRD=makeStyle({z:.85,occ:0,emis:0,shade:'flat',outline:null})
const S_CENSER=makeStyle({z:.438,occ:0,emis:0,shade:'flat'})
const S_EMIS95=makeStyle({emis:95})
const S_UNLIT_LANTERN=makeStyle({z:.439,shade:'bevel',occ:0,emis:0})
const S_BOMB=makeStyle({z:.328,shade:'round',occ:0})
const STY_TRAIL=liveStyle({z:.36,occ:0,emis:0,outline:null,shade:'flat'})
const STY_WAVE=liveStyle({z:.345,occ:0,emis:75,shade:'flat',outline:null})

const FX_ALPHA_44={blend:'alpha',z:.44}
const FX_ALPHA_34={blend:'alpha',z:.34}
const FX_ADD_338={blend:'add',z:.338}
const FX_ALPHA_0={blend:'alpha',z:0}
const FX_AIR_95={blend:'alpha',lit:false,z:.95,air:true}
const FX_Z608={z:.608}
const FX_Z426={z:.426}
const FX_Z0_NOAIR={z:0,air:false}
const FX_ADD_445={blend:'add',z:.445}
const FX_Z44={z:.44}
const FX_Z0={z:0}
const FX_Z451={z:.451}
const FX_ADD_42={blend:'add',z:.42}
const FX_ADD_424={blend:'add',z:.424}
const FX_ADD_38={blend:'add',z:.38}
const FX_ALPHA_42={z:.42,blend:'alpha'}
const FX_ADD_39={blend:'add',z:.39}
const FX_ADD_33={blend:'add',z:.33}
const FX_ADD_34={blend:'add',z:.34}
const FX_Z414={z:.414}
const FX_ADD_356={blend:'add',z:.356}
const FX_ADD_389={blend:'add',z:.389}
const FX_ALPHA_355={blend:'alpha',z:.355}
const FX_ADD_35={blend:'add',z:.35}
const FX_ADD_348={blend:'add',z:.348}
const FX_ADD_342={blend:'add',z:.342}
const FX_ADD={blend:'add'}
const FX_ALPHA={blend:'alpha'}
const FX_PARRY={blend:'add',gain:1.64}
const FX_UNPARRY={blend:'add',gain:1.5}
const FX_ALPHA_G1={blend:'alpha',gain:1}
const FX_ALPHA_24={z:.24,blend:'alpha'}
const FX_AIR_0={air:true,z:0,blend:'alpha'}
const FX_ADD_AIR={blend:'add',gain:1.25,air:true}
const FX_ADD_AIR_0={blend:'add',air:true,z:0}
const FX_END={blend:'alpha',gain:1,air:false}

const TREMOR_EV=new Set(['blood','parry','crunch','slam','wound','burst','enemyShot','shot','break','shockwave','hemorrhage','deflect','block','armorTrade','thunder'])
const SPARK_EV=new Set(['shing','parry','ignite','spark','level','kill','deflect','block','armorTrade','chargeReady','musicBox'])
const SHOT_EV=new Set(['chant','resist','stagger','parry','crunch','enemyShot','shot','slam','unparryable','aim','deflect','block','hemorrhage','chargeReady','musicBox'])
const CLAW_KEYS=new Set(['dog','crawler','gargoyle','cleric','valen'])

function compact(arr,fn,ctx){
 let w=0
 for(let i=0,n=arr.length;i<n;i++){
  const v=arr[i]
  if(fn(v,ctx))arr[w++]=v
 }
 arr.length=w
}
const keepGhost=a=>--a.fade>0
const keepShot=(a,t)=>t-a.start<15
const keepFrag=p=>p.age<104
const keepFloat=fl=>fl.age<fl.life
const keepPart=p=>p.age<p.life

const BT_X=new Float32Array(64),BT_Y=new Float32Array(64),BT_DX=new Float32Array(64),BT_DY=new Float32Array(64)
const BODY_SCR={
 _ent:null,type:'',variant:null,miniboss:false,
 x:0,y:0,offset:0,d:1,vx:0,stride:0,home:0,
 act:'',age:0,attack:null,phase:1,broken:false,ext:false,wpn:0,
 attire:null,gust:0,flash:0,pose:null,flame:null,censer:null
}
const GLYPHS={
 '0':[7,5,5,5,7],'1':[2,6,2,2,7],'2':[7,1,7,4,7],'3':[7,1,7,1,7],'4':[5,5,7,1,1],
 '5':[7,4,7,1,7],'6':[7,4,7,5,7],'7':[7,1,1,2,2],'8':[7,5,7,5,7],'9':[7,5,7,1,7],
 '!':[2,2,2,0,2],'+':[0,2,7,2,0]
}
function drawDigits(fx,text,cx,cy,col,alpha){
 const w=text.length*4-1,x0=round(cx-w*.5),y0=round(cy)
 for(let i=0;i<text.length;i++){
  const rows=GLYPHS[text[i]];if(!rows)continue
  const gx=x0+i*4
  for(let r=0;r<5;r++){
   const bits=rows[r]
   for(let c=0;c<3;c++){
    if(bits&(4>>c)){
     fx.rect(gx+c+1,y0+r+1,1,1,0x09060d,alpha*.85)
     fx.rect(gx+c,y0+r,1,1,col,alpha)
    }
   }
  }
 }
}
export function fire(r,x,y,size,t,id=0){
 const b=r.batch,q=t*.14+id,n=round(7+size*11)
 b.style(S_FIRE)
 for(let i=0;i<n;i++){
  const u=i/(n-1)*2-1,a=x+size*u*21,amp=sin(q*1.32+i*1.75)
  let h=size*(20+(1-abs(u))*30+amp*10+9*sin(i*26+q*.74)),w=size*(4+2*sin(i+q))
  let j=a-size*6+4*size*cos(q+i*1.6),m=y-h*.55
  b.tri(a-w,y,a+w,y,j,m,i%2?0xd43512:0xff681e)
  b.tri(j-w*.63,m+size*6,j+w*.66,m+size*8,j+size*7*amp,y-h,i%3?0xfb521b:0xa92817)
  b.tri(a-w*.66,y,a+w*.7,y,j,m+size*7,i%3?0xffb227:0xffdf64)
 }
 b.style(S_EMIS0)
 for(let j=0;j<n+3;j++){
  let u=(q*.063+hash2(j,12,7))%1
  r.fx.line(x+(sin(j*413)*20-u*18)*size,y-u*size*84,x+(sin(j*413)*20-u*18-1)*size,y-u*size*84-2,1,j%2?0xff9e33:0xffdd7a,1-u)
 }
}
function grave(r,g,i){
 const b=r.batch,x=g.x,y=230,h=g.h,u=y-h
 b.style(S_GRAVE)
 if(g.hp<=0){
  for(let j=0;j<7;j++){let l=x-13+j*4;b.tri(l,y,l+6,y,l+2,y-3-(j*5%7),j%2?0x635a5e:0x39323a)}
  return
 }
 b.rect(x-11,y-5,23,6,0x63545c);b.rect(x-8,u,17,h-4,0x817783)
 if(i%2===0)b.ellipse(x,u+1,8,7,0,0x817783)
 else{b.rect(x-10,u,21,4,0x908389);b.tri(x-10,u,x,u-6,x+11,u,0x726970)}
 b.style(S_FLAT);b.line(x-7,u+1,x-7,y-7,1,0xb6a493)
 b.line(x,u+2,x,u+13,2,0x2d2632);b.line(x-4,u+6,x+4,u+6,2,0x352a33)
 for(let j=0;j<3;j++)b.line(x-5,u+15+j*2,x+5-j,u+15+j*2,1,0x443c42)
 for(let j=0;j<(g.hp<2?4:2);j++){let a=x+7-4*j,s=u+1+6*j;b.line(a,s,a-5,s+4,1,0x201c26);b.line(a-5,s+4,a-3,s+7,1,0x191420)}
}
function oilUrn(r,u,t){
 const b=r.batch,x=u.x,y=u.y
 b.style(S_URN)
 b.ellipse(x,y-8,7,9,0,0x5a3428);b.rect(x-4,y-18,8,4,0x7a4834)
 b.style(S_FLAT);b.line(x-6,y-9,x+6,y-9,2,0xb68144);b.line(x-5,y-5,x+5,y-5,1,0x2a1816)
 b.style(S_EMIS85);b.circle(x,y-19,1.8,t%16<8?0xff9438:0xffe288);b.style(S_EMIS0)
}
function drawPlatform(r,p){
 const b=r.batch,y=p.y-p.offset,{x0,x1}=p,w=x1-x0
 const iron=p.kind==='catwalk',oak=p.kind==='wood',stone=!iron&&!oak
 b.style(S_PLAT)
 const dark=0x211a28,edge=iron?0xb1a196:oak?0xb47a4a:0xb19d8a
 b.rect(x0,y+1,w,stone?7:5,dark)
 for(let u=x0;u<x1;u+=13){
  const n=min(12,x1-u),chipped=hash2(u,y,89)>.67
  b.rect(u,y,n,stone?5:4,iron?0x494552:oak?0x6e482e:chipped?0x574d59:0x736576)
  b.line(u,y,u+n-1,y,1,edge)
  if(n>6)b.line(u+2,y+2,u+4,y+2,1,chipped?dark:edge)
  if(iron)b.circle(u+2,y+4,1,0xbc9457)
 }
 if(iron){
  for(let x=x0+4;x<x1-14;x+=12){
   b.line(x,y+6,x+6,y+12,2,0x453843)
   b.line(x+6,y+12,x+12,y+6,2,0x62483d)
   b.circle(x+6,y+11,1.5,0x92704c)
  }
  b.line(x0+3,y+13,x1-3,y+13,2,dark)
 }else if(stone){
  b.rect(x0+3,y+7,w-6,3,0x564859)
  for(let x=x0+8;x<x1-6;x+=11){
   b.tri(x-4,y+9,x+4,y+9,x,y+15,dark)
   b.line(x-3,y+9,x,y+13,1,0x8e7568)
  }
 }
 for(let si=0;si<2;si++){
  const d=SIDES[si],x=d>0?x0+6:x1-6
  b.line(x,y+6,x,y+19,4,dark)
  b.line(x,y+18,x+15*d,y+5,3,oak?0x583422:0x443946)
  b.line(x+d,y+16,x+d*12,y+5,1,0x8a6755)
  b.circle(x,y+5,2,0xb5905c);b.circle(x,y+5,1,dark)
  if(stone)b.tri(x-3,y+17,x+3,y+17,x,y+24,0x403342)
 }
}
// A miniature bell cote. The stepped stone hood frames the moving brass tongue.
function votive(r,shrine,lit,t){
 const b=r.batch,{x}=shrine,y=shrine.y-shrine.offset
 const bronze=lit?0xdca358:0x947659
 b.style(S_VOTIVE)
 for(let si=0;si<2;si++){
  const d=SIDES[si],post=x+d*18
  b.line(post,y-2,post,y-39,5,0x443849)
  b.line(post-d*2,y-6,post-d*2,y-37,1,0xa59489)
  for(let vi=0;vi<4;vi++)b.rect(post-4,y-VOTIVE_DY[vi],9,3,0x79646a)
  b.line(post+d*4,y-39,x,y-61,5,0x524854)
  b.line(post+d*5,y-42,x,y-64,1,bronze)
  for(let i=0;i<4;i++){
   const k=4+i*4
   b.line(x+d*k,y-62+k,x+d*k,y-66+k,2,0x64535b)
  }
  b.line(post,y+10,x+d*28,y+4,3,0x86706b)
  b.line(post,y+9,post,y+16,2,bronze)
  b.rect(x+d*24-2,y-8,4,8,0xb99a78)
  b.style(S_EMIS185);b.ellipse(x+d*24,y-10,1,2+sin(t*.17+d)*.55,0,0xffce78);b.style(S_EMIS0)
 }
 b.line(x,y-70,x,y-43,2,bronze);b.line(x-4,y-66,x+4,y-66,1,bronze)
 const sway=round(sin(t*.09)*(lit?3:1))
 for(let i=0;i<17;i++){
  const w=round(5+4*(i/16)**3),cx=x+round(sway*i/16)
  b.line(cx-w,y-43+i,cx+w,y-43+i,2,bronze)
  b.line(cx-w+2,y-43+i,cx-w+3,y-43+i,1,0xffdd92)
 }
 b.ellipse(x+sway,y-26,11,3,0,0x392531)
 b.line(x+sway,y-26,x-sway,y-21,2,bronze)
 b.style(lit?S_EMIS170:S_EMIS32);b.circle(x-sway,y-20,2,lit?0xffca76:0xac8262)
 b.style(S_EMIS0)
}
function gate(r,x,unlocked,t){
 const b=r.batch
 b.style(S_GATE)
 if(unlocked){
  b.rect(x-24,160,49,64,0x191323)
  b.tri(x-24,161,x,141,x+25,161,0x211622)
  for(let i=0;i<7;i++)b.rect(x-21+i*2,221-i*3,42-i*4,3,0x625462-i*0x080708)
  b.line(x-23,158,x-23,221,2,0xcd9850);b.line(x+23,158,x+23,221,2,0xcd9850)
  r.fx.style(FX_ALPHA_44).veilStyle(swath).veilRect(x-23,154,46,64,0x8f799f,.53,t*.13,0)
  r.addLight({x,y:204,radius:52,color:ice,intensity:.38,kind:'point',soft:true})
 }
 if(x>500){
  b.rect(x-12,213,24,12,0x745444);b.line(x,215,x+(unlocked?12:-12),197,4,0xcca064)
  b.style(S_EMIS65);b.circle(x+(unlocked?12:-12),197,3,0xffab3f);b.style(S_EMIS0)
 }
}
function fogWall(r,x,t,crimson=false){
 const fx=r.fx
 fx.style(FX_ALPHA_34).veilStyle(smoke).veilRect(x-12,48,24,186,crimson?0x8b2838:0x9c8fa8,.52,t*.26,-t*.45)
 fx.style(FX_ADD_338)
 for(let i=0;i<5;i++){
  const sx=x-6+i*3+sin(t*.07+i*1.9)*2
  fx.line(sx,54,sx,232,2,crimson?0xd94856:0xc8bfd8,.18+.08*sin(t*.11+i))
 }
 fx.style(FX_ALPHA_0)
 r.addLight({x,y:168,radius:64,color:crimson?scarlet:ice,intensity:.42,kind:'point',soft:true})
}
function emitTrailPass(b,n,z,scale,col,emis){
 STY_TRAIL.z=z;STY_TRAIL.emis=emis
 b.style(STY_TRAIL)
 for(let j=1;j<n;j++){
  const px=BT_X[j-1],py=BT_Y[j-1],qx=BT_X[j],qy=BT_Y[j]
  const x=px-BT_DX[j-1]*scale,y=py-BT_DY[j-1]*scale
  b.tri(px,py,qx,qy,x,y,col)
  b.tri(qx,qy,qx-BT_DX[j]*scale,qy-BT_DY[j]*scale,x,y,col)
 }
}
function bladeTrail(r,h,path,foe=false){
 if(h.act!=='swing'||path.length<2)return
 const a=h.attack, age=h.age-a.wind
 const isMulti=a.kind==='combo'||a.kind==='rampage'||a.kind==='flurry'
 const fade=isMulti?1-clamp((age-18)/6):1-clamp((age-2)/5)
 if(fade<=.04)return
 const beastBoss=h.boss&&(h.type==='cleric'||(h.type==='valen'&&h.phase===2)||h.type==='malakor')
 const fireLit=!foe&&h.fireBuff>0
 const gold=foe || a.morph || (a.blade&&h.ext) || a.charged
 const baseW=beastBoss?12:h.boss?9:foe?(h.type==='troll'?13:h.type==='saw'?7:5):(a.charged?13:a.heavy?10:a.morph?8:h.ext?7:5)
 const width=baseW*fade
 const steps=min(63,(path.length-1)*4), b=r.batch
 const pLast=path.length-1
 for(let j=0;j<=steps;j++){
  const n=min(pLast-1,j>>2), u=j*.25-n
  const p=path[n], q=path[n+1], bef=path[max(n-1,0)], aft=path[min(n+2,pLast)]
  const f=u*u*(3-2*u), l=u*(1-u)*(1-u)*.5, s=u*u*(1-u)*.5
  BT_X[j]=p.x+(q.x-p.x)*f+(q.x-bef.x)*l-(aft.x-p.x)*s
  BT_Y[j]=p.y+(q.y-p.y)*f+(q.y-bef.y)*l-(aft.y-p.y)*s
  const w=width*(1-j/steps)**1.35
  BT_DX[j]=(p.u+(q.u-p.u)*u)*w
  BT_DY[j]=(p.v+(q.v-p.v)*u)*w
 }
 const midCol=fireLit?0xeb5a1c:beastBoss?0x991e31:gold?0xc66539:0x748699
 const coreCol=fireLit?0xffe994:beastBoss?0xf26f68:gold?0xffe4a8:0xeaf4ff
 const zOff=foe?.032:0, np=steps+1
 emitTrailPass(b,np,.36+zOff,1.15,0x170f1a,0)
 emitTrailPass(b,np,.358+zOff,1,midCol,round((fireLit?130:beastBoss?92:58)*fade))
 emitTrailPass(b,np,.356+zOff,.39,coreCol,round((fireLit?195:beastBoss?165:140)*fade))
}
const LDIR=[0,0]
function charLight(x,y,g){
 let lx=-.58,ly=-.82
 const y28=y-28
 for(let i=0,n=lamps.length;i<n;i++){
  const lamp=lamps[i],px=lamp[0]
  if(px===2688&&!g.p.cleric)continue
  if(px===3530&&!g.p.valen)continue
  const type=lamp[2],rad=type==='fire'?165:125
  const dx=px-x
  if(dx>=rad||dx<=-rad)continue
  const dy=lamp[1]-y28
  if(dy>=rad||dy<=-rad)continue
  const d2=dx*dx+dy*dy
  if(d2<rad*rad&&d2>9){
   const d=Math.sqrt(d2),w=(1-d/rad)*(type==='fire'?1.55:.95)
   lx+=(dx/d)*w;ly+=(dy/d)*w
  }
 }
 for(let i=0,n=g.fires.length;i<n;i++){
  const f=g.fires[i],dx=f.x-x
  if(dx>=140||dx<=-140)continue
  const dy=(f.y-14)-y28
  if(dy>=140||dy<=-140)continue
  const d2=dx*dx+dy*dy
  if(d2<19600&&d2>9){const d=Math.sqrt(d2),w=(1-d/140)*1.5;lx+=(dx/d)*w;ly+=(dy/d)*w}
 }
 LDIR[0]=lx;LDIR[1]=ly
 return LDIR
}

export class Stage {
 constructor(app,env,title,solids){
  this.solids=solids
  this.enemyMotion=new EnemyMotion()
  this.bossMotion=new BossMotion()
  this.title=title;this.t=0;this.tremor=0;this.dir=1
  this.fragments=[];this.particles=[];this.stains=[];this.ghosts=[];this.shots=[];this.floats=[]
  this.hadGhosts=false
  resetHunterGhosts()
  this.travelFade=0;this.rng=makeRng(425);this.cleanup=null
  this.wind=createWind({x:-14,gust:23,seed:913})
  this.env=env;this.events=app.events
  let l=this.life=createLife({wind:this.wind,view:[W,H],seed:71,layers:stack,events:app.events,collider:createCollider({rects:[[0,232,1104,16],[1082,384,754,20],[1817,232,2663,18]]})})
  if(title)return
  for(let [x,y,type] of lamps){
   const big=type==='fire',blue=type==='lantern'
   if(x===2688||x===3530)continue
   l.add(createLamp({name:'gas-'+x,x,y,radius:big?121:blue?67:107,color:blue?0xffc568:0xff9842,intensity:big?1.34:blue?.74:.81,model:'flame',soft:!!type,important:blue}))
  }
  // Grass only grows on outdoor Alley earth & Oedon's Tombyard (never in Crypt, Iron Bridge, or Sanguine Nave!)
  for(let i=0;i<44;i++){
   let x=20+i*90+round(this.rng()*38)
   if((x>=1065&&x<=2735)||x>=3545)continue
   l.add(createBlades({x,y:228,w:31,count:9,height:6,heightVar:.72,colors:[0x1d1820,0x37343b,0x534039,0x705344,0x96654a],preset:'grass',reach:15}))
  }
  l.add(createCritters({spots:[[303,230],[328,230],[463,231],[973,231],[2042,231],[2821,231]],preset:'birds',scare:72,colors:[0x2e2533,0x111018,0x7e7283]}))
  this.cleanup=bridgeLife(app.events,l,{impact:{puff:[55,135,.32],scatter:98}})
 }
 dispose(){
  this.cleanup?.dispose?.()
  this.cleanup=null
  this.life?.reset?.()
  this.ghosts.length=0
  this.hadGhosts=false
  resetHunterGhosts()
 }
 burst(e,count,color,speed,fall=.14){
  const rnd=this.rng
  for(let i=0;i<count;i++){
   this.particles.push({x:e.x,y:e.y,vx:(rnd()-.3)*speed*e.d,vy:(rnd()-.74)*speed,fall,color:color[(rnd()*color.length)|0],wet:color===spray,age:0,life:14+round(rnd()*21),size:rnd()>.82?2:1,floor:e.y>257?384:232})
  }
  if(this.particles.length>150)this.particles.splice(0,this.particles.length-150)
 }
 react(e){
  let k=e.type==='shield'?'resist':e.type
  if(TREMOR_EV.has(k)){
   const force=k==='parry'||k==='crunch'?.99:k==='hemorrhage'?.88:k==='deflect'?.82:
    k==='thunder'?.48:k==='shot'||k==='enemyShot'||k==='block'?.42:k==='armorTrade'?.35:
    k==='shockwave'?.55:k==='blood'||k==='wound'?min(.96,.13+e.n*.102):.72
   // A softer event in the same strike must not reverse the camera impulse.
   if(force>=this.tremor){
    this.tremor=force;this.dir=e.d||1;this.kickAt=this.t+1
   }
   if(k!=='wound')this.events.emit('impact',{x:e.x,y:e.y,dir:e.d||1})
  }
  if(k==='kill'||k==='scenery'&&e.broken){
   const flesh=k==='kill',n=flesh?2:7
   for(let i=0;i<n;i++)this.fragments.push({
    x:e.x,y:e.y,vx:(this.rng()-.22)*e.d*3.7,vy:-1.6-this.rng()*2.6,angle:this.rng()*6,
    spin:(this.rng()-.5)*.82,floor:e.y>257?384:232,age:0,flesh,
    claw:CLAW_KEYS.has(e.key),limb:flesh&&i===0,length:flesh?5:3+this.rng()*5,wood:e.kind!=='candelabra'
   })
   if(this.fragments.length>40)this.fragments.splice(0,this.fragments.length-40)
  }
  if(k==='dmg'){
   const col=e.bleed?0xff2842:e.blocked?0x9cb4cc:e.player?0xf25252:e.crit?0xffe07a:e.kind==='fire'?0xff9e3d:e.armored?0xaec4df:0xf4ead6
   this.floats.push({x:e.x+(this.rng()-.5)*10,y:e.y,vy:e.bleed?-1.05:-.78,text:(e.crit||e.bleed?String(e.n)+'!':String(e.n)),col,age:0,life:e.bleed?44:36})
   if(this.floats.length>24)this.floats.shift()
  }
  if(k==='rally'&&e.n>0){
   this.floats.push({x:e.x,y:e.y-12,vy:-.62,text:'+'+e.n,col:0xffaa44,age:0,life:30})
  }
  if(k==='travel')this.travelFade=16
  if(k==='blood'||k==='crunch'||k==='burst'||k==='hemorrhage')this.burst(e,k==='blood'?e.n*4:k==='hemorrhage'?74:88,spray,k==='blood'?5.8:10.5,.21)
  if(k==='break'||k==='rubble'||k==='slam'||k==='shockwave')this.burst(e,k==='rubble'?e.n:22,ash,5.1,.21)
  if(SPARK_EV.has(k))
   this.burst(e,k==='deflect'?38:k==='chargeReady'?22:k==='block'||k==='armorTrade'?16:24,sparks,k==='deflect'?7.4:5.4)
  if(k==='rally'||k==='heal')this.burst(e,17,k==='rally'?sparks:spray,2,-.09)
  if(SHOT_EV.has(k))this.shots.push({...e,start:this.t})
  if(k==='withdraw')this.burst(e,e.n,spray,6.8,.28)
  if(k==='dodge'||k==='foot'||k==='jump'||k==='land')
   this.burst({x:e.x,y:e.y-1,d:-e.d},k==='dodge'||k==='land'?9:k==='jump'?6:3,dustCols,k==='dodge'?2.7:1.8,.24)
 }
 tick(g,cam,options){
  this.t++;let t=this.t
  if(!this.title){
   const h=g.h
   this.life.actor({x:h.x-7,y:h.y-h.offset-44,w:14,h:44},h.vx*60,0)
   if(!g.motion.pose)g.motion.update(h,g.time,false)
   for(let i=0,n=g.enemies.length;i<n;i++){
    const e=g.enemies[i]
    if(abs(e.x-cam.x-W/2)>W/2+175 || (e.act==='dead'&&e.age>(e.boss?66:43)))continue
    if(e.boss){
     const state=this.bossMotion.update(e,g.time,options.reduced)
     e._mState=state;e._mTime=g.time
    }else{
     const state=this.enemyMotion.update(e,g.time,h,options.reduced)
     e._mState=state;e._mTime=g.time
     if(e.type==='rifle'&&e.act==='swing'&&e.age===e.attack.wind&&e.attack.kind==='shot'){
      for(let si=0,sn=this.shots.length;si<sn;si++){
       const flash=this.shots[si]
       if(flash.type==='enemyShot'&&flash.start===t-1&&abs(flash.x-e.x)<20){
        flash.x=state.pose.tip.x;flash.y=state.pose.tip.y
       }
      }
     }
    }
   }
   if(!options.reduced&&(h.act==='step'&&h.age<17&&h.age%3===1||h.act==='plunge'&&h.age%2===0)){
    this.ghosts.push({x:round(h.x),y:round(h.y-h.offset),d:h.d,fade:8,slot:-1})
    this.hadGhosts=true
   }
   compact(this.ghosts,keepGhost)
   if(this.hadGhosts&&this.ghosts.length===0){
    resetHunterGhosts()
    this.hadGhosts=false
   }
   compact(this.shots,keepShot,t)
  }
  this.life.update(1/60,cam)
  if(this.travelFade>0)this.travelFade--
  this.tremor=max(0,this.tremor-.046)
  let power=options.reduced?0:this.tremor**2
  const age=t-(this.kickAt??0)
  cam.shakeX=round(this.dir*power*7*cos(age*1.18))
  cam.shakeY=round(-power*4*sin(age*1.47+.45))
  for(let i=0,n=this.particles.length;i<n;i++){
   const p=this.particles[i]
   p.x+=p.vx;p.y+=p.vy;p.vy+=p.fall;p.vx*=.976;p.age++
   if(p.y>p.floor&&p.vy>0){
    if(p.wet)this.stains.push({x:round(p.x),y:p.floor+round(this.rng()*9),w:2+round(this.rng()*6),c:p.color})
    p.age=p.life
   }
  }
  for(let i=0,n=this.fragments.length;i<n;i++){
   const piece=this.fragments[i]
   piece.age++;piece.x+=piece.vx;piece.y+=piece.vy;piece.vy+=.26;piece.angle+=piece.spin
   if(piece.y>=piece.floor){
    piece.y=piece.floor;piece.vy*=-.28;piece.vx*=.53;piece.spin*=.43
    if(abs(piece.vy)<.55)piece.angle=0
   }
  }
  compact(this.fragments,keepFrag)
  for(let i=0,n=this.floats.length;i<n;i++){const fl=this.floats[i];fl.y+=fl.vy;fl.vy*=.94;fl.age++}
  compact(this.floats,keepFloat)
  if(this.stains.length>450)this.stains.splice(0,this.stains.length-450)
  compact(this.particles,keepPart)
 }
 light(r,q){
  if(!this.solids){r.addLight(q);return}
  let mask=this.solids,x=round(q.x),y=round(q.y)
  const blocked=(u,v)=>u>=0&&u<END&&v>=0&&v<HEIGHT&&mask[v*END+u]
  if(blocked(x,y)){
   for(let i=1;i<45;i++){
    if(!blocked(x-i,y)){q.x=x-i;break}
    if(!blocked(x+i,y)){q.x=x+i;break}
    if(!blocked(x,y-i)){q.y=y-i;break}
   }
  }
  r.addLight(q)
 }
 scene(r,g,c,options){
  const b=r.batch,fx=r.fx,t=this.t,m=this.title,camx=c.x,camy=c.y,wind=this.wind.at(camx+W/2,m?214:g.h.y-12)
  const show=x=>x>camx-150&&x<camx+W+150
  const floor=m?232:g.h.y>300?384:232
  const indoor=!m&&g.room>=0
  if(!indoor)this.life.draw(b,0,r.camera)
  fx.style(FX_AIR_95).veilStyle(cover).veilRect(camx-25,42+camy,W+50,107,0x311929,.27,t*.23,0)
  fx.style(FX_Z608).veilStyle(swath).veilRect(camx-32,102+camy,W+64,162,(!m&&g.boss?.phase===2)?0xc83444:0xad8087,m?.26:(!m&&g.boss?.phase===2)?.24:.135,t*.18,0)
  fx.style(FX_Z426).veilStyle(swath).veilRect(camx-30,floor-67,W+60,82,(!m&&g.zone===4?0x8a3a4a:!m&&g.zone===1?0x6f98b0:0xa4a4b8),m?.08:g.zone===3?.36:g.zone===4?.24:g.zone===1?.18:.135,t*.37,0)
  fx.style(FX_Z0_NOAIR)
  if(!indoor&&(m||g.zone!==4)){
   b.style(S_BIRD)
   for(let j=0;j<12;j++){
    let x=round(camx+(t*.34+hash2(j,8,78)*602)%602-40),y=round(38+hash2(j,5,8)*76+6*sin(.039*t+j)),w=j%3===0?4:2,v=round(w*sin(j*33+t*.44))
    b.tri(x,y,x-w,y+v,x-1,y+2,0x160e18);b.tri(x,y,x+w,y+v,x+1,y+2,0x160e18)
   }
  }
  if(m){
   BODY_SCR._ent=null;BODY_SCR.x=382;BODY_SCR.y=224;BODY_SCR.type='hunter';BODY_SCR.d=-1;BODY_SCR.gust=wind;BODY_SCR.flash=0
   human(r,BODY_SCR,t,true,false,[-.45,-.88])
   r.addLight({x:333,y:139,radius:101,color:glow,kind:'point',soft:true,intensity:.42})
  }else{
   if(indoor){
    sanctuary(r,g,t,show)
    const rp=g.roomPlatforms
    if(rp)for(let i=0;i<rp.length;i++)if(show((rp[i].x0+rp[i].x1)*.5))drawPlatform(r,rp[i])
   }else{
   if(!g.p.rush)entrances(r,t,show)
   this.life.lights(r);this.life.areas(this.env)
   // Red-Lantern Window NPC crimson glow (Central Alley x=278)
   haunt(r,g,options.reduced?0:t,camx,show,options.reduced)
   if(show(278)&&!g.p.vow){
    this.light(r,{x:278,y:168,radius:72,color:scarlet,intensity:1.05+.15*sin(t*.09),kind:'point',soft:true})
   }
   // Zone 5 Sanguine Nave stained-glass sunbeams & swinging brass cathedral censers!
   for(let bi=0;bi<3;bi++){
    const rx=NAVE_BEAMS[bi];if(!show(rx))continue
    fx.style(FX_ADD_445)
    for(let k=0;k<3;k++){
     const ox=rx-16+k*16
     fx.band(ox,72,ox+34,232,12,24,k===1?0xe03248:0xf09d52,.075+.02*sin(t*.05+k))
    }
    fx.style(FX_ALPHA_0)
    this.light(r,{x:rx,y:92,radius:135,color:g.boss?.phase===2?scarlet:glow,intensity:.68,kind:'point',soft:true})
   }
   for(let ci=0;ci<3;ci++){
    const cx=NAVE_CENSERS[ci];if(!show(cx))continue
    const sw=sin(t*.042+cx*.01)*18
    const bx=cx+sw,by=118+abs(sw)*.12
    b.style(S_CENSER)
    b.line(cx,0,bx,by,1,0x3b3545);b.circle(bx,by+4,5,0xb68144)
    b.style(S_EMIS95);b.circle(bx,by+4,2.5,0xffb446);b.style(S_EMIS0)
    fx.style(FX_Z44).veilStyle(smoke).plume(bx,by,bx-18,by-48,5,18,0x3a2430,.48,5,.2,t*.14,t*.45)
    fx.style(FX_Z0)
    this.light(r,{x:bx,y:by+6,radius:76,color:glow,intensity:.78,kind:'point',soft:true})
   }
   for(let li=0,ln=lamps.length;li<ln;li++){
    const lamp=lamps[li],x=lamp[0]
    if(!show(x))continue
    const y=lamp[1],type=lamp[2]
    const lit=(x!==2688||g.p.cleric)&&(x!==3530||g.p.valen)
    if(type==='fire'){
     fx.style(FX_Z451).veilStyle(smoke).plume(x,y,x-38,y-137,10,40,0x2a1b24,.72,7,.25,t*.17,t*.68)
     fx.style(FX_Z0);fire(r,x,y+28,1.03,t,x)
    }else if(type==='cage')fire(r,x,y+4,.22,t,x)
    else if(type==='lantern'&&(x===2688||x===3530)){
     if(lit)this.light(r,{x,y,radius:80,color:glow,intensity:1.15,kind:'point'})
     else {b.style(S_UNLIT_LANTERN);b.rect(x-5,y-5,11,12,0x4c3b31)}
    }
    if(lit){
     if(type==='lantern'){
      fx.style(FX_ADD_42)
      for(let j=0;j<7;j++){
       const v=round((j*19+t*.27)%42),lx=round(x+cos(j*31+v*.1)*10)
       fx.line(lx,y-v,lx,y-v-2,1,0xffce76,1-v/42)
      }
      fx.style(FX_ALPHA_0)
     }
     let y0=y>240?384:232
     fx.style(FX_ADD_424)
     for(let j=0;j<15;j++){
      let w=hash2(x,j,2)*(type==='fire'?18:9)+2,a=x+round(3*sin(j*3+t*.056))
      fx.line(a-w,y0+2+j,a+w,y0+2+j,1,0xffac51,(1-j/18)*(j%3?.18:.065))
     }
     fx.style(FX_ALPHA_0)
    }
   }
   for(let gi=0;gi<2;gi++)if(show(GATES_X[gi]))gate(r,GATES_X[gi],g.p.lever,t)
   for(let i=0;i<g.graves.length;i++)if(show(g.graves[i].x))grave(r,g.graves[i],i)
   for(let i=0,n=platforms.length;i<n;i++)if(show((platforms[i].x0+platforms[i].x1)*.5))drawPlatform(r,platforms[i])
   if(!g.p.rush)for(let i=0,n=shrines.length;i<n;i++){
    const shrine=shrines[i];if(!show(shrine.x))continue
    const lit=g.p.loot.includes(shrine.id)
    votive(r,shrine,lit,t)
    this.light(r,{x:shrine.x,y:shrine.y-shrine.offset-18,radius:lit?78:54,color:glow,intensity:lit?1.45:.78,kind:'point',soft:true})
   }
   }
   for(let i=0,n=g.props.length;i<n;i++){
    const item=g.props[i];if(!show(item.x))continue
    furnishings(r,item,t)
    if(item.hp&&item.kind==='candelabra')this.light(r,{x:item.x,y:item.y-item.offset-31,radius:57,color:glow,intensity:.65+.08*sin(t*.28),kind:'point',soft:true})
   }
   if(!indoor&&!g.p.rush)for(let i=0,n=shortcuts.length;i<n;i++){
    const sc=shortcuts[i],open=g.p.loot.includes(sc.id)
    if(show(sc.from.x))windlass(r,sc.from,open)
    if(show(sc.to.x))windlass(r,sc.to,open)
   }
   for(let i=0,n=g.urns.length;i<n;i++){const u=g.urns[i];if(u.hp>0&&show(u.x))oilUrn(r,u,t)}
   // World Loot Pickups (shimmering Paleblood/gold soul-orbs over slumped corpses)
   for(let i=0,n=g.pickups.length;i<n;i++){
    const it=g.pickups[i]
    if(it.taken||!show(it.x))continue
    const lx=it.x,ly=it.y-it.offset-6+sin(t*.09+lx)*.9
    const isRune=it.kind==='rune'
    fx.style(FX_ADD_38)
    fx.star(lx,ly,7+sin(t*.14)*1.5,isRune?0xffe082:0xc6e2ff,.95,.36)
    fx.ring(lx,ly,5+sin(t*.12)*1.5,1,isRune?0xff9442:0x9cc0e8,.65,1)
    fx.style(FX_ALPHA_0)
    this.light(r,{x:lx,y:ly,radius:46,color:isRune?glow:ice,intensity:.78,kind:'point',soft:true})
   }
   // Visible swirling Fog Gates framing active boss arenas
   if(g.boss){
    const lo=g.boss.type==='cleric'?2036:g.boss.type==='valen'?2840:3705
    const hi=g.boss.type==='cleric'?2611:g.boss.type==='valen'?3415:4420
    const crimson=g.boss.phase===2||g.boss.type==='malakor'
    if(show(lo))fogWall(r,lo,t,crimson)
    if(show(hi))fogWall(r,hi,t,crimson)
   }
   fx.style(FX_ALPHA_42).mirrorStyle(MIRROR_STYLE).mirror(camx,floor+1,W,17,floor,0x9d959e,.39,t>>3)
   for(let i=0,n=this.stains.length;i<n;i++){const a=this.stains[i];if(show(a.x))fx.ellipse(a.x,a.y,a.w,1.5,a.c,.84)}
   fx.style(FX_Z0)
   if(!indoor&&!g.p.rush&&g.p.stain&&g.p.stain.amount>0&&show(g.p.stain.x)){
    let {x,y}=g.p.stain;fx.ellipse(x,y+1,15,3,0x970a24,.9)
    this.light(r,{x,y:y-9,color:scarlet,radius:57,intensity:1.2,kind:'point'})
    for(let j=0;j<16;j++){let v=(t*.46+j*13)%35;fx.line(x+sin(j)*7,y-v,x+sin(j)*7,y-v-3,1,0xff323a,1-v/37)}
   }
   for(let i=0,n=g.fires.length;i<n;i++){
    const f=g.fires[i];if(!show(f.x))continue
    const span=f.enemyFire?0:1,sc=(f.enemyFire?.42:.57)*min(1,f.life/20)
    for(let j=-span;j<=span;j++)fire(r,f.x+j*18,f.y,sc,t,8+j)
    this.light(r,{x:f.x,y:f.y-9,color:f.enemyFire?scarlet:glow,radius:f.enemyFire?68:100,intensity:1.4,kind:'point',soft:true})
   }
   // Archbishop Malakor Phase 2 Crimson Light Pillars!
   for(let i=0,n=g.pillars.length;i<n;i++){
    const pl=g.pillars[i];if(!show(pl.x))continue
    if(pl.warn>0){
     const pulse=.55+.45*sin(t*.48)
     fx.style(FX_ADD_39)
     fx.ellipse(pl.x,pl.y-1,16,3.5,0xff2438,.78*pulse)
     fx.ring(pl.x,pl.y-1,12+(1-pl.warn/42)*6,1.2,0xffd07a,.85*pulse,.3)
     fx.line(pl.x,pl.y,pl.x,pl.y-140,1,0xff3448,.22*pulse)
     fx.style(FX_ALPHA_0)
     this.light(r,{x:pl.x,y:pl.y-8,radius:52,color:scarlet,intensity:.9*pulse,kind:'point',soft:true})
    }else{
     const u=pl.active/22
     fx.style(FX_ADD_33)
     fx.band(pl.x,pl.y,pl.x,20,26*u,18*u,0xd91830,.82*u)
     fx.band(pl.x,pl.y,pl.x,20,10*u,7*u,0xffe49c,.95*u)
     fx.style(FX_ALPHA_0)
     this.light(r,{x:pl.x,y:pl.y-55,radius:110,color:scarlet,intensity:1.85*u,kind:'point',soft:true})
    }
   }
   for(let i=0,n=g.waves.length;i<n;i++){
    const w=g.waves[i];if(!show(w.x))continue
    const u=w.life/w.maxLife,h=round((w.playerWave?15:12)+5*sin(t*.7)*u),pw=!!w.playerWave
    STY_WAVE.emis=pw?115:75;b.style(STY_WAVE)
    b.tri(w.x-9*w.dir,w.y,w.x+8*w.dir,w.y,w.x+3*w.dir,w.y-h,pw?0xc7d8ec:0xff9e3d)
    b.tri(w.x-5*w.dir,w.y,w.x+5*w.dir,w.y,w.x+1*w.dir,w.y-round(h*.65),pw?0xfff1c4:0xffe7a8)
    b.style(S_EMIS0)
    b.tri(w.x-13*w.dir,w.y,w.x-3*w.dir,w.y,w.x-7*w.dir,w.y-round(h*.7),pw?0x7e8ea8:0x5c5361)
    fx.style(FX_ADD_34).line(w.x-12*w.dir,w.y-1,w.x+8*w.dir,w.y-1,2,pw?0xffe4a8:0xff7426,.75*u)
    fx.style(FX_ALPHA_0)
    this.light(r,{x:w.x,y:w.y-8,color:pw?ice:glow,radius:58,intensity:.95*u,kind:'point',soft:true})
   }
   for(let i=0,n=g.darts.length;i<n;i++){
    const a=g.darts[i]
    if(a.bomb){b.style(S_BOMB);b.circle(a.x,a.y,4,0xbc602e);fire(r,a.x,a.y-2,.16,t)}
    else if(a.playerBullet){
     fx.style(FX_ADD_34)
     fx.line(a.x,a.y,a.x-a.vx*1.4,a.y-a.vy*1.4,2,0xdceeff,1)
     fx.line(a.x,a.y,a.x-a.vx*.6,a.y-a.vy*.6,1,0xffffff,1)
     fx.style(FX_ALPHA_0)
    }else if(a.holy){
     fx.style(FX_ADD_34)
     fx.star(a.x,a.y,6,0xff5238,.95,.36);fx.line(a.x,a.y,a.x-a.vx*2,a.y-a.vy*2,2,0xffb446,.9)
     fx.style(FX_ALPHA_0)
    }else{
     fx.line(a.x,a.y,a.x-a.vx*2.2,a.y-a.vy*2.2,2,0xffcd88,1)
     fx.rect(round(a.x-1),round(a.y-1),2,2,0xfff3d0,1)
    }
   }
   for(let ei=-1,en=g.enemies.length;ei<en;ei++){
    const e=ei<0?g.h:g.enemies[ei]
    let hunter=ei<0,isWolf=e.type==='valen'&&e.phase===2&&(e.act!=='change'||e.age>38),isBeast=e.type==='cleric'||isWolf||e.type==='dog'
    if(!show(e.x))continue
    if(e.lurking&&!e.awake){remains(r,e);continue}
    if(e.act==='dead'&&e.age>(hunter?62:e.boss?66:43)){
     if(!hunter&&!e.boss)remains(r,e)
     continue
    }
    let x=round(e.x),y=round(e.y-e.offset),sy=e.type==='dog'?33:e.type==='cleric'?132:e.type==='malakor'?122:isWolf?94:e.type==='troll'?76:54
    if(e.act!=='climb'){
     const fade=e.act==='dead'&&!hunter?1-clamp((e.age-(e.boss?48:24))/19):1
     const shScale=hunter?clamp(1-e.offset/95,.35,1):1
     fx.style(FX_Z414).ellipse(x,hunter&&g.isGrounded()?y+1:e.y+1,(e.boss?27:14)*shScale,3*shScale,0x090811,.84*fade)
    }
    fx.style(FX_Z0)
    if(e.act==='dead'&&hunter)y+=max(0,e.age-43)*2
    BODY_SCR._ent=e
    BODY_SCR.type=e.type;BODY_SCR.variant=e.variant||null;BODY_SCR.miniboss=!!e.miniboss
    BODY_SCR.x=e.x;BODY_SCR.y=e.act==='dead'?y:e.y;BODY_SCR.offset=e.offset||0
    BODY_SCR.d=e.d;BODY_SCR.vx=e.vx||0;BODY_SCR.stride=e.stride||0;BODY_SCR.home=e.home||0
    BODY_SCR.act=e.act;BODY_SCR.age=e.age;BODY_SCR.attack=e.attack||null
    BODY_SCR.phase=e.phase||1;BODY_SCR.broken=!!e.broken;BODY_SCR.ext=!!e.ext;BODY_SCR.wpn=e.wpn||0
    BODY_SCR.attire=hunter?g.p.armor:null;BODY_SCR.gust=wind;BODY_SCR.flash=options.reduced?0:e.flash
    BODY_SCR.flame=null;BODY_SCR.censer=null
    if(hunter){
     BODY_SCR.pose=g.motion.pose??g.motion.update(e,g.time,false)
     if(!options.reduced){
      if(e.act==='swing'&&e.attack?.thrust&&g.motion.path.length>1){
       const a=g.motion.path[0],bp=g.motion.path[g.motion.path.length-1]
       fx.style(FX_ADD_356)
       fx.band(bp.x,bp.y,a.x+e.d*5,a.y,1.2,3.4,e.fireBuff>0?0xffa842:0xd6e9ff,.88)
       fx.band(bp.x,bp.y,a.x+e.d*7,a.y,.5,1.4,0xffffff,.96)
       fx.style(FX_ALPHA_0)
      }else bladeTrail(r,e,g.motion.path)
     }
    }else if(e.boss){
     let state=(e._mTime===g.time&&e._mState)?e._mState:null
     if(!state){state=this.bossMotion.update(e,g.time,options.reduced);e._mState=state;e._mTime=g.time}
     else if(options.reduced&&state.path.length)state.path.length=0
     BODY_SCR.pose=state.pose
     if(!options.reduced)bladeTrail(r,e,state.path,true)
    }else{
     let state=(e._mTime===g.time&&e._mState)?e._mState:null
     if(!state){state=this.enemyMotion.update(e,g.time,g.h,options.reduced);e._mState=state;e._mTime=g.time}
     else if(options.reduced&&state.path.length)state.path.length=0
     BODY_SCR.pose=state.pose
     if(e.type==='fork'||(e.type==='torch'&&e.attack?.reverse)||(e.type==='rifle'&&e.attack?.kind==='bayonet')){
      if(state.path.length>1){
       const a=state.path[0],bp=state.path[state.path.length-1]
       const spread=e.type==='fork'?4:2
       fx.style(FX_ADD_389)
       fx.band(bp.x,bp.y-spread,a.x,a.y-spread,.4,1.5,0xffe4a8,.62)
       fx.band(bp.x,bp.y+spread,a.x,a.y+spread,.4,1.5,0xffe4a8,.62)
       fx.style(FX_ALPHA_0)
      }
     }else bladeTrail(r,e,state.path,true)
    }
    const ld=charLight(x,y,g)
    if(isBeast){BODY_SCR.y=e.y;beast(r,BODY_SCR,t,ld)}
    else{BODY_SCR.y=y;human(r,BODY_SCR,t,false,false,ld)}
    if(hunter&&this.ghosts.length){
     for(let gi=0,gn=this.ghosts.length;gi<gn;gi++){
      const v=this.ghosts[gi]
      if(v.slot<0)v.slot=captureHunterGhost(v.x,v.y,v.d)
      drawHunterGhost(r,v.slot)
     }
    }
    if(e.variant)regalia(r,BODY_SCR,x,y,t,g.isShielded(e))
    if(e.type==='torch'&&e.variant!=='cantor'&&e.act!=='dead'&&BODY_SCR.flame){
     const u=BODY_SCR.flame[0],v=BODY_SCR.flame[1]
     fire(r,u,v,.25,t);this.light(r,{x:u,y:v-6,color:glow,radius:61,kind:'point',soft:true,intensity:.86})
    }
    // Archbishop Malakor live blazing brass censer flame & glow!
    if(e.type==='malakor'&&BODY_SCR.censer&&(e.act!=='dead'||e.age<30)){
     const cu=BODY_SCR.censer[0],cv=BODY_SCR.censer[1]
     fire(r,cu,cv,.24,t,33);this.light(r,{x:cu,y:cv-4,color:e.phase===2?scarlet:glow,radius:74,kind:'point',soft:true,intensity:1.05})
    }
    if(hunter){
     this.light(r,{x:x+e.d*13,y:y-(e.crouch?20:33),color:ice,radius:56,intensity:.49,kind:'spark'})
     // Fire Paper blazing weapon flames + dynamic firelight!
     if(e.fireBuff>0&&BODY_SCR.pose){
      const p=BODY_SCR.pose,gx=x+e.d*p.grip,gy=y-p.gripV
      const tipX=gx+cos(p.angle)*p.length*e.d,tipY=gy-sin(p.angle)*p.length
      const midX=(gx+tipX)*.5,midY=(gy+tipY)*.5
      fire(r,midX,midY+3,.18,t,99);fire(r,tipX,tipY+3,.15,t,107)
      this.light(r,{x:midX,y:midY-6,color:glow,radius:96,intensity:1.25+.18*sin(t*.3),kind:'point',soft:true})
     }
     // Blood-soaked coat hem & weapon drips as you slay enemies (washed clean at Lanterns)
     if(e.bloodSoak>.18&&!e.crouch){
      const drops=round(e.bloodSoak*5)
      fx.style(FX_ALPHA_355)
      for(let k=0;k<drops;k++){
       const dx=x-e.d*(3+k*2.5)+sin(t*.09+k)*1.2,dy=y-14+(k*3)%9
       fx.rect(round(dx),round(dy),2,2,0x8f0d22,.78)
      }
      if(t%14===0&&e.bloodSoak>.45){
       this.particles.push({x:x-e.d*4,y:y-12,vx:0,vy:.4,fall:.18,color:0xa30416,wet:true,age:0,life:18,size:1,floor:e.y})
      }
      fx.style(FX_Z0)
     }
     // Charged Heavy hold glow
     if(e.act==='heavyCharge'){
      const ready=e.chargeTicks>=24
      fx.style(FX_ADD_35)
      fx.ring(x+e.d*4,y-28,ready?16:8+e.chargeTicks*.3,ready?1.8:1,ready?0xffe796:0x9fc2e6,ready?.85:.45,1)
      fx.style(FX_ALPHA_0)
     }
     if(e.act==='guard'&&e.age<=24){
      const perf=e.age<=9,gx=x+e.d*15,gy=y-30
      fx.style(FX_ADD_35)
      fx.line(gx,gy-16,gx,gy+12,perf?2.5:1.5,perf?0xffe7a0:0xa8c2dc,perf?.92:.55)
      if(perf)fx.star(gx,gy-4,10,0xffe49a,.88,.34)
      fx.style(FX_ALPHA_0)
      this.light(r,{x:gx,y:gy,color:perf?glow:ice,radius:perf?68:44,intensity:perf?1.15:.65,kind:'point',soft:true})
     }
     if(g.hasPlayerArmor()){
      fx.style(FX_ADD_348).ring(x+e.d*4,y-28,17,1.4,0xffe092,.42,1);fx.style(FX_ALPHA_0)
      this.light(r,{x,y:y-28,color:glow,radius:62,intensity:.78,kind:'point',soft:true})
     }
    }
    if(!hunter&&e.hp>0){
     if(e.attack?.desperation&&e.act==='swing'&&e.age<e.attack.wind){
      const radius=10+28*(1-e.age/e.attack.wind)
      fx.style(FX_ADD_342)
      for(let j=0;j<9;j++){
       const angle=j*2*PI/9+t*.033
       fx.line(x+radius*cos(angle),y-40+radius*sin(angle),x+(radius+5)*cos(angle),y-40+(radius+5)*sin(angle),1,0xff8856,.86)
      }
      fx.style(FX_ALPHA_0)
     }
     if(e.buffTimer>0){
      for(let i=0;i<4;i++){
       const u=(t+i*11)%44
       fx.line(x+sin(i*11+t*.05)*12,y-u,x+sin(i*11+t*.05)*12,y-u-3,1,0xf8c76d,1-u/44)
      }
     }
     if(e.vow){
      const lift=sin(t*.08)*1.5
      fx.style(FX_ADD)
      for(let si=0;si<2;si++){
       const d=SIDES[si]
       fx.line(x+d*9,y-sy-10+lift,x,y-sy-6+lift,1,0xffd588,.95)
       fx.line(x+d*9,y-sy-10+lift,x+d*5,y-sy-15+lift,1,0xeaa357,.88)
      }
      fx.star(x,y-sy-10+lift,5,0xffe49a,.9,.34)
      fx.style(FX_ALPHA)
      this.light(r,{x,y:y-35,radius:59,color:glow,intensity:.8,kind:'point',soft:true})
     }
     if((e.vow||e.hp<e.max)&&!e.boss){
      const bw=e.type==='troll'?34:26,bx=x-round(bw/2)
      fx.rect(bx-1,y-sy-2,bw+2,5,0x0c080f,.92)
      fx.rect(bx,y-sy-1,round(bw*e.hp/e.max),3,0xe43438,1)
      if(e.poise>0){
       fx.rect(bx,y-sy+3,bw,1,0x1d161b,.85)
       fx.rect(bx,y-sy+3,round(bw*min(1,e.poise/e.poiseMax)),1,0xf4c45c,.95)
      }
      if(e.bleed>0&&e.bleedMax){
       fx.rect(bx,y-sy+5,bw,1,0x1c080e,.85)
       fx.rect(bx,y-sy+5,round(bw*min(1,e.bleed/e.bleedMax)),1,0xff2442,.98)
      }
     }
     if(g.parry(e)){
      let a=x+e.d*14,v=y-(isBeast?sy*.57:sy*.72),q=6+sin(t*.51)*2
      fx.style(FX_PARRY);fx.star(a,v,q+6,0xffc94d,.97,.32);fx.star(a,v,q+2,0xffffff,1,.34);fx.style(FX_ALPHA_G1)
      this.light(r,{x:a,y:v,color:glow,radius:58,kind:'point',intensity:1.36,soft:true})
     }else if(g.unparryableWarn(e)){
      let a=x+e.d*12,v=y-(isBeast?sy*.62:sy*.78),q=8+sin(t*.68)*2.5
      fx.style(FX_UNPARRY)
      fx.ring(a,v,q,2,0xff212e,.95,1)
      fx.line(a-5,v-5,a+5,v+5,1.5,0xff5248,.95);fx.line(a+5,v-5,a-5,v+5,1.5,0xff5248,.95)
      fx.style(FX_ALPHA_G1)
      this.light(r,{x:a,y:v,color:scarlet,radius:64,kind:'point',intensity:1.45,soft:true})
     }
     if(e.act==='kneel'&&g.h.act!=='execute'){
      // A pierced lozenge, distinct from the pistol star. The wings close as time runs out.
      const ready=g.executionReady()===e
      const cy=y-sy-13,wing=6+round(9*max(0,1-e.age/e.span))
      const trim=ready?0xffe2a6:0xb5a692
      for(let si=0;si<2;si++){
       const side=SIDES[si]
       for(let di=0;di<2;di++){
        const dy=SIDES[di]
        fx.line(x,cy+dy*8,x+side*5,cy,3,0x140811,1)
        fx.line(x,cy+dy*8,x+side*5,cy,1,trim,1)
        if(ready)fx.line(x+side*wing,cy+dy*3,x+side*(wing-3),cy,1,trim,.95)
       }
      }
      if(ready){
       fx.line(x,cy-4,x,cy+4,3,0xff1637,1)
       fx.line(x,cy-3,x,cy,1,0xffeee3,1)
      }
     }
     if(e.act==='change'||e.phase===2&&(isBeast||e.type==='malakor'))this.light(r,{x,y:y-43,color:scarlet,radius:98,kind:'point',intensity:.72+.24*sin(t*.1),soft:true})
    }
   }
   for(let si=0,sn=this.shots.length;si<sn;si++){
    const a=this.shots[si]
    let u=(t-a.start)/15,x=a.x,y=a.y,s=a.type==='shot'||a.type==='enemyShot',sl=a.type==='slam'
    if(a.type==='resist'||a.type==='stagger'){
     // Intact steel shield for resistance, broken gold halves for a posture break.
     const split=a.type==='stagger',v=y-10-u*7,alpha=min(1,(1-u)*2)
     for(let di=0;di<2;di++){
      const side=SIDES[di],cx=x+side*(split?2+u*10:0)
      fx.line(cx,v-6,cx+side*6,v-4,3,0x0b0a15,alpha)
      fx.line(cx+side*6,v-4,cx+side*5,v+2,3,0x0b0a15,alpha)
      fx.line(cx+side*5,v+2,cx,v+7,3,0x0b0a15,alpha)
      const col=split?0xffcc74:0xc5eaff
      fx.line(cx,v-6,cx+side*6,v-4,1,col,alpha)
      fx.line(cx+side*6,v-4,cx+side*5,v+2,1,col,alpha)
      fx.line(cx+side*5,v+2,cx,v+7,1,col,alpha)
     }
     if(!split)fx.line(x,v-3,x,v+3,2,0xdcefff,alpha)
     continue
    }
    if(a.type==='aim'||a.type==='chargeReady'){
     if(u<.55){
      fx.style(FX_ADD);fx.star(x,y,(a.type==='chargeReady'?18:10)*(1-u),a.type==='chargeReady'?0xffe9a6:0xffd877,.95,.35);fx.style(FX_ALPHA)
     }
     continue
    }
    if(a.type==='chant'){
     fx.style(FX_ADD)
     for(let j=0;j<3;j++)if(u>j*.12)fx.ring(x,y,8+155*(u-j*.12),1,0xfcd07b,.68*(1-u),1)
     fx.style(FX_ALPHA)
     continue
    }
    if(a.type==='musicBox'){
     fx.style(FX_ADD);fx.ring(x,y,8+u*42,1.2*(1-u),0xffe296,.8*(1-u),1);fx.style(FX_ALPHA)
     continue
    }
    if(a.type==='unparryable'){
     fx.ring(x,y,10+u*28,2.2*(1-u),0xff2230,.85*(1-u),1)
     continue
    }
    if(a.type==='deflect'||a.type==='block'){
     const perf=a.type==='deflect'
     this.light(r,{x,y,color:perf?glow:ice,radius:perf?110:70,intensity:(1-u)*(perf?1.9:1.1),kind:'point',soft:true})
     fx.ring(x,y,10+u*(perf?46:26),perf?2.4*(1-u):1.6*(1-u),perf?0xffe8a0:0xb8d0e8,.92*(1-u),1)
     if(perf&&u<.35)fx.star(x,y,26,0xfff2c2,.98,.32)
     continue
    }
    if(a.type==='hemorrhage'){
     this.light(r,{x,y,color:scarlet,radius:115,intensity:(1-u)*1.75,kind:'point',soft:true})
     fx.ring(x,y,8+u*44,2.6*(1-u),0xff1e36,.92*(1-u),.95)
     fx.ring(x,y,4+u*24,1.6*(1-u),0xff9e78,.78*(1-u),.95)
     continue
    }
    this.light(r,{x,y,color:a.type==='parry'?scarlet:glow,radius:sl?120:106,intensity:(1-u)*1.85,kind:'point',soft:true})
    if(s&&u<.35){
     fx.star(x,y,19,0xffecae,.96,.46)
     fx.ellipse(x+a.d*(6+u*22),y-u*5,6+u*14,3.5+u*7,0x8b8080,.46*(1-u*2.4))
    }
    if(sl){fx.ring(x,y-2,14+u*56,2.2-u,0xc3b7a1,.72*(1-u),.42);fx.ring(x,y-2,8+u*34,1.6-u,0xffe4a8,.62*(1-u),.35)}
    else if(!s){
     fx.ring(x,y,12+u*48,2.2-u,0xffe4a8,.86*(1-u),.85)
     if(a.type==='parry'||a.type==='crunch'){
      fx.ring(x,y,6+u*28,1.5,0xff3224,.78*(1-u),.9)
      if(u<.28){
       fx.star(x,y,24,0xffe4a8,.95,.36)
       if(a.type==='crunch')fx.line(x-a.d*26,y+12,x+a.d*30,y-14,2,0xffe4a8,.92)
      }
     }
    }
   }
   for(let i=0,n=this.fragments.length;i<n;i++){
    const p=this.fragments[i];if(!show(p.x))continue
    if(p.limb){fragment(r,p);continue}
    const dx=cos(p.angle)*p.length,dy=sin(p.angle)*p.length,a=min(1,(104-p.age)/22)
    fx.line(p.x-dx,p.y-dy,p.x+dx,p.y+dy,3,p.flesh?0x520f23:p.wood?0x563031:0x463b47,a)
    fx.line(p.x,p.y-1,p.x+dx,p.y+dy-1,1,p.flesh?0xd18b71:p.wood?0xba8957:0xe4c072,a)
   }
   for(let i=0,n=this.particles.length;i<n;i++){const q=this.particles[i];fx.line(q.x,q.y,q.x-q.vx,q.y-q.vy,q.size,q.color,min(1,(q.life-q.age)/6))}
   fx.style(FX_ALPHA_24)
   for(let i=0,n=this.floats.length;i<n;i++){
    const fl=this.floats[i],alpha=min(1,(fl.life-fl.age)/10)
    drawDigits(fx,fl.text,fl.x,fl.y,fl.col,alpha)
   }
   fx.style(FX_Z0)
   if(indoor)flood(r,g,t,camx)
   else{this.life.draw(b,1);this.life.drawFx(fx)}
  }
  fx.style(FX_AIR_0)
  const inside=!m&&g.zone===1,inNave=!m&&g.zone===4
  if(!inNave&&!indoor){
   for(let j=0;j<(inside?42:m?87:g.zone===2?205:g.zone===3?60:g.p.cleric?88:150);j++){
    if(inside){
     const y=round(172+((hash2(j,7,3)*215+t*(j%2?3.5:4.5))%215))
     const x=round(camx+((hash2(j,8,2)*540+1000000-round(camx*.43))%540))
     fx.line(x,y,x,y-(j%2?5:8),1,0xc9d9f2,.16)
    }else{
     const y=round((hash2(j,7,3)*310+t*(j%2?4:5))%310+camy)
     const x=round(camx+((hash2(j,8,2)*540+1000000-t*(j%2?1:1.5)-round(camx*.43))%540))
     fx.line(x,y,x+(m?1:g.zone===2?6:j%2?1:2),y-(j%2?6:10),1,0xc9d9f2,m?.085:j%2?.085:.14)
    }
   }
   if(!m){
    for(let j=0;j<(inside?14:26);j++){
     const ph=(t+round(hash2(j,19,5)*40))%24
     if(ph<5){
      const sx=round(camx+(hash2(j,27,11)*520+round(t/24)*37)%520),sy=floor+round(hash2(j,31,4)*14)
      fx.rect(sx-ph,sy,1,1,0xc9d9f2,.38*(1-ph/5));fx.rect(sx+ph,sy,1,1,0xc9d9f2,.38*(1-ph/5))
     }
    }
   }
  }
  fx.style(FX_ADD_AIR)
  for(let j=0;j<(m?85:inNave?55:28);j++){
   let u=(t*.004+hash2(j,14,92))%1,y=round(283-u*201+camy),x=round(camx+(hash2(j,36,2)*570+569-u*72+sin(j+t*.048)*4)%570)
   fx.rect(x,y,j%3?1:2,j%3?2:1,inNave&&j%3===0?0xff384c:j%2?0xff580f:0xffb862,(1-u)*(.62+.34*sin(j+t*.082)))
  }
  // Dramatic Weather Lightning Flash & Blood-Moon Phase 2 Crimson Pulse
  if(!m&&!options.reduced&&g.lightning>0){
   const lf=clamp(g.lightning/18)*(g.lightning%4<2?1:.35)
   fx.style(FX_ADD_AIR_0)
   fx.rect(camx,camy,W,H,g.boss?.phase===2?0xff5a68:0xdbe8ff,.24*lf)
   const bx=camx+140+((g.time*37)%240)
   fx.line(bx,camy,bx-14,camy+46,2,0xfff3e0,.75*lf);fx.line(bx-14,camy+46,bx+8,camy+98,1.5,0xffd6b0,.65*lf)
  }
  if(this.travelFade>0){
   fx.style(FX_AIR_0)
   fx.rect(camx,camy,W,H,0x06040a,clamp(this.travelFade/16)*.72)
  }
  fx.style(FX_END)
 }
}
