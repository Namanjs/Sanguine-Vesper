import {unit,mix,ease,range,sample} from './motion-curves.js'
// Hunter choreography in local art pixels. The simulation owns all action
// clocks. Poses, cloth and the blade path advance only on a new simulation tick.
const {abs, sin, cos, min, max, round, PI, hypot} = Math
// Beat, shoulder lead, compression, wrist forward/down from the shoulder,
// blade angle, lead foot, trailing foot and head pitch. Beat 3 is contact.
// The flail falls behind the wrist until the elbow straightens. Hammer
// strikes settle on bent knees. Split blades exchange the leading shoulder.
const chainCast=[
 [0,2,3,9,14,-.38,9,-9,0],[1,-3,7,2,6,1.25,7,-10,-.09],
 [2,-5,5,-4,-7,2.61,11,-10,-.14],[2.55,4,3,10,-3,1.14,15,-10,-.02],
 [3,11,7,16,7,-.03,16,-11,.12],[3.7,12,10,13,12,-.44,16,-11,.18],
 [4.6,5,8,7,17,-.75,13,-9,.15],[5.3,0,5,6,9,.2,11,-10,.05],[6,3,2,10,14,-.4,10,-12,0]]
const maul=[
 [0,2,3,10,13,.34,10,-10,0],[1,-3,9,4,6,1.3,8,-11,-.07],
 [2,-5,4,0,-11,2.12,13,-12,-.18],[2.6,3,3,10,-8,1.28,15,-12,-.04],
 [3,12,12,16,9,-.17,16,-12,.23],[3.5,14,16,12,15,-.43,16,-12,.28],
 [4.4,12,15,10,16,-.43,15,-11,.25],[5.3,3,8,10,13,-.05,12,-11,.1],[6,2,3,10,13,.34,10,-10,0]]
const crossing=[
 [0,2,3,9,12,-.34,10,-11,0],[1,-1,6,4,11,-.77,8,-9,.1],
 [2,1,10,7,13,-.83,12,-9,.17],[3,12,7,17,7,.08,16,-11,.13],
 [3.65,6,3,8,0,1.34,15,-9,0],[4.4,10,8,16,8,-.23,14,-11,.16],
 [5,6,6,11,12,-.6,13,-9,.07],[6,3,2,10,13,-.34,10,-11,0]]
const slash = [
  [0,  3, 2,10,14,-.47, 8,-8,0],
  [1, -2, 5, 6, 8, .66, 7,-9,-.05],
  [2, -4, 4, 3,-4,1.85,10,-9,-.09],
  [3,  9, 6,15, 7,-.02,14,-10,.06],
  [4, 12,10,11,15,-.69,14,-11,.18],
  [5,  7, 7, 5,17,-.61,12,-10,.1],
  [6,  3, 2,10,14,-.47, 8,-8,0]
]
const rising = [
  [0, 3, 2,10,14,-.47, 8,-8,0],
  [1, 1, 7, 3,17,-.52, 8,-10,.11],
  [2,-3,11,-3,20,-.38,11,-10,.16],
  [3, 9, 7,14,12, .09,14,-10,.05],
  [4, 7, 1,10,-8,1.45,13,-9,-.14],
  [5, 1, 3, 4, 1,1.71,10,-9,-.06],
  [6, 3, 2,10,14,-.47, 8,-8,0]
]
const overhead = [
  [0, 3, 2,10,14,-.47, 8,-8,0],
  [1,-5, 7, 9, 4,1.13, 5,-9,-.05],
  [1.75,-7,4, 1,-11,2.53, 7,-9,-.14],
  [2,-6, 3, 2,-12,2.62, 9,-9,-.15],
  [2.6,4, 4,13,-5,1.19,14,-10,-.02],
  [3,12,10,15, 9,-.04,16,-11,.12],
  [4,15,15, 9,16,-.74,16,-12,.31],
  [4.55,14,14,8,17,-.69,16,-12,.25],
  [5, 8,10, 4,16,-.53,13,-10,.16],
  [6, 3, 2,10,14,-.47, 8,-8,0]
]
const greatCleave = [
  [0, 3, 2,10,14,-.28, 8,-8,0],
  [1,-7, 6, 4, 2,1.42, 4,-10,-.08],
  [1.8,-9, 3,-3,-12,2.78, 6,-10,-.18],
  [2.1,-8, 4,-1,-11,2.68, 9,-10,-.15],
  [2.7, 6, 6,14,-3,1.02,15,-11,0],
  [3,14,12,17,10,-.16,17,-12,.16],
  [4,16,16,10,17,-.82,17,-13,.34],
  [5, 9,10, 4,16,-.52,13,-10,.15],
  [6, 3, 2,10,14,-.28, 8,-8,0]
]
const airCleave = [
  [0, 5, 6, 8, 8, .55,10,-10,.05],
  [1.5,-4, 4, 2,-9,2.35, 9,-11,-.12],
  [3,11, 8,16, 8,-.22,12,-11,.14],
  [4.2,10,10,10,15,-.76,11,-10,.22],
  [6, 5, 6, 8,11,-.32,10,-10,.06]
]
const lunge = [
  [0, 3, 3, 8,14,-.35, 8,-8,0],
  [1,-3, 7, 1,10, .65, 6,-9,.08],
  [2, 0, 9, 3, 3,1.43, 9,-9,.02],
  [3,13, 8,16, 5, .02,16,-12,.1],
  [4,16,10,14,11,-.31,17,-13,.16],
  [5, 7, 6, 8,13,-.15,11,-11,.08],
  [6, 3, 2,10,14,-.47, 8,-8,0]
]
// Close-morph retreating disengage slash: pulls body back while sweeping blade down-closed
const retreatSlash = [
  [0, 3, 3,10,12, .25, 9,-8,0],
  [1,-2, 6,12, 8, .95, 8,-10,-.08],
  [2,-6, 8,15, 7, .12, 6,-13,-.14],
  [3,-5, 7,12,13,-.58, 9,-14,-.08],
  [4.5,-2, 5,10,14,-.52,10,-11,0],
  [6, 3, 2,10,14,-.47, 8,-8,0]
]
// Greatblade Silver: crisp horizontal fencing lunge thrust straight through the point!
const duelThrust = [
  [0, 3, 2,10,14,-.28, 8,-8,0],
  [1,-4, 6, 0,11, .08, 6,-10,-.04],
  [2,-5, 8,-2,10, .05, 8,-11,-.02],
  [3,14, 9,19, 9, .04,17,-13,.08],
  [4,15,10,18,10, .02,17,-13,.1],
  [5, 7, 6,11,13,-.14,11,-10,.04],
  [6, 3, 2,10,14,-.28, 8,-8,0]
]
// Extended Saw Cleaver: wide horizontal crowd-sweeping pole arc
const cleaverSweep = [
  [0, 3, 2,11,11, .21, 8,-8,0],
  [1,-5, 6, 2,16,-.72, 6,-10,.06],
  [2,-7, 7,-4,14,-.42, 8,-10,.1],
  [3,12, 7,18, 9, .18,16,-11,.08],
  [4,13, 6,15, 3, .85,15,-11,-.04],
  [5, 6, 4,11, 8, .48,11,-9,0],
  [6, 3, 2,11,11, .21, 8,-8,0]
]
// Extended Saw Cleaver: high vertical overhead snipe (reaches airborne & perched foes!)
const cleaverVert = [
  [0, 3, 2,11,11, .21, 8,-8,0],
  [1,-4, 5, 4, 2,1.35, 6,-9,-.08],
  [2,-6, 2,-2,-12,2.42, 8,-10,-.16],
  [3,11, 7,16,-2, .52,15,-11,.04],
  [4,14,12,12,14,-.54,16,-12,.22],
  [5, 7, 7, 8,13,-.22,12,-10,.1],
  [6, 3, 2,11,11, .21, 8,-8,0]
]
// Reliquary 2H Light: wide weighty cathedral greatsword horizontal sweep
const greatSweep = [
  [0, 3, 2,11,11, .74, 8,-8,0],
  [1,-6, 7, 0,14,-.55, 5,-10,.08],
  [2,-8, 9,-5,15,-.75, 7,-11,.12],
  [3,13, 9,17, 7, .12,16,-12,.1],
  [4,11, 5,13,-4,1.22,15,-11,-.08],
  [5, 5, 4, 9, 6, .95,11,-9,0],
  [6, 3, 2,11,11, .74, 8,-8,0]
]

// These actions use literal 60 Hz ticks. The pistol fires on the first
// tick, the vial takes effect on 19, and the execution connects on 19.
const actions = {
  step:[
    [0, 6, 7, 6,15,-.25, 9,-10,.11],
    [3,13,14,-5,16, .04, 5,-15,.22],
    [8,16,11,-9,13, .15,13,-17,.13],
    [12,13,12, 1,16,-.12,17,-12,.22],
    [15, 9,15, 9,13,-.26,14,-10,.28],
    [18, 5, 7,10,12,-.22,10,-9,.12],
    [22, 3, 2,10,14,-.47, 8,-8,0]
  ],
  backstep:[
    [0, 2, 5, 8,14,-.35, 9,-9,.05],
    [3,-5,10,12,11,-.12,12,-13,-.12],
    [8,-7, 8,13,10, .05, 8,-16,-.15],
    [12,-2,10,10,13,-.25,11,-12,.06],
    [16, 3, 2,10,14,-.47, 8,-8,0]
  ],
  gun:[
    [0, 4, 4, 4,17,-.35,10,-9,0],
    [3,-4, 7, 1,18,-.3,10,-9,-.15],
    [9, 1, 4, 4,16,-.22,10,-9,.02],
    [14,3, 3, 5,17,-.31,10,-9,.06],
    [22,3, 2,10,14,-.47,8,-8,0]
  ],
  execute:[
    [0,3,2,10,14,-.47,8,-8,0],[8,-3,5,0,13,1.2,7,-8,-.1],
    [15,-6,8,-6, 7,2.32,9,-9,.07],[19,11,10,12,7,.1,14,-11,.22],
    [23,13,12,11,8,-.06,14,-11,.27],[30,11,11,10,8,.04,14,-11,.2],
    [34,-3,4,-2,6,1.6,11,-10,-.1],[40,-5,3,2,1,2.2,10,-9,-.17],
    [54,3,2,10,14,-.47,8,-8,0]
  ],
  hurt:[
    [0,0,4,7,14,-.1,8,-8,0],[3,-8,7,2,10,.79,9,-11,-.24],
    [7,-5,9,3,15,.34,9,-11,-.06],[11,4,8,6,17,-.32,10,-9,.17],
    [17,3,2,10,14,-.47,8,-8,0]
  ],
  dead:[
    [0,0,4,7,14,.1,8,-8,0],[6,-8,6,1,10,1.2,8,-9,-.3],
    [14,0,12,7,16,-.1,10,-9,.22],[22,6,22,7,17,-.21,12,-8,.45],
    [29,8,20,6,17,-.18,12,-8,.35],[44,14,25,9,17,0,12,-8,.75]
  ],
  heal:[
    [0,3,2,10,14,-.47,8,-8,0],[9,6,6,5,17,-.24,9,-9,.19],
    [18,2,4,3,18,-.38,9,-9,-.13],[23,-2,2,3,17,-.29,9,-9,-.25],
    [32,5,6,6,16,-.39,9,-9,.16],[41,3,2,10,14,-.47,8,-8,0]
  ],
  sacrifice:[
    [0,3,2,10,14,-.47,8,-8,0],[5,1,3,5,6,1.52,8,-9,-.05],
    [11,8,9,2,10,1.91,9,-9,.27],[17,7,7,4,12,1.66,10,-10,.15],
    [29,3,2,10,14,-.47,8,-8,0]
  ],
  bomb:[
    [0,3,2,10,14,-.47,8,-8,0],[6,-5,5,7,16,-.27,7,-9,-.13],
    [10,6,4,2,17,-.19,12,-10,.03],[15,10,8,-1,18,-.31,12,-10,.19],
    [30,3,2,10,14,-.47,8,-8,0]
  ],
  shift:[
    [0,3,2,10,14,-.47,8,-8,0],[3,5,5,10,10,.43,9,-8,.14],
    [6,-1,4,7,4,1.38,9,-9,-.07],[8,-3,2,6,3,1.63,9,-9,-.1],
    [12,4,5,12,11,.26,10,-9,.1],[15,3,2,10,14,-.47,8,-8,0]
  ],
  // 2H Reliquary Pommel Guard / Perfect Deflect: blade locked vertically in front of mask & chest
  guard:[
    [0, 2, 4,10,12, .74, 9,-9,0],
    [4, 5, 8,14,14,1.46,12,-11,.08],
    [14,5, 8,14,14,1.48,12,-11,.08],
    [21,4, 6,12,13,1.15,10,-10,.04],
    [26,3, 2,11,11, .74, 8,-8,0]
  ],
  // Charged Heavy Hold: coiled deep back-load trembling with tension until steel glint!
  heavyCharge:[
    [0, 3, 2,10,14,-.35, 8,-8,0],
    [10,-6, 8, 2, 2,1.65, 5,-10,-.10],
    [24,-9,11,-4,-9,2.55, 6,-12,-.18],
    [38,-10,12,-5,-10,2.65,6,-12,-.20]
  ],
  // Crushing Plunging Attack: knees tucked, weapon driven straight downward toward the stones!
  plunge:[
    [0, 5, 6,10, 4, .85,10,-10,.08],
    [6, 9, 8,14,14,-.95,11,-11,.24],
    [60,11,10,15,16,-1.18,12,-11,.30]
  ],
  // Fire Paper Ignition: swift ceremonial wipe along the blade edge!
  paper:[
    [0, 3, 2,10,14,-.35, 8,-8,0],
    [7, 5, 6,13,10, .35,10,-9,.10],
    [13,4, 5,15, 7, .75,11,-9,.04],
    [24,3, 2,10,14,-.35, 8,-8,0]
  ],
  // Tiny Music Box: raised hand winding the brass lullaby box
  musicBox:[
    [0, 3, 2,10,14,-.47, 8,-8,0],
    [8, 1, 3, 6,17,-.55, 9,-9,.06],
    [24,1, 3, 6,17,-.55, 9,-9,.06],
    [34,3, 2,10,14,-.47, 8,-8,0]
  ]
}

// One foot is planted for the first 22 pixels of a 48 pixel cycle.
// During flight the heel leads, the toe drags, then the leg reaches.
const flight=[[22,-11,0,0],[26,-13,5,-.55],[31,-9,10,-.83],[37,1,8,-.45],
  [42,9,5,.04],[46,12,2,.16],[48,11,0,0]]
function foot(distance) {
  const d=distance%48
  return d<=22 ? [11-d,0,0] : sample(flight,d)
}
function beat(f,wind,span) {
  if(f<wind-3)return 2*f/max(1,wind-3)
  if(f<=wind+3)return 3+(f-wind)/3
  return 4+2*(f-wind-3)/max(1,span-wind-3)
}
const gunArm=[[0,17,8,0],[3,14,2,.55],[9,17,6,.05],[14,17,7,.06],[19,16,8,.31],[22,18,4,.82]]
const throwArm=[[0,6,15,0],[6,-8,-6,0],[9,7,-2,0],[10,12,3,0],[14,17,12,0],[30,6,16,0]]
const vialArm=[[0,6,15,0],[8,8,14,0],[15,10,0,0],[19,7,-3,0],[25,8,-2,0],[34,10,13,0],[41,6,16,0]]
const channels=['lean','drop','reach','down','angle','front','back','pitch','heel','rear','toe','spur','support','lower','air','twist']

export function weaponLength(blade, lock) {
  const prog = lock / 6
  return blade ? 42 + round(21 * prog) : 11 + round(12 * prog) + (prog >= .6 ? 31 : 26) - 1
}

export class HunterMotion {
  constructor(){
    this.path=[]
    this.travel=0
    this.speed=0
    this.flare=0
    this.lag=0
  }
  update(h,time,reduced=false){
    const reset=h!==this.hero || abs(this.x-h.x)>80
    if(!reset && time===this.time)return this.pose
    const prev=reset?null:this.pose
    const f=h.age, m=h.act, swing=m==='swing', a=h.attack
    const shifted=m==='shift', transform=shifted || (swing && a.morph)
    const airborne=h.offset>1&&m!=='climb'&&(h.vy!==0||!h.onLedge)
    const poseKey=m==='step'&&h.backstep?'backstep':m==='idle'&&h.crouch?'crouch':m==='idle'&&airborne?'jump':m
    const fresh=!prev || poseKey!==this.action || f<this.age || (swing && a!==this.attack)
    if(fresh){
      this.from=prev
      this.elapsed=0
      this.path.length=0
    }
    const delta=reset ? 0 : abs(h.x-this.x)
    if(reset){this.speed=0;this.flare=0;this.lag=0;this.travel=0}
    if(m==='idle'&&!airborne&&!h.crouch)this.travel+=delta
    const lost=this.speed
    const pace=m==='idle'&&!airborne&&!h.crouch?unit(delta/2.1):0
    this.speed+=min(.27,max(-.24,pace-this.speed))
    this.time=time;this.hero=h;this.action=poseKey;this.age=f;this.attack=a;this.x=h.x
    const step=this.travel*PI/24, speed=this.speed
    const inhale=sin(time*.058), bounce=cos(2*step+.3)
    const blade=!!h.wpn, ext=h.ext
    const rest=blade ? (ext ? .74 : -.28) : (ext ? .21 : -.47)
    let lean=2.6,drop=2.2,reach=ext?11:10,down=ext?11:14.5,angle=rest
    let front=10,back=-12,pitch=0,heel=0,rear=0,toe=0,spur=0
    let support=6,lower=16,pistol=0,air=0,twist=0
    if(m==='idle'&&h.crouch){
      // Deep low duck under bullets: compact knee bend, forward tuck, cloak sweeping low
      lean=8.2;drop=15.4-.35*inhale;pitch=.17+.02*inhale
      front=12;back=-10.5;heel=0;rear=1.5;toe=0;spur=-.28
      reach=10.5;down=8.5;angle=blade?-.35:-.52
      support=15.5;lower=6.2;pistol=.86;air=4
    } else if(m==='idle'&&airborne){
      // Dynamic airborne jump/fall pose: tucked lead knee, trailing back boot, streaming cape
      const risingAir=h.vy>.4
      lean=risingAir?6.2:3.8;drop=risingAir?7.5:4.2;pitch=risingAir?-.08:.12
      front=risingAir?11:9.5;back=risingAir?-11.5:-12.5
      heel=risingAir?10.5:5.5;rear=risingAir?5.5:11.5
      toe=risingAir?-.38:.14;spur=risingAir?-.55:-.38
      reach=ext?10:8.5;down=ext?9:11.5;angle=rest+(risingAir?.22:-.18)
      support=16.5;lower=5.5;pistol=.75;air=risingAir?17:19
    } else if(m==='idle'){
      const [x,y,r]=foot(this.travel), [u,v,s]=foot(this.travel+24)
      front=mix(front,x+1,speed);back=mix(back,u-1,speed)
      heel=speed*y;rear=speed*v;toe=speed*r;spur=speed*s
      twist=sin(step+.25)*speed
      lean+=(4.8+.85*sin(step*2))*speed
      drop=2.2-.85*inhale*(1-speed)+speed*(1.8+2.15*sin(2*step))
      reach+=speed*(-3-5*cos(step))+.35*inhale
      down+=speed*(1.6*bounce-1)-.7*inhale
      angle+=speed*(.17*sin(step-.72)-.08)+.036*sin(time*.058-.75)
      support=18.5+speed*(1.3*cos(step)-1)
      lower=3.8+speed*(.6+1.7*sin(step))-.5*inhale
      pistol=.82+.035*inhale+.09*twist
      pitch=speed*(.065+.035*bounce)+.022*inhale
      air=11*speed
      const brake=max(0,lost-pace),fatigue=unit((22-h.sp)/22),limp=unit((34-h.hp)/24)
      lean+=brake*5+fatigue*2+limp*1.4
      drop+=fatigue*(1.65+1.15*sin(time*.23))+limp*speed*max(0,sin(step))*3
      pitch+=brake*.13+fatigue*.08
      down+=brake*3;rear*=1-limp*.35;air+=brake*4
      if(h.wpn===3){lean-=2.4;angle+=.58;down+=2}
      if(h.wpn===4){angle-=.24;support+=2;lower+=4}
      const land=range(h.landing||0,0,8)
      drop+=land*6;lean+=land*2;pitch+=land*.12
      down+=land*2;air+=land*5
      if(ext){lean-=1.4;down+=1.2*bounce*speed;angle-=.08*speed}
    } else if(m==='climb'){
      const phase=h.y*PI/18
      lean=1+sin(phase)*1.3;drop=5+cos(phase*2)*1.25
      pitch=h.climbing<0?-.22:h.climbing>0?.24:0
      front=3+cos(phase)*3;back=2-cos(phase)*3
      heel=8+sin(phase)*8;rear=16-heel
      reach=6+cos(phase)*2;down=-1+sin(phase)*10
      support=6-cos(phase)*2;lower=-1-sin(phase)*10
      twist=cos(phase)
    } else if(swing || actions[poseKey]){
      const strong=swing && (a.heavy || h.combo===2)
      const swingTables={air:airCleave,lunge,retreat:retreatSlash,thrust:duelThrust,
        cleaverSweep,cleaverVert,greatSweep,greatCleave,overhead,rising,slash}
      const bespoke=swing&&!a.morph&&!a.air&&!a.thrust&&(
        h.wpn===2?chainCast:h.wpn===3&&a.heavy?maul:h.wpn===4&&h.ext?crossing:null)
      const keys=swing
        ? bespoke||(swingTables[a.style] || (a.air ? airCleave : a.morph ? lunge : strong ? overhead : a.reverse ? rising : slash))
        : actions[poseKey]
      const t=swing ? beat(f,a.wind,h.span) : shifted?15*f/max(1,h.span):f
      const end=keys[keys.length-1][0]
      const guard=swing ? max(1-range(t,0,1),range(t,5,6))
        : m==='dead'?0:max(1-range(t,0,3),range(t,end*.72,end))
      const [l,c,x,y,r,lead,trail,nod]=sample(keys,t)
      lean=l;drop=c;front=lead;back=trail;pitch=nod
      reach=mix(x,reach,guard);down=mix(y,down,guard);angle=mix(r,rest,guard)
      if(m==='gun'){
        const ready=range(f,15,22)
        angle=mix(-.32,rest,ready)
        reach=mix(5,reach,ready)
        down=mix(18,down,ready)
        if(h.crouch){drop+=10;lean+=4}
      }
      if(swing){
        const load=range(t,0,1.9)*(1-range(t,2,3))
        const drive=range(t,2,3.2)*(1-range(t,4.4,6))
        if(a.air){
          heel=9;rear=7;toe=-.3;spur=-.45;air=18
        }else{
          heel=load*(strong?4:2)
          rear=drive*3;spur=-drive*.43
          air=drive*(strong?14:10)+load*3
        }
        if(a.technique==='cleaver'){drop+=9*drive;angle-=.32*drive;lean+=drive*2}
        if(a.technique==='cleaverExt'){reach+=3*drive;lean-=range(t,3,4)*(1-range(t,4,6))*6}
        if(a.technique==='silver'){const pull=range(t,3.5,4.8)*(1-range(t,5,6));heel+=6*pull;lean-=6*pull;air+=7*pull}
        if(a.technique==='reliquary'){drop+=5*drive;front+=2*drive;rear=0;heel=0}
        if(h.wpn===3){lean-=load*3;drop+=drive*3;rear*=.4}
        if(h.wpn===4){support+=load*6-drive*4;lower-=load*5;air+=drive*3}
        twist=drive-load
        support+=drive*6;lower-=drive*8
        if(ext&&h.wpn!==4){support=reach-3;lower=down+2}
        if(blade && !ext && !strong && !a.reverse && !a.morph && !a.air){
          angle-=load*.54
          reach+=drive*1.2
        }
      } else if(m==='step'){
        if(h.backstep){
          const hop=range(f,0,4)*(1-range(f,9,14))
          heel=4*hop;rear=7*hop;toe=.2*hop;spur=-.45*hop;air=15*hop
          support=16;lower=6;pistol=.75
        }else{
          const fly=range(f,0,4)*(1-range(f,11,15))
          heel=7*fly;rear=9*range(f,0,6)*(1-range(f,10,19))
          toe=-.48*fly;spur=-.67*fly;air=19*range(f,0,4)*(1-range(f,12,22))
          support+=fly*8;lower-=fly*11
        }
      } else if(m==='gun'||m==='heal'||m==='bomb'||m==='paper'||m==='musicBox'){
        ;[support,lower,pistol]=sample(m==='gun'?gunArm:m==='bomb'?throwArm:vialArm,min(f,m==='paper'?24:m==='musicBox'?34:41))
      } else if(m==='plunge'){
        heel=10;rear=9;toe=-.35;spur=-.5;air=19
      } else if(m==='heavyCharge'&&h.chargeTicks>=24){
        lean+=sin(time*1.8)*.7 // subtle high-tension charge tremor
      } else if(shifted){
        const grip=range(t,0,5)*(1-range(t,9,15))
        support=mix(support,reach+3,grip);lower=mix(lower,down,grip)
      } else if(m==='execute'){
        const brace=range(f,6,16)*(1-range(f,31,43))
        const impact=range(f,15,19)*(1-range(f,25,34))
        const pull=range(f,29,35)*(1-range(f,36,49))
        if(h.target?.type==='dog'){
          drop+=11*brace;angle-=.58*impact;pitch+=.24*brace
        }else if(h.target?.boss||h.target?.type==='troll'){
          drop+=5*brace-11*impact;angle+=.52*impact;pitch-=.18*impact
          rear=4*impact;spur=-.38*impact
        }else{twist=impact-pull;pitch+=.12*impact}
        // Different silhouettes, with the same contact and extraction ticks.
        const windup=range(f,2,14)*(1-range(f,15,19))
        const sweep=range(f,19,25)*(1-range(f,29,37))
        if(h.wpn===1){
          angle=mix(angle,-.1+.28*pull,brace)
          lean-=4*windup;reach+=4*impact;front+=3*impact
          lower+=5*windup;pitch-=.12*sweep
        }else if(h.wpn===2){
          angle+=.9*windup-.56*sweep;lean-=3*windup
          reach-=6*sweep;twist-=1.6*sweep;down+=5*pull
        }else if(h.wpn===3){
          angle=mix(angle,1.88,windup)-.48*impact
          drop+=6*sweep-8*windup;rear=6*windup;lean+=3*impact;front+=3*sweep
        }else if(h.wpn===4){
          angle-=.8*windup+.43*sweep
          support+=5*impact;lower-=5*impact;twist+=2*pull;rear+=3*sweep
          pitch-=.14*pull;lean-=3*pull
        }else{
          const rip=sin(f*2.4)*sweep
          reach+=rip*2;angle+=rip*.13;lean+=rip;air+=3*sweep
        }
        lean-=pull*4;heel=3*pull;front-=4*pull
        support+=range(f,3,10)*(1-range(f,32,41))*8
        lower-=range(f,3,10)*(1-range(f,32,41))*11
        air+=12*range(f,15,19)*(1-range(f,23,35))
      }
    }
    if(m==='idle'&&!airborne&&!h.crouch){
      const stride=sin(step)*speed
      if(h.wpn===1){angle+=ext?.14:.26;lean-=1.3;front+=1.5;reach+=2}
      if(h.wpn===2){angle-=ext?.25:.15;down+=3;reach+=2;twist+=stride*.3}
      if(h.wpn===3){front+=2;back-=2;drop+=1.8;pitch+=.07;angle+=stride*.07}
      if(h.wpn===4){lean+=2.5;front+=2;back-=1;drop+=2;pitch+=.12;twist-=.6}
    }
    const p={lean,drop,reach,down,angle,front,back,pitch,heel,rear,toe,spur,
      support,lower,pistol,air,twist,blade,ext,time}
    p.lock=ext?6:0
    if(transform && this.from){
      if(blade===this.from.blade){
        const travel=shifted?range(f,3,11):range(f,0,5)
        p.lock=round(mix(this.from.lock,p.lock,travel))
      } else if(f<h.span*.45){
        p.blade=this.from.blade
        p.lock=this.from.lock
      }
    }
    if(this.from && m!=='gun'){
      const blendSpan=poseKey==='crouch'||poseKey==='jump'?3:m==='idle'?5:m==='step'||m==='hurt'?2:4
      const u=ease((this.elapsed+1)/blendSpan)
      if(u<1)for(const key of channels)p[key]=mix(this.from[key],p[key],u)
    }
    this.elapsed++
    const accel=prev?p.lean-prev.lean:0
    this.lag=.72*this.lag+max(0,lost-pace)*.65+(.18*(p.air-this.flare)+accel*.35)
    this.flare=min(19,max(-1,this.flare+this.lag))
    p.drift=this.flare
    p.flutter=min(4,max(-4,this.lag))
    p.hip=p.lean*.36-p.twist*1.25
    p.hipV=29.5-p.drop*.59
    p.shV=round(47-p.drop)
    p.arm=p.lean-4.2+p.twist*2
    const dx=p.lean+p.reach-p.arm, dy=2-p.down
    const fit=min(1,21.37/max(.01,hypot(dx,dy)))
    p.grip=p.arm+dx*fit;p.gripV=p.shV-2+dy*fit
    const length=h.wpn===2?(ext?74:38):h.wpn===3?(ext?58:39):h.wpn===4?(ext?29:33):weaponLength(p.blade,p.lock)
    p.length=length
    p.angle=max(p.angle,-Math.asin(unit((p.gripV-4)/length)))
    p.brace=h.wpn!==2&&h.wpn!==4&&(swing||shifted||m==='idle'||m==='guard'||m==='execute'||m==='heavyCharge'||m==='plunge') && p.lock>=4 && !h.crouch
    if(p.brace){
      const sign=p.blade?-1:1
      const x=p.grip-p.lean-3.2,y=p.gripV-p.shV+1.5
      const along=sign*(x*cos(p.angle)+y*sin(p.angle))
      const limit=Math.sqrt(max(0,19.36**2-x*x-y*y+along*along))-along
      const span=sign*min(8.75,max(0,limit))
      p.support=p.grip-p.lean+span*cos(p.angle)
      p.lower=p.shV-p.gripV-span*sin(p.angle)
    }
    const activeEnd=swing?a.wind+(a.heavy||h.ext?5:4):0
    if(swing && !reduced && f>=a.wind-3 && f<=activeEnd+1){
      const x=h.x+h.d*p.grip, y=h.y-h.offset-p.gripV
      this.path.unshift({x:x+cos(p.angle)*length*h.d,y:y-sin(p.angle)*length,
        u:cos(p.angle)*h.d,v:-sin(p.angle)})
      if(this.path.length>5)this.path.pop()
    } else this.path.length=0
    this.pose=p
    return p
  }
}
