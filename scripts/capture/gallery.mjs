import {writeFileSync} from 'node:fs'
const size={width:1536,height:864},wait={waitFor:'window.__px?.ready',timeout:40000}
const steps=[{goto:'index.html?paused=1&mute=1'},wait,{eval:'__px.step(72)'},{wait:250},{shot:'captures/title.png'},
 {goto:'index.html?play=1&paused=1&mute=1'},wait,{eval:'__px.step(58)'},{wait:250},{shot:'captures/alley.png'},
 {goto:'index.html?demo=1&paused=1&mute=1'},wait]
let previous=0
for(const [frame,name] of [[580,'pyre'],[1105,'ladder'],[1446,'crypt'],[1727,'parry'],[1745,'visceral'],[2294,'shortcut'],[2664,'bridge'],[2730,'cleric-windup'],[3170,'cleric-fury'],[3990,'tombyard'],[4040,'valen'],[4810,'wolf'],[5778,'nave'],[6060,'malakor'],[7080,'malakor-p2'],[8775,'victory'],[8810,'replay']]){
 steps.push({eval:'__px.step('+(frame-previous)+'); __px.state().clock'},{wait:240},{shot:'captures/'+name+'.png'})
 previous=frame
}
writeFileSync('tests/browser/gallery.json',JSON.stringify({...size,steps},null,2))
