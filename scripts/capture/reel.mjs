import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {appendFileSync,writeFileSync,realpathSync,mkdirSync} from 'node:fs'
import {homedir,tmpdir} from 'node:os'
const S=realpathSync(process.env.PIXELCORE||homedir()+'/.gemini/config/skills/pixelcore')
const {launch}=await import(S+'/scripts/harness.mjs')
const frames=Number(process.argv[2]||4185),lead=180
const name=process.argv[3]||'Sanguine-Vesper'
const base='http://localhost:'+(process.env.PX_PORT||8659)+'/'
const file=tmpdir()+'/'+name
const page=await launch({width:1536,height:864,gpu:process.env.PX_GPU||'auto'})
const ready=async path=>{
 await page.goto(base+'index.html?paused=1&mute=1'+path)
 await page.waitFor('window.__px?.ready',{timeout:30000})
 await page.eval('document.fonts.ready.then(()=>true)')
}
let ff
try{
 await ready('')
 if(process.argv[4]!=='picture'){
 await page.eval(`import('./scripts/capture/soundtrack.js').then(m=>m.soundtrack(${lead},${frames})).then(t=>globalThis.rendered=t).catch(e=>globalThis.rendered={error:e.message});true`)
 await page.waitFor('window.rendered',{timeout:240000})
 const track=await page.eval('rendered')
 if(track.error)throw Error(track.error)
 console.log(track)
 writeFileSync(file+'.raw','')
 for(let i=0;i<track.bytes;i+=32768)appendFileSync(file+'.raw',Buffer.from(await page.eval('songChunk('+i+')'),'base64'))
 }
 if(process.argv[4]!=='sound'){
 ff=spawn('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-y','-framerate','60','-f','image2pipe','-c:v','png','-i','pipe:0','-pix_fmt','yuv420p','-c:v','libx264','-threads','4','-preset','veryfast','-crf','16',file+'-silent.mp4'],{stdio:['pipe','ignore','inherit']})
 const done=once(ff,'exit')
 const start=Date.now()
 for(let i=-lead;i<frames;i++){
  if(i===0)await ready('&demo=1')
  await page.eval('__px.step(1);true')
  const {data}=await page.send('Page.captureScreenshot',{format:'png',fromSurface:true,optimizeForSpeed:false})
  if(!ff.stdin.write(Buffer.from(data,'base64')))await once(ff.stdin,'drain')
  if(i%240===0||i===frames-1)console.log('tick',i,'elapsed',Math.round((Date.now()-start)/1000),'seconds',await page.eval('[__px.state().mode,__px.state().zone,__px.stats().glErrors]'))
 }
 ff.stdin.end()
 if((await done)[0]!==0)throw Error('Video encode failed')
 }
 if(process.argv[4]!=='sound'){
 const length=(frames+lead)/60
 mkdirSync('captures',{recursive:true})
 execFileSync('ffmpeg',['-y','-loglevel','error','-i',file+'-silent.mp4','-f','f32le','-ar','44100','-ac','1','-i',file+'.raw','-af','afade=t=out:st='+(length-1.7)+':d=1.7','-c:v','copy','-c:a','aac','-b:a','160k','-movflags','+faststart','captures/'+name+'.mp4'])
 console.log('Created captures/'+name+'.mp4')
 }
}finally{
 if(ff&&!ff.stdin.writableEnded)ff.stdin.end()
 await page.close()
}
