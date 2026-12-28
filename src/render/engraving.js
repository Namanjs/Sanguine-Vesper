import * as heads from './sculpt-masks.js'
import {SAW_FORMS,SWORD_FORMS,relic,compileSprite} from './pixelart.js'
const daughter=compileSprite([
'..........kkkkkk........',
'.......kkSmmmSSakk......',
'.....kSmMWWmmmSSsak.....',
'....kSmWMmmSSSSssask....',
'...kSmWmSSsaaakksSsak...',
'..kSmMSSallluuLLaasSak..',
'..kmMSsaLuULuULuLLaask..',
'.ksMSsaLUuktTpTTtLask...',
'.kmSSsLUktTppppTtNak....',
'.kMSsauLkNttTttNtnk.....',
'kmSSsakUkaskntstknk.....',
'kMSsaaLukNkenTkentk.....',
'kSSsakkUktNTtTTNttk.....',
'ksSskgkLLNttTNtTtk......',
'kasakYkulLNtNrrNtk......',
'kasagGkllLLNttttk.......',
'.ksqYgkalLkknNNk........',
'.kagGkasULkNTtkask......',
'.ksgksmMmkLNNkkmMSk.....',
'ksakmMMSsaakkgYsmMSsk...',
'kksMSsagGYGGyGgagsmMSk..',
'kSMmagYaskrrBrksagGsmMk.',
'kWMagGssakkrrkaSsagGsMWk',
'kMmagSamMSkkkaSmSmMGSmmk'
],0,0)
const masks={torch:'TORCH_HEAD',fork:'FORK_HEAD',saw:'SAW_HEAD',rifle:'RIFLE_HEAD',dog:'HOUND_HEAD',troll:'TROLL_HEAD',knight:'FORK_HEAD',cantor:'TORCH_HEAD',crawler:'HOUND_HEAD',gargoyle:'WOLF_HEAD',ambusher:'SAW_HEAD',cleric:'CLERIC_SKULL',valen:'VALEN_HEAD',malakor:'SUN_MEDALLION'}
const inks=['120f19','31232b','59413d','866657','c18e63','eac393','ffedc1','de3842']
const shades=['k_z0j','qalnwchZ','sgLoNCrH','SGutORdfx','mYUibTDX','MyIFpBe','WP^V*E','@']
const cache=new Map()
function cut(sprite){
 if(cache.has(sprite))return cache.get(sprite)
 const {grid,w,h}=sprite,paths=inks.map(()=>'')
 for(let y=0;y<h;y++)for(let x=0;x<w;){
  const code=grid[y*w+x],slot=shades.findIndex(chars=>chars.includes(String.fromCharCode(code)))
  let end=x+1
  while(end<w&&grid[y*w+end]===code)end++
  if(slot>=0)paths[slot]+='M'+x+' '+y+'h'+(end-x)+'v1h'+(x-end)+'Z'
  x=end
 }
 const svg=`<svg viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${paths.map((p,i)=>p?`<path fill="#${inks[i]}" d="${p}"/>`:'').join('')}</svg>`
 cache.set(sprite,svg)
 return svg
}
export function portrait(id){
 const sprite=id==='girl'?daughter:heads['MASK_'+masks[id]]
 return sprite?`<i class="cameo">${cut(sprite)}</i>`:''
}
export const weaponPrint=i=>`<i class="steelprint">${cut([SAW_FORMS[5],SWORD_FORMS[5],relic(2,68,7),relic(3,52),relic(4,33)][i])}</i>`
