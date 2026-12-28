// Visual poses only. The hunt clock sets contact, recoil, hitstop and recovery.
import {unit, mix, ease, range, sample} from './motion-curves.js'
const {abs,min,max,cos,sin,PI,round,hypot}=Math

// Each row gives the beat, shoulder lead, compression, wrist forward/down,
// weapon angle, stance extension and nod. 2 is the last held pose, 3 is impact.
const toll=[
  [0,5,0,11,11,1.08,0,0],[1,-2,6,6,3,.87,1,-.08],
  [1.8,-4,0,8,-14,1.48,3,-.25],[2,-4,0,8,-14,1.48,3,-.25],
  [3,5,6,16,-3,.32,5,.18],[3.8,1,1,10,-8,1.17,4,-.18],
  [4.4,5,4,13,1,.56,2,.06],[6,5,0,11,11,1.08,0,0]
]
const torch=[
  [0,5,0,11,11,1.08,0,0],[1,2,4,12,6,1.32,-1,.11],
  [1.75,-3,2,4,-6,2.13,0,-.09],[2,-4,1,2,-7,2.22,2,-.13],
  [3,10,5,17,7,.02,6,.1],[3.9,13,10,12,13,-.73,7,.25],
  [4.6,10,8,7,15,-.58,6,.16],[5.3,4,5,11,14,.32,3,.12],[6,5,0,11,11,1.08,0,0]
]
const brand=[
  [0,5,0,11,11,1.08,0,0],[1,2,5,7,16,.51,0,.13],
  [2,-2,7,3,14,.07,-1,.17],[3,12,6,18,7,.04,7,.08],
  [4,13,8,16,6,.25,7,.12],[5,5,4,8,12,.86,3,.11],[6,5,0,11,11,1.08,0,0]
]
const saw=[
  [0,7,0,9,16,-.41,0,0],[.72,3,5,13,11,.15,-1,.16],
  [1.55,-5,1,6,-9,2.12,0,-.12],[2,-6,-2,2,-13,2.56,1,-.17],
  [2.58,4,0,13,-5,1.3,4,.02],[3,12,6,15,9,-.12,6,.16],
  [3.8,14,11,8,17,-.69,6,.26],[4.5,13,10,7,18,-.65,5,.24],
  [5.4,6,5,4,15,-.23,2,.08],[6,7,0,9,16,-.41,0,0]
]
const sawCombo=[
  [0,7,0,9,16,-.41,0,0],[1.5,-5,1,5,-10,2.22,0,-.12],
  [2,-6,-2,2,-13,2.56,1,-.17],[3,12,6,15,9,-.12,6,.16],
  [3.8,10,10,2,19,-.45,5,.21],[4.5,11,4,15,10,.22,6,.04],
  [5.1,7,-2,10,-6,1.65,5,-.18],[6,7,0,9,16,-.41,0,0]
]
const backhand=[
  [0,7,0,9,16,-.41,0,0],[1,3,6,4,17,-.45,0,.14],
  [2,-2,9,-2,19,-.19,1,.21],[3,10,5,15,11,.17,5,.04],
  [4,7,-2,10,-6,1.69,5,-.18],[5,3,1,9,4,1.1,3,-.07],[6,7,0,9,16,-.41,0,0]
]
const fork=[
  [0,3,0,6,12,.53,0,0],[1,1,4,8,11,.12,1,.05],
  [1.72,-4,7,1,12,-.11,-1,.13],[2,-6,6,-1,12,-.13,-1,.1],
  [3,12,7,16,11,-.12,9,.1],[3.5,14,8,16,11,-.13,9,.14],
  [4.5,10,7,11,12,-.21,7,.14],[5.2,1,6,2,13,.09,4,.1],[6,3,0,6,12,.53,0,0]
]
const rifle=[
  [0,5,0,6,5,-.24,0,0],[1,7,3,6,4,-.13,1,.1],
  [2,8,4,6,3,-.12,1,.13],[3,8,4,6,3,-.12,1,.13],
  [3.62,-1,6,2,2,.27,1,-.16],[4.2,2,4,6,4,.02,1,.03],
  [4.75,5,6,8,10,.39,1,.23],[5.38,3,4,6,9,.82,0,.16],[6,5,0,6,5,-.24,0,0]
]
const bayonet=[
  [0,5,0,6,5,-.24,0,0],[1.5,-3,4,2,8,.35,0,-.06],
  [2,-5,5,0,9,.45,0,-.08],[3,12,6,16,8,-.08,7,.12],
  [4,11,7,13,10,-.22,6,.14],[6,5,0,6,5,-.24,0,0]
]
const troll=[
  [0,5,0,12,26,-.54,0,0],[.54,8,6,9,26,-.43,-1,.12],
  [1,-1,2,16,8,.74,-2,-.08],[1.7,-7,-4,2,-17,2.08,1,-.17],
  [2,-9,-5,-5,-19,2.35,2,-.15],[2.48,2,1,13,-9,1.49,6,.04],
  [3,13,13,20,24,-.47,8,.25],[3.38,15,17,18,26,-.28,9,.32],
  [4,14,14,18,24,-.4,8,.27],[4.8,12,12,16,25,-.41,7,.23],
  [5.5,3,6,7,25,-.47,3,.14],[6,5,0,12,26,-.54,0,0]
]
const trollSweep=[
  [0,5,0,12,26,-.54,0,0],[1.4,-6,8,-4,26,-.72,-1,.12],
  [2,-8,10,-8,24,-.65,1,.16],[3,14,8,20,14,.18,9,.08],
  [4,10,2,14,-6,1.35,7,-.14],[5,4,4,10,14,.25,3,.06],[6,5,0,12,26,-.54,0,0]
]
const trollCharge=[
  [0,5,0,12,26,-.54,0,0],[1.4,10,12,4,24,-.78,4,.22],
  [2.2,14,15,2,22,-.84,7,.28],[3,16,14,18,16,-.18,9,.26],
  [4.2,13,11,15,20,-.35,7,.22],[6,5,0,12,26,-.54,0,0]
]
const profiles={
  // attack, alternate, shoulder height, hip height, stance, stride length, hand to tip
  torch:[torch,brand,40,25,7,37,20], saw:[saw,backhand,39,23,9,40,28],
  fork:[fork,fork,46,28,7,45,41], rifle:[rifle,bayonet,38,25,10,38,29],
  troll:[troll,trollSweep,56,31,11,49,34]
}
function attackBeat(e){
  const d=e.age-e.attack.wind
  if(d< -5)return 2*e.age/max(1,e.attack.wind-5)
  if(d<5)return 3+d/5
  return 4+2*(d-5)/max(1,e.span-e.attack.wind-5)
}

// A planted foot travels backwards by exactly the actor's displacement.
// The airborne boot trails at the ankle before rolling onto the new heel.
const swingFoot=[[0,-.27,0,0],[.21,-.31,4,-.5],[.48,-.1,7,-.65],
  [.76,.21,4,.05],[.92,.29,1.6,.16],[1,.27,0,0]]
function walkFoot(distance,length){
  const t=((distance/length)%1+1)%1
  if(t<.54)return [(.27-t)*length,0,0]
  const [x,y,r]=sample(swingFoot,(t-.54)/.46)
  return [x*length,y,r]
}

function biped(e,state,time,hero){
  const [main,alt,shoulders,belt,stance,length,tip]=profiles[e.type]
  const giant=e.type==='troll', gun=e.type==='rifle', pole=e.type==='fork'
  const [ ,baseX,,baseU,baseV,baseAngle]=main[0]
  const phase=time*(giant ? .047 : .063)+e.home*.13
  const step=state.travel*2*PI/length, speed=state.speed
  const stride=sin(step)*speed, shift=cos(step)*speed
  const idle=sin(phase), m=e.act, f=e.age
  let x=baseX+stride*1.4, drop=(giant?1.4:.8)*idle+speed*(1.35+sin(step*2)*1.85)
  let reach=baseU-shift*(pole?1:3), down=baseV+idle*.65+stride*1.3
  let angle=baseAngle+sin(phase-.7)*.049+stride*(pole ? .075 : .14)
  let pitch=.032*idle+.043*stride, extend=0, frontUp=0, rearUp=0, twist=shift
  let work=0, sink=0
  if(m==='swing'){
    const beat=attackBeat(e), k=e.attack.kind
    const tbl=k==='chant'?toll:e.type==='saw'&&k==='combo'?sawCombo
      : e.type==='rifle'&&k==='bayonet'?bayonet
      : e.type==='troll'&&k==='charge'?trollCharge
      : e.type==='troll'&&k==='sweep'?trollSweep
      : e.attack.reverse?alt:main
    ;[x,drop,reach,down,angle,extend,pitch]=sample(tbl,beat)
    const load=range(beat,0,1.65)*(1-range(beat,2,2.9))
    const drive=range(beat,2,3)*(1-range(beat,4.5,6))
    twist=drive-load
    if(!gun||k==='bayonet'){
      frontUp=load*(giant?6:pole?2:3.5)
      rearUp=drive*(giant?2:3)
    }else{
      const aim=-Math.atan2(e.offset+4,max(18,abs(hero.x-e.x)))
      angle+=(max(-.58,aim)+.12)*range(beat,.25,1.7)*(1-range(beat,3,3.68))
      work=range(beat,4,4.85)*(1-range(beat,5.4,6))
    }
  }else if(m==='step'){
    const hop=range(f,0,4)*(1-range(f,8,14))
    x=baseX-6*hop;drop=7*hop;pitch=-.14*hop;extend=4*hop;frontUp=3*hop;rearUp=5*hop
  }else if(m==='hurt'||m==='kneel'||m==='dead'){
    const dead=m==='dead', hurt=m==='hurt'
    const release=dead?1:1-range(f,e.span-(hurt?8:15),e.span)
    const recoil=range(f,0,3)*(1-range(f,3,10))
    sink=release*(hurt ? .3 : 1)*range(f,3,dead?18:12)
    const fall=dead?range(f,13,29):0
    x=baseX-recoil*(giant?10:12)+sink*(4+idle)+fall*5
    drop=recoil*2+sink*(giant?21:15)+fall*(giant?10:6)+sin(f*.24)*sink
    pitch=-recoil*.32+sink*.36+fall*.46
    reach=mix(baseU,5,sink)-recoil*4
    down=mix(baseV,giant?22:16,sink)+recoil*2
    angle=mix(baseAngle,-.34,sink)+.64*recoil
    extend=2*sink+recoil*2
    rearUp=sink*2.5
  }
  const p={x,drop,reach,down,angle,pitch,work,twist,stride,sink}
  for(const s of [1,-1]){
    const [offset,up,toe]=walkFoot(state.travel+(s<0?length/2:0),length)
    const front=s>0
    p[front?'front':'back']=mix(s*(stance+extend*(front?1:.47)),offset+s*1.45,speed)
    p[front?'lift':'heel']=mix(front?frontUp:rearUp,up,speed)
    p[front?'toe':'spur']=mix(front?0:-.32*unit(rearUp/3),toe,speed)
  }
  transition(state,p)
  p.y=round(shoulders-p.drop)
  p.waist=belt-p.drop*(giant ? .62 : .67)
  p.hip=p.x*(giant ? .42 : .37)-p.twist*1.55
  p.arm=p.x-(giant?11:e.type==='saw'?6:4)+p.twist*(giant?4:2)
  const root=p.y+(giant?2:-2), dx=p.x+p.reach-p.arm,dy=p.y-p.down-root
  const fit=min(1,(giant?38.94:23.26)/max(.01,hypot(dx,dy)))
  p.hand=p.arm+dx*fit
  p.height=root+dy*fit
  const clearance=giant?6:pole?5:gun?3:6
  p.angle=max(p.angle,-Math.asin(unit((p.height-clearance)/tip)))
  const u=cos(p.angle)*e.d,v=-sin(p.angle)
  p.tip={x:round(e.x)+e.d*p.hand+u*tip,y:round(e.y-e.offset)-p.height+v*tip,u,v}
  return p
}

const pawKeys=[[0,7,0],[.34,-7,0],[.51,-10,4],[.68,-2,8],[.88,9,4],[1,7,0]]
function hound(e,state,time){
  const f=e.age, phase=state.travel/42, speed=state.speed
  const cycle=sin(phase*2*PI), breath=sin(time*.09+e.home)
  let stretch=cycle*speed*.68, dip=-abs(cycle)*speed*2, neck=breath, head=0
  let jaw=2.8+sin(time*.16)*.85, air=0, spring=0, wilt=0, bite=0
  if(e.act==='swing'){
    const leap=e.attack.kind==='leap'||e.attack.kind==='dive',d=f-e.attack.wind
    const gather=range(f,0,e.attack.wind-(leap?12:5))
    const load=gather*(1-range(d,leap?-12:-5,leap?-8:0))
    air=leap?unit(e.offset/16):0
    spring=leap?range(d,-12,-7)*(1-range(d,-2,4)):0
    bite=range(d,-5,0)*(1-range(d,5,15))
    const land=range(d,-2,3)*(1-range(d,4,13))
    dip=5*load+5*land-air*2
    stretch=-load*.94+spring+ bite*.48-land*.72
    neck=-4*load+3*air-5*bite+2*land
    head=load*.22-air*.16+bite*.14
    jaw+=gather*6*(1-range(d,-3,1))-bite*1.85
  }else if(e.act!=='idle'){
    const dead=e.act==='dead'
    const kick=range(f,0,3)*(1-range(f,3,10))
    wilt=range(f,3,11)*(dead?1:1-range(f,e.span-10,e.span))*(e.act==='hurt' ? .4 : 1)
    dip=wilt*(dead?12:7)
    head=-.39*kick+.28*wilt
    neck=4*kick-wilt*(dead?3:6)
    stretch=-kick*.7-wilt*.45
    jaw+=kick*3-wilt*2
  }
  if(e.variant==='crawler'){dip+=4;neck-=2;stretch+=.32}
  if(e.variant==='gargoyle')air=max(air,unit(e.offset/35))
  const p={stretch,dip,neck,head,jaw,air,spring,wilt,bite,
    tail:sin(time*.135+e.home)*3+stretch*5-wilt*10}
  for(let i=0;i<4;i++){
    const [x,y]=sample(pawKeys,(phase+[0,.17,.49,.66][i])%1)
    p['x'+i]=mix(i%2?3:-3,x,speed)
    p['y'+i]=y*speed
  }
  transition(state,p)
  return p
}

function transition(state,p){
  if(!state.from)return
  const u=ease((state.elapsed+1)/state.blend)
  if(u>=1){state.from=null;return}
  for(const key of Object.keys(p))p[key]=mix(state.from[key],p[key],u)
}

export class EnemyMotion {
  constructor(){this.cast=new WeakMap()}
  update(e,time,hero,reduced){
    let s=this.cast.get(e)
    if(s?.time===time){
      if(reduced)s.path.length=0
      return s
    }
    if(!s||time-s.time>1){
      s={time,x:e.x,travel:0,speed:0,lag:0,flutter:0,path:[]}
      this.cast.set(e,s)
    }
    if(s.action!==e.act||s.attack!==e.attack){
      s.action=e.act;s.attack=e.attack;s.elapsed=0;s.from=s.pose
      s.blend=e.act==='idle'?6:e.act==='swing'?5:3
      s.path.length=0
    }
    const distance=e.act==='idle'?min(3,abs(e.x-s.x)):0
    s.travel+=distance
    const pace=unit(distance/.38)
    s.speed+=min(.2,max(-.2,pace-s.speed))
    const p=e.type==='dog'?hound(e,s,time):biped(e,s,time,hero)
    const lead=p.x??p.stretch*5
    const accel=s.pose?lead-s.lead:0
    s.flutter=.69*s.flutter-.19*s.lag+.48*accel
    s.lag=min(5,max(-5,s.lag+s.flutter))
    p.drag=s.lag;p.time=time
    s.time=time;s.x=e.x;s.lead=lead;s.elapsed++;s.pose=p
    const activeTrail=e.act==='swing'&&e.attack&&(e.type!=='rifle'||e.attack.kind==='bayonet')&&(
      (e.age>=e.attack.wind-4&&e.age<=e.attack.wind+4)||
      (e.attack.kind==='combo'&&e.age>=e.attack.wind+9&&e.age<=e.attack.wind+18)
    )
    if(!reduced&&p.tip&&activeTrail){
      s.path.unshift(p.tip)
      if(s.path.length>5)s.path.pop()
    }else s.path.length=0
    return s
  }
}
