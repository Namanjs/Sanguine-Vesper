import {DISTRICTS,RELICS} from '../game/districts.js'
import {portrait} from '../render/engraving.js'
// A woodcut route chart, indexed to world coordinates so its needle follows the hunt.
export const arms=['Saw Cleaver','Greatblade','Chain Flail','Church Hammer','Twin Blades']
const creatures={
 torch:['Lamplighter','The oil outlives its bearer. Leave the burning stones.'],
 saw:['Butcher','His wrist turns twice. Wait for the second cut.'],
 fork:['Pikeman','The longer the lane, the harder he charges.'],
 rifle:['Watchman','Duck under his shot. He carries a bayonet too.'],
 dog:['Hound','Leap over the low rush, then strike on landing.'],
 troll:['Brick bearer','His sweep offers a parry. His stone sends a wave along the floor.'],
 knight:['Vigil knight','Go around the shield or break its guard with a heavy blow.'],
 crawler:['Cistern crawler','Cut low. Watch for a lunge near your boots.'],
 cantor:['Bell cantor','His bell strengthens the procession. Silence him first.'],
 gargoyle:['Roof gargoyle','Watch the wings. Move when the stone drops.'],
 ambusher:['Shroud thief','The dead sometimes rise when you turn your back.'],
 cleric:['Antlered Cleric','His ribs are a belfry. Break a limb to still the tolling.'],
 valen:['Father Valen','A lullaby survives in the teeth of a brass cylinder.'],
 malakor:['Archbishop Malakor','The red choir leaves a mark on the ground before it sings.']
}
const memories=[
 ['cleric','The clapper','A brass tongue wrapped in linen. Someone had tried to silence it from inside the beast.'],
 ['valen','The winding key','A child has scratched the word HOME into the bow. Every tooth is worn smooth.'],
 ['malakor','The empty score','The last page has no notes. Only the names of those who sang.']
]
export function ending(p){
 if(p?.vow==='return')return ['The last verse','At dawn a girl opens the shutters. For the first time in years, she winds the little brass key without waking the dead.']
 if(p?.vow==='keep')return ['Keeper of the toll','The great bell falls silent. A smaller one begins inside your coat. By sundown the city will have a new keeper.']
 return ['A nameless dawn','The choir falls silent. In the alley, a single window stays lit until morning.']
}
export function chart(g){
 const {p,h}=g,crypt=g.room===1||h.y>300
 const book=p.districts
 const paths=DISTRICTS.map((o,j)=>`<div class="${g.room===j?'here':''}"><b>${['I','II','III','IV','V'][j]} · ${o.name}</b><span>${book?.cleared[j]?'Passage open':book?.visited[j]?'Explored':'Unvisited'}</span></div>`).join('')
 const points=[[65,108,'Alley'],[228,202,'Aqueduct'],[404,108,'Bridge'],[558,108,'Tombyard'],[710,108,'Nave']]
 const stops=[0,1082,1836,2615,3420,4455],xs=[42,170,310,479,638,758]
 const i=Math.max(0,stops.findLastIndex(v=>h.x>=v))
 const x=g.room>=0?[100,248,345,610,677][g.room]:xs[i]+(xs[i+1]-xs[i])*(h.x-stops[i])/(stops[i+1]-stops[i])
 const bells=p.loot.includes('vestry')&&p.loot.includes('ossuary')
 const towers=points.map(([a,b,label],j)=>{
  const n=j===4?4:j===1?1:2
  let art=''
  for(let k=-n;k<=n;k++){
   const v=a+k*12,y=b-18-(n-Math.abs(k))*9-(k===0?11:0)
   art+=`<path d="M${v-5} ${b-6}V${y}l5 -13 5 13V${b-6}m-7 -2v-8l2 -4 2 4v8M${v} ${y-13}v-7m-3 3h6"/>`
  }
  return `<g stroke="${j===g.zone?'#ffe6ad':'#ab875a'}">${art}<text x="${a}" y="${b+23}">${label}</text></g>`
 }).join('')
 return `<svg class="atlas" viewBox="0 0 800 250" fill="none" stroke="#96734c" aria-label="Map of the five districts">
 <path d="M32 108H170V202H310V108H768" stroke-width="4"/><path d="M32 108H170V202H310V108H768" stroke="#251b18"/>
 <path d="M65 108V155H330V108" stroke="${p.lever?'#fbcc82':'#66503d'}" stroke-dasharray="5 4"/>
 <path d="M122 108V45H240V151" stroke-dasharray="2 4" stroke="${bells?'#a8deef':'#624b3e'}"/>
 ${towers}<text x="186" y="34">Bell passage</text><text x="173" y="148">${p.lever?'Iron gate':'Sealed gate'}</text>
 <path d="M102 102V75H163V102" stroke="${p.loot.includes('shortcut-alley')?'#f8cf90':'#634f42'}"/>
 <path d="M178 200V183H298V200" stroke="${p.loot.includes('shortcut-aqueduct')?'#f8cf90':'#634f42'}"/>
 <path d="M32 238H768M32 9H768" opacity=".45"/>
 <g transform="translate(${x} ${crypt?202:108})"><circle r="11" fill="#200f15" stroke="#fff0cf"/><path d="M0 -9L5 0 0 9 -5 0Z" fill="#f1423c" stroke="#ffda98"/></g></svg>
 <div class="passages">${paths}</div><div class="minor">◆ Hunter &nbsp; · &nbsp; ${p.loot.filter(v=>v==='vestry'||v==='ossuary').length}/2 votive bells</div>
 <p>${p.vow?'The red window is dark. Your answer is given.':p.valen&&p.musicBox?'Return to the red window. His daughter is waiting.':p.musicBox?'Carry the music box to the graves beyond the bridge.':'Someone is singing behind the red window in Central Alley.'}</p>`
}
export function ledger(p){
 let found=0
 const book=Object.entries(creatures).map(([id,[name,note]])=>{
  const count=p.kills?.[id]||Number(!!p[id])
  if(count)found++
  else return '<div><b>— &nbsp; Unrecorded</b></div>'
  return `<div class="seen">${portrait(id)}<b>${name} · ${count}</b><span>${count?note:'No entry yet'}</span></div>`
 }).join('')
 return found?`<div class="minor">${found} of ${Object.keys(creatures).length} entries</div><div class="ledger">${book}</div>`:'<div class="minor">The first leaf is blank</div><p>Defeat a foe to record its habits and weaknesses.</p>'
}
export function relicBook(p){
 const owned=p.districts?.relics||[]
 return '<div class="relicbook">'+Object.values(RELICS).map((r,i)=>`<section><b>${DISTRICTS[i].name} · ${owned.includes(r.id)?r.name:'Unclaimed'}</b><p>${owned.includes(r.id)?r.desc:[
 'Above the black water, a wheel still turns. Follow the drowned choir to the high walk.',
 'One wall of skulls has no mortar. Strike where the jawbones meet.',
 'The brothers died at their posts. Their machine awaits a hand on the brake.',
 'The gardener keeps her stall behind a curtain of thorns. Pale lilies heal. Red ones draw blood.',
 'Three hands. One hour. Point them all at the highest star.'
 ][i]}</p></section>`).join('')+'</div>'
}
export function remembrance(p){
 const bossTotal=(p?.cleric?1:0)+(p?.valen?1:0)+(p?.malakor?1:0)
 const totalSec=Math.max(0,Math.floor((p?.playTicks||0)/60))
 const mins=Math.floor(totalSec/60),secs=totalSec%60
 const timeStr=mins>=60?`${Math.floor(mins/60)}h ${String(mins%60).padStart(2,'0')}m`:`${mins}m ${String(secs).padStart(2,'0')}s`
 return `<div class="minor">${bossTotal}/3 bosses felled · ${timeStr} played · ${p?.deaths||0} deaths${p?.bestRush?.rank?' · Rush '+p.bestRush.rank:''}</div><div class="memories">`+memories.map(([id,name,desc])=>{
  const when=p?.clearedAt?.[id]?new Date(p.clearedAt[id]).toLocaleDateString():''
  return `<section>${p[id]?portrait(id):''}<b>✥ &nbsp; ${p[id]?name:'Unclaimed'}${when?' <small>· '+when+'</small>':''}</b><p>${p[id]?desc:creatures[id][0]}</p></section>`
 }).join('')+'</div>'
}
