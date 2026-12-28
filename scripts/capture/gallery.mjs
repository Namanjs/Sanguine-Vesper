import {writeFileSync} from 'node:fs'
const size={width:1536,height:864},wait={waitFor:'window.__px?.ready',timeout:40000}
const steps=[{goto:'index.html?paused=1&mute=1'},wait,{eval:'__px.step(72)'},{wait:250},{shot:'captures/title.png'},
 {goto:'index.html?play=1&paused=1&mute=1'},wait,{eval:'__px.step(58)'},{wait:250},{shot:'captures/alley.png'},
 {goto:'index.html?demo=1&paused=1&mute=1'},wait]
let previous=0
for(const [frame,name] of [[106,'parry'],[168,'visceral'],[347,'pyre'],[1001,'ladder'],[1380,'crypt'],[1591,'morph'],[1935,'shortcut'],[2043,'bridge'],[2087,'cleric-windup'],[2418,'cleric-fury'],[2968,'tombyard'],[2999,'valen'],[3513,'wolf'],[3668,'beast'],[4087,'victory'],[4190,'replay']]){
 steps.push({eval:'__px.step('+(frame-previous)+'); __px.state().clock'},{wait:240},{shot:'captures/'+name+'.png'})
 previous=frame
}
writeFileSync('tests/browser/gallery.json',JSON.stringify({...size,steps},null,2))
