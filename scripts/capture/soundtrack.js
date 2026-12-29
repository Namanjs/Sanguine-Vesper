// Render the same synth and the same simulation events on an OfflineAudioContext clock.
import { Cathedral } from '../../src/audio/audio.js'
import { Hunt,blank } from '../../src/game/hunt.js'
import { pilot } from '../../src/game/pilot.js'
export async function soundtrack(lead,frames){
 const rate=44100,c=new OfflineAudioContext(1,Math.ceil((lead+frames)*rate/60),rate)
 const sound=new Cathedral({music:true,sound:true})
 let count=0
 sound.scoreAt=0;sound.unlock(c)
 const g=new Hunt(blank(),e=>{count++;sound.play(e.type)})
 for(let i=-lead;i<frames;i++){
  sound.scoreAt=(lead+i)/60
  if(i===0)sound.play('select')
  if(i>=0)g.tick(pilot(g))
  sound.sync(g.boss?.phase||0,g.zone===1||g.zone===4,g.boss?.type||null,false)
 }
 const b=await c.startRendering()
 const f=b.getChannelData(0)
 let peak=0,power=0
 for(const a of f){peak=Math.max(peak,Math.abs(a));power+=a*a}
 if(peak<=0||!isFinite(peak))throw new Error('Empty or invalid audio')
 const bytes=new Uint8Array(f.buffer)
 globalThis.songChunk=i=>btoa(String.fromCharCode(...bytes.subarray(i,i+32768)))
 return {count,bytes:bytes.length,peak,rms:Math.sqrt(power/f.length),duration:b.duration}
}
