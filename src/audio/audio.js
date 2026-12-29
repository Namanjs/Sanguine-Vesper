// Adaptive procedural Gothic score and distinct synthesized SFX.
// SFX and Music buses route independently to master output.
import {makeRng} from '../../engine/core/rng.js'
export class Cathedral {
 constructor(settings){
  this.settings=settings;this.next=0;this.beat=0;this.phase=-1;this.bossId=null;this.inside=null;this.paused=false
  this.rand=makeRng(956)
 }
 get now(){return this.scoreAt??this.ctx.currentTime}
 unlock(output){
  if(this.ctx){if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});return}
  if(!globalThis.AudioContext&&!output)return
  const c=this.ctx=output||new AudioContext(),compress=c.createDynamicsCompressor()
  this.bus=c.createGain();this.music=c.createGain()
  // Independent routing: muting SFX never silences Music and vice versa
  this.bus.connect(compress);this.music.connect(compress);compress.connect(c.destination)
  const echo=c.createDelay(.6),regen=c.createGain(),damp=c.createBiquadFilter()
  echo.delayTime.value=.238;regen.gain.value=.2;damp.frequency.value=1850
  this.roomEcho={echo,regen,damp}
  this.bus.connect(echo);echo.connect(damp);damp.connect(regen);regen.connect(echo);regen.connect(compress)
  let b=this.buffer=c.createBuffer(1,c.sampleRate*3,c.sampleRate),d=b.getChannelData(0)
  for(let i=0;i<d.length;i++)d[i]=this.rand()*2-1
  const rain=this.rain=c.createGain(),source=c.createBufferSource(),filter=c.createBiquadFilter()
  source.buffer=b;source.loop=true;filter.type='bandpass';filter.frequency.value=2180;filter.Q.value=.42
  rain.gain.value=0
  source.connect(filter);filter.connect(rain);rain.connect(this.bus);source.start()
  this.set();this.next=this.now;this.sync()
 }
 set(){
  if(!this.ctx)return
  const t=this.now
  const sVol=this.settings.sound?(this.settings.sfxVol??1):0
  const mVol=this.settings.music?(this.settings.musicVol??1):0
  this.bus.gain.setTargetAtTime(.56*sVol,t,.02)
  this.music.gain.setTargetAtTime(.44*mVol,t,.05)
 }
 tone(hz,end,amp,len,type='sine',delay=0,music=false,attack=.006,cutoff=1800){
  const c=this.ctx,t=this.now+delay,src=type==='noise'?c.createBufferSource():c.createOscillator()
  const env=c.createGain(),filter=c.createBiquadFilter()
  if(type==='noise'){
   src.buffer=this.buffer;src.loop=true;filter.type='bandpass';filter.Q.value=.68
   filter.frequency.setValueAtTime(maxHz(hz),t);filter.frequency.exponentialRampToValueAtTime(maxHz(end),t+len)
  }else{
   src.type=type;src.frequency.setValueAtTime(maxHz(hz),t);src.frequency.exponentialRampToValueAtTime(maxHz(end),t+len)
   filter.frequency.value=cutoff
  }
  env.gain.setValueAtTime(.0001,t);env.gain.linearRampToValueAtTime(amp,t+attack);env.gain.exponentialRampToValueAtTime(.0001,t+len)
  src.connect(filter);filter.connect(env)
  if(!music&&this.pan&&c.createStereoPanner){
   const ear=c.createStereoPanner();ear.pan.value=this.pan
   env.connect(ear);ear.connect(this.bus)
  }else env.connect(music?this.music:this.bus)
  src.start(t);src.stop(t+len+.04)
 }
 sync(phase=0,inside=false,bossId=null,paused=false){
  const c=this.ctx;if(!c)return
  let t=this.now
  if(phase!==this.phase||bossId!==this.bossId){this.beat=0;this.next=t+.02;this.phase=phase;this.bossId=bossId}
  if(inside!==this.inside||paused!==this.paused){
   const targetRain=paused?0:(inside?.009:.031)
   this.rain.gain.setTargetAtTime(targetRain,t,.14)
   this.inside=inside;this.paused=paused
  }
  if(paused)return
  if(this.next<t-.3)this.next=t
  while(this.next<t+.18){
   const beat=this.beat++,d=Math.max(0,this.next-t)
   if(!phase){
    // Haunting cathedral cello/organ exploration drone
    const step=.85
    if(beat%4===0){
     const root=[55,51.91,55,46.25,55,49,58.27,51.91][Math.floor(beat/4)%8]
     for(let [v,a] of [[1,.14],[1.007,.07],[1.5,.04],[2.01,.06],[3,.04],[4.76,.018]]){
      this.tone(root*v,root*v*.993,a,6.9,v===1?'sawtooth':'sine',d,true,1.32,320)
     }
     this.tone(310,124,.028,6.9,'noise',d,true,.8)
    }
    this.next+=step
   }else if(bossId==='valen'){
    // Father Valen: frantic 6/8 hunter duel strings -> feral werewolf ostinato in Phase 2
    const step=phase===2?.145:.195,n=beat%12
    if(beat%12===0){
     const root=[65.41,61.74,58.27,55,65.41,73.42,61.74,55][Math.floor(beat/12)%8]
     for(let [v,a] of [[1,.13],[1.5,.05],[2,.055]]){
      this.tone(root*v,root*v*.996,a,step*11,'sawtooth',d,true,.12,phase===2?640:420)
     }
    }
    // Driving duel percussion (accent on 0, 3, 6, 9; frantic feral double-hits in P2)
    if(n%3===0||(phase===2&&[1,4,7,10,11].includes(n))){
     const heavy=n===0||n===6
     this.tone(heavy?138:102,42,heavy?.42:.22,.34,'sine',d,true)
     this.tone(heavy?920:1450,180,heavy?.2:.11,.18,'noise',d,true)
    }
    // Bowed hunter cello/viola arpeggio figure
    const scale=phase===2?[130.81,155.56,185,196,155.56,138.59]:[130.81,155.56,196,174.61,155.56,146.83]
    const f=scale[n%scale.length]
    this.tone(f,f*.995,.052,step*1.65,'sawtooth',d,true,.025,phase===2?1350:840)
    if(phase===2&&n%4===0)this.tone(f*2.01,f*1.98,.03,step*2.5,'triangle',d,true,.04,1600)
    this.next+=step
   }else if(bossId==='malakor'){
    // Archbishop Malakor: Haunted Spanish-Baroque Cathedral Organ + Spectral Choir + Bell Toll!
    const step=phase===2?.16:.26,n=beat%16
    if(beat%8===0){
     const root=[49,55,51.91,46.25,49,58.27,55,43.65][Math.floor(beat/8)%8]
     // Massive cathedral pipe organ bass + spectral vowel choir chord
     for(let [v,a] of [[1,.15],[2,.075],[2.99,.05],[4,.035]]){
      this.tone(root*v,root*v*.995,a,step*14,v===1?'sawtooth':'triangle',d,true,.16,phase===2?760:440)
     }
     // Ethereal minor choir cluster
     for(let ch of [root*6,root*7.13,root*8.98])this.tone(ch,ch*1.003,.026,step*12,'sine',d,true,.35,1400)
    }
    if(n===0||n===8||(phase===2&&[4,12,14].includes(n))){
     this.tone(108,32,n%8===0?.44:.25,.62,'sine',d,true)
     this.tone(480,72,.28,.38,'noise',d,true)
    }
    // Descending Baroque choir soprano melody & cathedral chimes
    const sop=[293.66,311.13,261.63,246.94,293.66,349.23,311.13,220][n%8]
    if(n%2===0||phase===2)this.tone(sop*(phase===2?1.5:1),sop*(phase===2?1.49:.995),.038,step*2.3,'triangle',d,true,.06,1550)
    if(n===0)for(let k of [1,1.5,2.7])this.tone(587.33*k,585*k,.025/k,1.6,'sine',d,true,.01)
    this.next+=step
   }else{
    // Cleric Abomination: colossal cathedral pipe organ + funeral timpani
    const step=phase===2?.176:.242,n=beat%16
    if(beat%8===0){
     const root=[55,51.91,49,46.25,55,58.27,51.91,46.25][Math.floor(beat/8)%8]
     for(let [v,a] of [[1,.15],[1.008,.08],[1.5,.055],[2,.065],[3,.048],[4.24,.025]]){
      this.tone(root*v,root*v*.992,a,step*14,v<=1.5?'sawtooth':'sine',d,true,.2,phase===2?540:360)
     }
    }
    if([0,3,6,8,12,14].includes(n)||(phase===2&&n%2===1)){
     const a=n%4===0?.46:.24
     this.tone(118,36,a,.58,'sine',d,true);this.tone(580,78,a*.36,.42,'noise',d,true)
    }
    const k=[110,110,164.82,116.54,110,155.56,123.47,103.83][n%8]
    for(let f of [k,k*1.008,k*1.5])this.tone(f,f*.992,.042,step*2.1,'sawtooth',d,true,.05,phase===2?1180:660)
    if(n%4===0)this.tone(k*3.16,k*3.18,.024,1.38,'triangle',d,true,.24)
    this.next+=step
   }
  }
 }
 space(room){
  if(!this.ctx||this.chamber===room)return
  this.chamber=room
  const {echo,regen,damp}=this.roomEcho
  const [delay,tail,filter]=[[.32,.38,1400],[.106,.35,960],[.15,.3,2850],[.24,.09,3200],[.43,.32,2050]][room]||[.238,.2,1850]
  echo.delayTime.setTargetAtTime(delay,this.now,.06)
  regen.gain.setTargetAtTime(tail,this.now,.08)
  damp.frequency.setTargetAtTime(filter,this.now,.08)
 }
 play(name,position=0,weight=5){
  this.pan=Math.max(-.86,Math.min(.86,position))
  if(!this.ctx||!this.settings.sound)return
  const voice=(...args)=>this.tone(...args)
  const noise=(a,b,g,l,d=0)=>voice(a,b,g,l,'noise',d)
  const boom=(n=.55)=>{voice(148,29,n,.65);noise(760,88,n*.55,.46)}
  const metal=(f,g=.1,l=1,d=0)=>{for(let k of [1,1.51,2.72,4.22])voice(f*k,f*k*.993,g/k,l,'sine',d+.003*k)}
  switch(name){
   case 'select':metal(440,.11,.55);voice(660,654,.045,.32,'triangle',.015);break
   case 'tick':metal(690,.05,.15);break
   case 'level':
    metal(293.66,.15,2.2,0);metal(369.99,.12,2.0,.08);metal(440,.14,2.4,.16);break
   case 'dream':
    metal(246.94,.16,2.8,0);metal(369.99,.07,2.3,.06);noise(620,240,.08,.9);break
   case 'travel':
    noise(320,1150,.22,.48);metal(311,.13,1.6,.04);break
   case 'serration':noise(2900,190,.22,.19);noise(1340,360,.16,.11,.065);break
   case 'steel':metal(804,.105,.63);noise(3200,220,.12,.16);break
   case 'splinter':noise(2700,240,.27,.18);noise(860,170,.17,.21,.09);boom(.17);break
   case 'links':for(let i=0;i<4;i++)metal(653+i*159,.06,.32,.04*i);break
   case 'forge':metal(525,.15,1.45);metal(897,.08,.94,.12);boom(.3);break
   case 'anvil':metal(129,.14,.9);boom(.42);break
   case 'wail':voice(437,287,.038,2.7,'triangle',0,false,.59,720);voice(449,301,.024,2.95,'triangle',.09,false,.64,700);break
   case 'gearClick':metal(386,.046,.22);noise(830,110,.085,.09);break
   case 'undertow':noise(127,460,.113,2.2);noise(640,120,.105,2.1,.44);break
   case 'desperation':
    if(this.bossId==='cleric'){metal(89,.38,3);metal(193,.15,2,.17)}
    else if(this.bossId==='valen'){voice(118,486,.21,1.2,'sawtooth',0,false,.18,830);noise(370,122,.21,1.2)}
    else{for(let i=0;i<6;i++)metal(544+137*i,.08,1.6,i*.063)}
    break
   case 'votive':metal(174,.21,3.6);metal(375,.06,2.4,.025);noise(2400,620,.06,.08);break
   case 'withdraw':noise(630,126,.22,.2);metal(321,.045,.36);break
   case 'resist':metal(513,.085,.24);break
   case 'stagger':noise(920,74,.22,.24);metal(158,.09,.42);break
   case 'gate':
    // Heavy iron portcullis grind + locking clank
    noise(240,140,.42,.65);voice(92,58,.24,.55,'sawtooth',0,false,.04,420)
    metal(185,.22,1.2,.24);boom(.42);break
   case 'foot':
    if(this.chamber===0){noise(470,2600,.125,.16);noise(3100,580,.088,.2,.05);break}
    if(this.chamber===2){metal(220,.048,.24);noise(940,320,.09,.08);break}
    if(this.chamber===3){noise(540,120,.13,.095);noise(3800,1660,.07,.19,.02);break}
    noise(890,172,.13,.13);voice(127,69,.088,.11);break
   case 'jump':noise(460,1240,.18,.18);voice(145,235,.09,.12,'triangle');break
   case 'land':noise(520,120,.26,.16);voice(112,48,.18,.14);break
   case 'dodge':noise(380,1500,.22,.28);break
   case 'swoosh':noise(196,2060,.36,.28);metal(218,.06,.38);break
   case 'shing':noise(1410,6730,.33,.44);metal(789,.18,1.05);break
   case 'glint':metal(1280,.13,.56);voice(1920,1860,.05,.24,'sine',.01);break
   case 'aim':metal(980,.07,.22);break
   case 'unparryable':
    // Menacing low brass horn warning for unstaggerable/unparryable heavy attacks
    voice(116.54,103.83,.26,.34,'sawtooth',0,false,.015,780)
    voice(174.61,155.56,.18,.32,'sawtooth',.02,false,.015,920)
    noise(520,240,.16,.24);break
   case 'shot':
    // Sharp Hunter quicksilver pistol crack
    noise(6800,640,.84,.26);voice(240,56,.42,.22);metal(920,.08,.3,.01);break
   case 'enemyShot':
    // Deeper booming black-powder musket / blunderbuss roar
    noise(4200,260,.92,.44);noise(960,110,.68,.58,.03);boom(.65);break
   case 'parry':boom(.88);metal(207,.32,2.3);voice(67,33,.65,1.35);break
   case 'deflect':
    // Resonant silver cathedral sword-deflect clang (distinct from gunshot parry)
    metal(587.33,.28,1.55,0);metal(880,.18,1.15,.01);noise(4200,980,.42,.2);voice(196,82,.35,.32);break
   case 'block':
    noise(1650,320,.38,.22);metal(310,.14,.42);voice(140,56,.26,.22);break
   case 'armorTrade':
    metal(420,.14,.36);noise(1150,240,.34,.22);voice(118,48,.3,.24);break
   case 'hemorrhage':
    // Arterial bleed proc: visceral tearing spray + deep crimson pulse
    boom(.74);noise(3400,220,.64,.42);voice(170,42,.45,.46,'sawtooth',0,false,.01,880);break
   case 'musicBox':
    // Haunting delicate celesta lullaby (E6 -> G6 -> B6 -> A6 -> F#6)
    for(const [i,f] of [1318.5,1568,1975.5,1760,1480].entries()){
     voice(f,f*.997,.085,.95,'sine',i*.17,false,.004,3400)
     voice(f*2,f*1.99,.028,.45,'triangle',i*.17,false,.004,4200)
    }
    break
   case 'voiceBoss':
    // Deep cavernous cathedral baritone murmur + eerie chime
    voice(92,76,.15,.65,'sawtooth',0,false,.08,260);voice(138,118,.09,.55,'triangle',.06,false,.1,340)
    metal(220,.05,.8,.04);break
   case 'voiceNpc':
    // Fragile high lantern-window whisper chime
    voice(523.25,493.88,.06,.45,'sine',0,false,.04,1400);voice(659.25,622.25,.04,.4,'triangle',.12,false,.04,1600);break
   case 'thunder':
    noise(640,58,.52,1.65);voice(84,26,.42,1.45,'sawtooth',0,false,.02,220);break
   case 'chargeReady':
    metal(1046.5,.16,.55,0);voice(1568,2093,.09,.28,'sine',.02);break
   case 'spark':metal(1480,.12,.22);noise(3400,900,.22,.14);break
   case 'wound': {
    // Cloth rip, leather thump, then a low body resonance on crushing blows.
    const short=weight<=3
    noise(short?2700:1640,short?570:180,short?.34:.48,short?.13:.26)
    voice(short?188:132,short?86:44,short?.23:.35,short?.12:.29,'sawtooth',0,false,.006,short?860:520)
    if(weight>=6)voice(92,37,.34,weight>=8?.48:.32,'sine',.018)
    break
   }
   case 'blood':noise(2150,240,.42,.24);voice(112,48,.26,.22);break
   case 'crunch':
    boom(.78);noise(2600,190,.6,.35);for(let i=0;i<5;i++)noise(540+i*480,120,.42,.13,.02*i);break
   case 'kill':
    boom(.48);noise(1450,150,.48,.42);metal(262,.14,1.1,.03);break
   case 'ignite':
    // Glass shatter + roaring flame whoosh
    metal(2450,.11,.18);metal(3120,.08,.14,.02);noise(1900,320,.58,.68,.02);voice(190,62,.34,.42);break
   case 'slam':boom(.72);noise(1420,95,.54,.62);voice(82,26,.48,.58);break
   case 'shockwave':voice(98,32,.36,.44,'sawtooth',0,false,.01,340);noise(860,140,.34,.42);break
   case 'break':
    // Visceral bone snap + monstrous shriek
    noise(3200,420,.58,.24);voice(360,120,.38,.52,'sawtooth',.02,false,.01,1100);boom(.58);break
   case 'rubble':
    // Stony crumble without explosive sub-bass
    noise(1750,260,.36,.28);noise(920,180,.28,.34,.05);voice(130,68,.18,.18);break
   case 'roar':
    for(let i=0;i<5;i++)voice(92+i*11,28+i*4,.15,1.8,'sawtooth',.028*i,false,.19,620)
    noise(932,138,.36,1.45);break
   case 'burst':
    boom(.74);for(let i=0;i<4;i++)voice(130+i*19,36+i*5,.14,1.1,'sawtooth',.02*i,false,.08,760)
    noise(2400,160,.48,.9);break
   case 'death':voice(160,33,.24,4,'sawtooth',0,false,.36,443);metal(127,.28,3);break
   case 'heal':
    // Crystalline blood vial chime
    metal(784,.12,.65,0);metal(1046.5,.09,.55,.06);noise(1800,520,.12,.22);break
   case 'rally':
    // Warm rising pulse distinct from vial heal
    voice(220,330,.15,.22,'triangle',0,false,.02,1200);voice(330,440,.11,.2,'sine',.03);break
   case 'chant':
    // Liturgical Bell Cantor buff chime + eerie minor choir swell
    metal(392,.14,1.9,0);metal(466.16,.11,1.7,.11)
    voice(293.66,291,.07,1.4,'triangle',.04,false,.14,1100)
    voice(349.23,347,.055,1.45,'triangle',.1,false,.16,1200);break
   case 'win':
    // Solemn cathedral resolution chord + deep bronze bell
    metal(146.83,.22,3.4,0);metal(220,.14,3.1,.08);metal(293.66,.12,2.9,.16)
    voice(73.42,73.1,.16,3.2,'sawtooth',.04,false,.22,360)
    voice(220,219.2,.09,3.0,'triangle',.12,false,.28,980)
    voice(329.63,328.8,.075,2.9,'triangle',.2,false,.3,1300);break
  }
 }
}
const maxHz=v=>Math.max(20,v)
