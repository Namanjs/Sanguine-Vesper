import {paths,cost} from '../game/tactics.js'
import {summarizeSave} from '../game/storage.js'
import {portrait,weaponPrint} from '../render/engraving.js'
import {arms,chart,ledger,remembrance,ending,relicBook} from './folio.js'
import {ARMORS,MAX_FORGE,attributes,stats,bosses,weaponStance,ARTS,RUNES,bossRank} from '../game/hunt.js'
const svg=(box,inner,cls='')=>`<svg class="${cls}" viewBox="0 0 ${box}" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true">${inner}</svg>`
const both=(d,w)=>`<g>${d}</g><g transform="translate(${w} 0) scale(-1 1)">${d}</g>`
const thorn=both(`<path d="M90 120C69 89 42 90 48 61C52 47 69 47 69 60C69 72 54 70 57 63M86 98C59 75 80 64 65 43C55 29 39 36 41 47M79 86C56 78 43 95 31 78C23 65 39 58 41 68C42 77 33 75 34 70M59 89Q47 99 37 94M68 104Q51 112 43 99M84 114L71 126L80 108M88 57L72 27L79 68M48 64L22 42L36 61L10 53Q16 67 30 67M65 39L53 20L57 34M15 80L26 77L18 73L0 76Z"/>
<path fill="currentColor" d="M86 103L71 84L80 95L77 78L85 89M64 98L48 88L52 94L39 91Q47 99 64 98M73 65L71 48L77 59L74 38L81 62M37 54L20 42L30 58M12 75L29 76L18 78Z"/>
<circle cx="59" cy="60" r="2"/><circle cx="37" cy="98" r="1.6"/>`,180)
const seal=svg('180 146',thorn+`<path fill="#281218" d="M90 1L96 21L92 31L95 49L111 45L102 62L98 87L90 143L82 87L78 62L69 45L85 49L88 31L84 21Z"/>
<path d="M90 8V135M58 54L90 50L122 54L90 59Z" fill="currentColor"/><path fill="#220d13" d="M90 39L103 70L90 106L77 70Z"/><path fill="#c11a2d" d="M90 52L98 70L90 95L82 70Z"/><path stroke="#f95045" fill="#ec493e" d="M90 58L86 70L90 81Z"/>`,'sigil')
const flour=svg('400 26',both(`<path d="M0 13L127 12L165 13L127 14ZM97 10H146Q159 10 164 6L178 13L164 20Q159 16 146 16H113M165 13L174 9L185 13L174 17ZM157 10Q180 4 191 13Q180 22 157 16"/>
<path d="M137 13L146 10L158 13L146 16Z" fill="currentColor"/>`,400)+`<path d="M200 1L212 13L200 25L188 13Z"/><path fill="#bd1c2d" d="M200 4L205 13L200 22L195 13Z"/>`,'flourish')
const corner=svg('104 104',`<path d="M1 87V1H87M5 65V5H65M7 8Q29 4 36 20Q40 31 30 31C18 31 24 16 30 24M8 7Q4 29 20 36Q31 40 31 30M1 1L46 46M34 8L20 13L8 34M1 69L6 58L1 45M69 1L58 6L45 1M14 8Q24 22 8 28M27 7Q22 24 8 14"/><path d="M1 1L1 17L7 7L17 1ZM1 65L4 76L1 104L-2 76ZM65 1L76 4L104 1L76-2ZM30 30L37 32L45 45L32 37Z" fill="currentColor"/>`,'corner')
const frame='<div class="frame"></div>'+[0,1,2,3].map(i=>corner.replace('class="corner"',`class="corner" style="${i%2?'right':'left'}:1.55%;${i>1?'bottom':'top'}:2.74%;transform:scale(${i%2?-1:1},${i>1?-1:1})"`)).join('')
const icon=d=>svg('24 24',d)
const echo=icon('<circle cx="12" cy="12" r="8"/><path d="M12 0L9 6L12 12L15 6ZM12 24L9 18L12 12L15 18ZM2 12Q12 3 22 12Q12 21 2 12Z"/><circle cx="12" cy="12" r="2" fill="currentColor"/>')
const vial=icon('<path fill="#36212b" d="M9 4H15V8Q24 19 14 22H10Q0 19 9 8Z"/><path fill="#e03341" stroke="none" d="M7 14Q12 12 17 14Q20 21 12 21Q4 21 7 14"/><path d="M8 3H16M8 6H16M8 16V18" stroke-width="2"/>')
const round=icon('<g transform="rotate(28 12 12)"><path fill="#8f6840" d="M9 9L9 4L12 1L15 4L15 9L16 11V21H8V11Z"/><path d="M7 22H17M9 9H15M11 11V19" stroke-width="2"/></g>')
const shield=icon('<path fill="#293142" d="M12 2L20 5V11C20 16.4 16.5 20.4 12 22C7.5 20.4 4 16.4 4 11V5Z"/><path d="M12 5V19M7.5 10H16.5" stroke="#f2cf84" stroke-width="1.6"/>')
const flask=icon('<path fill="#8a4828" d="M9 7H14V12L17 14V22H6V14L9 12Z"/><path d="M10 6L7 3M12 8Q18 6 16 3Q22 4 18 9" stroke="#ffaa51" stroke-width="2"/>')
const paperIcon=icon('<path fill="#5c2a1a" d="M6 4H18V20H6Z"/><path fill="#ff8426" stroke="none" d="M12 7Q16 12 12 17Q8 12 12 7"/><path d="M6 4H18V20H6Z" stroke="#e6bf80" stroke-width="1.4"/>')
const boxIcon=icon('<rect x="4" y="8" width="16" height="12" fill="#4f3524" stroke="#e6bf80" stroke-width="1.4"/><path d="M4 8L12 4L20 8M12 12V16M10 14H14" stroke="#ffe194" stroke-width="1.4"/>')
const sound=on=>icon('<path d="M3 9V15H7L13 20V4L7 9Z" stroke-width="1.6"/>'+(on?'<path d="M16 8Q20 12 16 16M19 5Q25 12 19 19" stroke-width="1.6"/>':'<path d="M16 9L22 15M22 9L16 15" stroke-width="2"/>'))
const screen=icon('<path d="M3 9V3H9M15 3H21V9M21 15V21H15M3 15V21H9" stroke-width="1.8"/>')
const PAD_LABELS={
 light:'X',heavy:'RT',jump:'A',step:'B',gun:'LB',morph:'RB',swap:'RS',
 heal:'Y',bomb:'D-Down',sacrifice:'Back',paper:'D-Left',musicBox:'D-Right',use:'LS'
}
export function keyLabel(code,act=null,padMode=false){
 if(padMode&&act&&PAD_LABELS[act])return PAD_LABELS[act]
 if(!code)return '?'
 if(code.startsWith('Key'))return code.slice(3)
 if(code.startsWith('Digit'))return code.slice(5)
 return ({Space:'Space',ShiftLeft:'Shift',ShiftRight:'RShift',Tab:'Tab',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',ControlLeft:'Ctrl',AltLeft:'Alt',Backquote:'`'})[code]||code
}
const rebindRows=[
 ['light','Light Attack'],['heavy','Heavy (Hold=Charge)'],['jump','Jump'],['step','Dodge / Backstep'],
 ['gun','Pistol / 2H Guard'],['morph','Transform'],['swap','Swap Weapon'],['heal','Blood Vial'],
 ['bomb','Molotov'],['sacrifice','Blood Bullets'],['paper','Fire Paper'],['musicBox','Music Box'],['use','Interact']
]
const hints=['+14 health','+11 stamina and faster recovery','+13% base melee damage','+5 pistol damage and +11 execution damage']
const $=s=>document.getElementById(s)
const buttons=rows=>rows.map(([id,name,cls=''])=>`<button class="${cls}" data-id="${id}">${name}</button>`).join('')
function write(node,html){if(node._html!==html){node.innerHTML=html;node._html=html}}
function fmtTime(ticks){
 const s=ticks/60,m=Math.floor(s/60),rem=(s%60).toFixed(1).padStart(4,'0')
 return `${m}:${rem}`
}
export class Interface {
 constructor(command,opts){
  this.command=command;this.opts=opts;this.menu=$('menu');this.index=0;this.listening=null
  this.el={
   hp:$('hp'),rally:$('rally'),sp:$('sp'),conditions:$('conditions'),tools:$('tools'),
   echoes:$('echoes'),boss:$('boss'),bossName:$('bossName'),bossHp:$('bossHp'),
   bossPoise:$('bossPoise'),bossBleedWrap:$('bossBleedWrap'),bossBleed:$('bossBleed'),
   dialogue:$('dialogue'),prompt:$('prompt'),hint:$('hint'),banner:$('banner'),
   stage:$('stage'),hud:$('hud')
  }
  this._echoes=-1;this._spent=false;this._aboveBoss=false;this._exec=false;this._bannerCls='';this._bossHidden=true
  this._dlgOp='';this._banOp='';this._bleedHidden=true
  $('crest').innerHTML=seal.replace('class="sigil"','')
  this.menu.addEventListener('pointermove',e=>{
   if(this.listening)return
   let b=e.target.closest('[data-id]');if(b&&this.buttons.includes(b))this.select(this.buttons.indexOf(b))
  })
  this.menu.addEventListener('click',e=>{
   let b=e.target.closest('button')
   if(b){if(this.buttons?.includes(b))this.select(this.buttons.indexOf(b),true);command(b.dataset.id||b.name)}
  })
 }
 select(n,silent=false){
  const list=this.buttons
  if(!list?.length)return
  const i=(n+list.length)%list.length
  if(!silent&&this.index!==i)this.command('tick')
  this.index=i
  list.forEach((b,j)=>{b.classList.toggle('selected',i===j);b.setAttribute('aria-current',String(i===j))})
  const desc=$('description')
  if(desc){
   const id=list[i]?.dataset.id||''
   if(id.startsWith('study:'))desc.textContent=list[i].dataset.note
   else if(id==='training')desc.textContent='Choose one discipline for each weapon.'
   else if(id.startsWith('wear:'))desc.textContent=ARMORS[id.slice(5)].desc
   else if(id.startsWith('forge:'))desc.textContent=list[i].dataset.note
   else if(id.startsWith('rune:'))desc.textContent=(RUNES[id.slice(5)]?.desc||'')+(list[i].dataset.swap||'')
   else if(id==='workshop')desc.textContent='Temper weapons or change your attire'
   else if(id.startsWith('warp'))desc.textContent='Fast travel between lit lanterns'
   else if(id.startsWith('stat'))desc.textContent=hints[i]+this.levelCost
   else desc.textContent='Return to the waking world'
  }
 }
 open(mode,g,save,fromTitle,keep=false,listening=null,notice=''){
  const o=this.opts,k=o.keys||{}
  this.listening=listening
  $('stage').classList.toggle('title',fromTitle)
  $('hud').hidden=mode!=='play'
  let rows=[],head='',inside='',html=''
  if(mode==='title'){
   if(save?.malakor){
    rows=[['ng','New Game +'],['rush','Boss Rush (3 Bosses)'],['begin','New Hunt'],['guide','Hunter’s Guide'],['settings','Settings']]
   }else if(save){
    rows=[['continue','Continue'],['begin','New Hunt'],['guide','Hunter’s Guide'],['settings','Settings']]
   }else{
    rows=[['begin','Begin Hunt'],['guide','Hunter’s Guide'],['settings','Settings']]
   }
   const guestLine=save?`<div class="minor">${summarizeSave(save)}</div>`:''
   html=frame+`<div class="identity">${seal}<h1><span>Sanguine</span><span>Vesper</span></h1>${flour}${guestLine}</div>
   <div class="choices">${buttons(rows)}</div>
   <div class="legend"><kbd>↑</kbd><kbd>↓</kbd> Navigate <i></i> <kbd>Enter</kbd> Select</div>
   <div class="corner-tools"><button name="mute" title="Toggle sound" aria-label="Toggle sound">${sound(o.sound)}</button><button name="full" title="Fullscreen" aria-label="Fullscreen">${screen}</button></div>`
  }else if(mode!=='play'){
   if(mode==='guide'){
    head='Hunter’s Guide'
    const guide=[
     ['Move / Jump / Duck','A D  ·  '+keyLabel(k.jump)+'  ·  S'],
     ['Light / Dash / Plunge',keyLabel(k.light)+'  ·  LMB'],
     ['Heavy (Hold = Charge)',keyLabel(k.heavy)+' / X  ·  Shift+LMB / MMB'],
     ['Dodge / Backstep',keyLabel(k.step)+' / Shift'],
     ['Pistol / 2H Guard',keyLabel(k.gun)+'  ·  RMB'],
     ['Transform (Open / Close)',keyLabel(k.morph)+' / Tab'],
     ['Weapons','1 2 5 6 7  ·  '+keyLabel(k.swap)],
     ['Vial / Molotov / Bullets',keyLabel(k.heal)+' / '+keyLabel(k.bomb)+' / '+keyLabel(k.sacrifice)],
     ['Fire Paper / Music Box',keyLabel(k.paper)+' (3)  ·  '+keyLabel(k.musicBox)+' (4)'],
     ['Interact / Ladders / NPC',keyLabel(k.use)+'  ·  W / S']
    ]
    inside='<div class="guide">'+guide.map(([a,b])=>`<div>${a}<kbd>${b}</kbd></div>`).join('')+'</div><p><b>Gold star</b> · Shoot during the flash. In a two-handed stance, guard just before impact. <b>Red cross</b> · Evade. <b>Silver shield</b> · Armor held.<br><b>Hollow diamond</b> · Close in and face the foe. When the center turns crimson, press Light to execute. Hold Heavy to break posture. Attack during a quickstep to rush or from above to plunge.</p>'
    inside+='<div class="arts"><div class="minor">Hold Down + Light · Weapon techniques</div>'+arms.map((name,i)=>{
     const a0=ARTS[weaponStance(i,false).id],a1=ARTS[weaponStance(i,true).id]
     return `<div><b>${name}</b>${a0.name} (${a0.cost} SP) · ${a1.name} (${a1.cost} SP)</div>`
    }).join('')+'<div><b>Full Technique Folio</b>Press Esc → Weapon techniques for effects &amp; details.</div></div>'
    rows=[['controls','Customize Controls'],['back','Back']]
   }else if(mode==='confirmBegin'){
    head='Begin a New Hunt?'
    inside=`<div class="minor">${summarizeSave(save)}</div><p>Starting a new hunt will replace your saved campaign progress on this browser. Your best Boss Rush record is kept. You can copy a Guest Save Code in Settings first.</p>`
    rows=[['back','Keep Current Hunt'],['confirmNewHunt','Erase & Begin New Hunt']]
   }else if(mode==='settings'){
    head='Settings'
    const pct=v=>Math.round((v??1)*100)+'%'
    const activeSave=(!fromTitle&&g&&!g.p.rush)?g.p:save
    inside=`<div class="minor">${summarizeSave(activeSave)}</div>${notice?`<p>${notice}</p>`:''}`
    rows=[
     ['mute','Sound   ·   '+(o.sound?'On':'Off')],
     ['sfxVol','SFX Volume   ·   '+pct(o.sfxVol)],
     ['music','Music   ·   '+(o.music?'On':'Off')],
     ['musicVol','Music Volume   ·   '+pct(o.musicVol)],
     ['controls','Controls & Keybinds'],
     ['exportSave','Copy Guest Save Code'],
     ['importSave','Import Guest Save Code'],
     ['motion','Reduced motion   ·   '+(o.reduced?'On':'Off')],
     ['full',document.fullscreenElement?'Exit fullscreen':'Fullscreen'],
     ['back','Back']
    ]
   }else if(mode==='controls'){
    head='Controls'
    const grid=rebindRows.map(([act,label])=>{
     const active=listening===act
     return `<button class="${active?'listening':''}" data-id="rebind:${act}"><span>${label}</span><kbd>${active?'Press key...':keyLabel(k[act])}</kbd></button>`
    }).join('')
    inside=`<p>${listening?'Press any key to bind, or Esc to cancel.':'Select an action to rebind. Mouse (LMB, Shift+LMB/MMB, RMB) & Gamepad stay active.'}</p><div class="options"><div class="rebind-grid">${grid}</div></div>`
    rows=[['resetKeys','Reset Defaults'],['back','Back']]
   }else if(mode==='moves'){
    head='Weapon techniques'
    inside='<div class="minor">Down + Light · Transform with '+keyLabel(k.morph)+'</div><div class="ledger">'+arms.flatMap((_,i)=>[false,true].map(ext=>{
     const st=weaponStance(i,ext),a=ARTS[st.id]
     return `<div class="seen"><b>${st.name}</b><span>${a.name} · ${a.cost} SP<br>${a.desc}</span></div>`
    })).join('')+'</div>'
    rows=[['back','Return']]
   }else if(mode==='promise'){
    head='The winding key'
    inside=portrait('girl')+'<p>“He always stopped before the last verse. May I hear it now?”</p><div class="minor">The girl at the red window</div>'
    rows=[['return','Give her the music box'],['keep','Carry it to the altar'],['back','Decide later']]
   }else if(mode==='relics'){
    head='The five reliquaries';inside=relicBook(g.p);rows=[['back','Return to chart']]
   }else if(mode==='chart'||mode==='ledger'||mode==='memory'||mode==='satchel'){
    head={chart:'Pilgrim’s chart',ledger:'Book of the slain',memory:'Remembrances',satchel:'Hunter’s inventory'}[mode]
    inside=mode==='chart'?chart(g):mode==='ledger'?ledger(g.p):mode==='memory'?remembrance(g.p):
     `<div class="minor">${g.p.echoes} echoes · ${g.vials} vials · ${g.bullets+g.bloodBullets} bullets · ${g.bombs} bombs · ${g.papers} papers</div>
     <div class="ledger">${arms.map((name,i)=>`<div class="seen">${weaponPrint(i)}<b>${g.h.wpn===i?'✦ ':''}${name} +${g.p.forge?.[i]||0}</b><span>Key ${[1,2,5,6,7][i]} · ${[false,true].map(ext=>ARTS[weaponStance(i,ext).id]?.name).filter(Boolean).join(' / ')}</span></div>`).join('')}
     ${g.p.runes.map(id=>`<div class="seen"><b>${g.hasRune(id)?'✦ ':''}${RUNES[id].name}</b><span>${RUNES[id].desc}</span></div>`).join('')}</div>`
    rows=mode==='chart'?[['relics','Relics & inscriptions'],['back','Return']]:[['back','Return']]
   }else if(mode==='pause'){
    head='Hunt Paused'
    rows=[['play','Resume'],['chart','Pilgrim’s chart'],['satchel','Inventory'],['moves','Weapon techniques'],['ledger','Bestiary'],['memory','Remembrances'],['guide','Hunter’s Guide'],['settings','Settings'],['title','Return to Title']]
   }else if(mode==='training'){
    head='Weapon disciplines'
    inside=`<div class="minor">${g.p.echoes} echoes · Learning one path seals the other for that weapon</div>
    <div class="options studies">${arms.map((name,w)=>`<div class="school"><span>${weaponPrint(w)}${name}</span>${paths[w].map((path,i)=>{
     const fee=cost(g,w,i),rank=g.p.training[w][i]
     const price=fee===null?(rank?'Mastered':'Sealed'):fee+' echoes'
     const note=fee!==null&&fee>g.p.echoes?'Need '+(fee-g.p.echoes)+' more echoes. ':fee!==null?'Learn rank '+(rank+1)+' for '+fee+' echoes. ':price+'. '
     return `<button data-id="study:${w}:${i}" class="${rank?'bound':''}" data-note="${note}${path.desc}"><b>${path.name}</b><small>${'◆'.repeat(rank)}${'◇'.repeat(2-rank)} &nbsp; ${price}</small></button>`
    }).join('')}</div>`).join('')}</div>
    <p id="description"></p>`
    rows=[['back','Return to Sacristy']]
   }else if(mode==='workshop'){
    head='The sacristy'
    const p=g.p
    inside=`<div class="minor">${p.echoes.toLocaleString('en-US')} echoes · Select a weapon to temper</div>
    <div class="options forge">${arms.map((name,i)=>{
     const rank=p.forge[i],cost=g.forgeCost(i),full=rank>=MAX_FORGE
     const hint=full?'Fully tempered':p.echoes<cost?'Need '+(cost-p.echoes)+' more echoes':'+12% base damage · +6% posture damage'+(rank===2?' · +10% bleed':'')
     return `<button data-id="forge:${i}" data-note="${hint}">${weaponPrint(i)}<span>${name}</span><i>${'◆'.repeat(rank)}${'◇'.repeat(MAX_FORGE-rank)}</i><strong>${full?'Max':cost}</strong></button>`
    }).join('')}</div><div class="minor">Vestments</div>
    <div class="options forge">${p.armors.map(id=>`<button data-id="wear:${id}"><span>${ARMORS[id].name}</span><strong>${p.armor===id?'✦ Worn':'Equip'}</strong></button>`).join('')}</div>
    <p id="description"></p>`
    rows=[['training','Weapon disciplines'],['back','Return to the Dream']]
   }else if(mode==='dream'){
    let p=g.p,s=stats(p)
    head='Hunter’s Dream'
    this.levelCost=p.echoes<g.price?'  ·  Need '+(g.price-p.echoes)+' more echoes':'  ·  '+(p.echoes-g.price)+' echoes left after purchase'
    const runeHtml=p.runes?.length
     ? `<div class="minor" style="margin-top:.5cqw">Runes · ${p.equipped.length} of 2 bound</div><div class="options"><div class="runes">${p.runes.map(id=>{
        const on=p.equipped.includes(id)
        return `<button class="${on?'equipped':''}" data-id="rune:${id}" data-swap="${!on&&p.equipped.length===2?' · Replaces '+RUNES[p.equipped[0]].name:''}"><span>${RUNES[id].name}</span><strong>${on?'✦ Bound':p.equipped.length===2?'Replace':'Bind'}</strong></button>`
       }).join('')}</div></div>`
     : ''
    inside=`<div class="minor">${p.echoes} echoes &nbsp; · &nbsp; ${g.price} to level up</div>
     <p>Health ${s.health} &nbsp; · &nbsp; Stamina ${s.stamina}<br>Supplies replenished</p>
     <div class="options attributes">${buttons(attributes.map((name,i)=>['stat'+i,`<span>${name}</span><strong>${p.levels[i]+1} &nbsp; ＋</strong>`,'stat']))}</div>
     ${runeHtml}
     <p class="description" id="description"></p>`
    rows=[['workshop','Sacristy · Forge & attire']]
    if(p.cleric&&p.lamp!==0)rows.push(['warp0','Warp · Lantern I (Alley)'])
    if(p.cleric&&p.lamp!==1)rows.push(['warp1','Warp · Lantern II (Bridge)'])
    if(p.valen&&p.lamp!==2)rows.push(['warp2','Warp · Lantern III (Nave)'])
    rows.push(['play','Awaken'])
   }else if(mode==='win'){
    head=g?.p?.rush?'Boss Rush Complete':'Nightmare Slain'
    const r=g?.rushStats
    const rushBox=r?`<div class="rush-summary"><div>Rank<strong class="rank">${bossRank(r)}</strong></div><div>Time<strong>${fmtTime(r.ticks)}</strong></div><div>Hits<strong>${r.hits===0?'NO-HIT':r.hits}</strong></div><div>Parries<strong>${r.parries}</strong></div></div>`:''
    const [epitaph,verse]=ending(g?.p)
    inside=`<div class="minor">${r?'':epitaph}</div><p>${r?'The three reliquaries are sealed.':verse}</p>${rushBox}`
    rows=[['ng','New Game +'],['rush','Boss Rush (3 Bosses)'],['begin','New Hunt'],['title','Return to Title']]
   }
   html=`<div class="scrim ${mode==='dream'?'drawer':''}"><div class="panel"><h2>${head}</h2>${flour}${inside}<div class="options">${buttons(rows)}</div></div></div>`
  }
  this.menu.innerHTML=html;this.buttons=Array.from(this.menu.querySelectorAll('[data-id]'));this.select(keep?this.index:0,true)
 }
 key(input,mode){
  if(this.listening)return
  const dy=Number(input.pressed('down'))-Number(input.pressed('up'))
  if((mode==='dream'||mode==='training')&&dy){
   const current=this.buttons[this.index].getBoundingClientRect()
   let best=Infinity,next=-1
   this.buttons.forEach((button,i)=>{
    const box=button.getBoundingClientRect(),delta=(box.top-current.top)*dy
    if(delta<1)return
    const score=delta+Math.abs(box.left+box.width/2-current.left-current.width/2)*.1
    if(score<best){best=score;next=i}
   })
   this.select(next<0?(dy>0?0:-1):next)
  }
  else if(dy<0||input.pressed('left'))this.select(this.index-1)
  else if(dy>0||input.pressed('right'))this.select(this.index+1)
  if(input.pressed('confirm'))this.command(this.buttons[this.index]?.dataset.id)
  else if(input.pressed('cancel')||(input.pressed('pause')&&(mode==='pause'||mode==='dream')))this.command('back')
 }
 hud(g){
  const el=this.el,h=g.h,s=stats(g.p),b=g.boss||g.enemies.find(e=>e.miniboss&&e.awake&&e.hp>0&&Math.abs(e.x-h.x)<210),t=g.message,q=g.interactable(),k=this.opts.keys||{},dlg=g.dialogue
  const meter=(node,value)=>{
   const v=Math.max(0,Math.min(1,value))
   if(node._fill!==v){node._fill=v;node.style.transform='scaleX('+v+')'}
  }
  meter(el.hp,h.hp/s.health);meter(el.rally,(h.hp+h.rally)/s.health);meter(el.sp,Math.max(0,h.sp)/s.stamina)
  const st=weaponStance(h.wpn||0,h.ext)
  const art=ARTS[st.id]||{name:st.name,cost:'—'}
  const fireActive=h.fireBuff>0
  let condHtml=''
  if(g.room===0&&g.waterDepth>=30)condHtml+='<span>High tide · Seek high ground</span>'
  if(g.room===4&&!g.p.districts.puzzles.observatoryAligned){
   const d=g.p.districts.puzzles.dials
   condHtml+='<span>Zenith · '+((d[0]===2)+(d[1]===2)+(d[2]===2))+'/3</span>'
  }
  if(b?.desperationReady||b?.attack?.desperation)condHtml+='<span>Last rite</span>'
  if(g.introTicks>0&&b&&!b.miniboss)condHtml+='<span>'+(['The broken span','The graves','High altar'][b.type==='cleric'?0:b.type==='valen'?1:2])+'</span>'
  const pad=!!this.opts.padMode
  const kl=(act)=>keyLabel(k[act],act,pad)
  if((h.crouch&&q?.id!=='trial')||h.attack?.technique)condHtml+='<span>'+(h.crouch?'↓ + '+kl('light')+' · ':'')+art.name+' · '+art.cost+' SP</span>'
  if(st.twoHand&&h.sp<10&&h.act==='idle')condHtml+='<span>Guard · need 10 SP</span>'
  if(h.counterTime)condHtml+='<span>Riposte</span>'
  if(h.rallyTime&&h.rally>0)condHtml+='<span>Rally '+Math.ceil(h.rallyTime/60)+'s</span>'
  if(fireActive)condHtml+='<span>Flame '+Math.ceil(h.fireBuff/60)+'s</span>'
  write(el.conditions,condHtml)
  const spent=h.sp<st.stepCost
  if(spent!==this._spent){this._spent=spent;el.sp.classList.toggle('spent',spent)}
  const wpn=h.wpn||0
  const edge=((wpn===0||wpn===2||wpn===4)&&g.p.loot.includes('trial-vestry'))||((wpn===1||wpn===2||wpn===3)&&g.p.loot.includes('trial-ossuary'))
  const rank=g.p.forge?.[wpn]||0
  const data=`${pad?1:0}|${rank}|${edge?1:0}|${g.vials}|${g.bullets}|${g.bloodBullets}|${g.bombs}|${g.papers}|${fireActive?1:0}|${g.p.musicBox?1:0}|${h.ext?1:0}|${wpn}|${k.heal}|${k.gun}|${k.bomb}|${k.paper}|${k.musicBox}|${k.morph}|${k.swap}`
  if(data!==this.tools){
   const bb=g.bloodBullets>0?`<em>+${g.bloodBullets}</em>`:''
   const offhand=st.twoHand
    ? `<i class="key">${kl('gun')}</i>${shield}<b class="guard">Guard</b>`
    : `<i class="key">${kl('gun')}</i>${round}<b>${g.bullets}</b>${bb}`
   const paperHtml=`<i class="key">${kl('paper')}</i>${paperIcon}<b class="${fireActive?'lit':''}">${g.papers}</b>`
   const boxHtml=g.p.musicBox?`<i class="key">${kl('musicBox')}</i>${boxIcon}`:''
   write(el.tools,
    `<i class="key">${kl('heal')}</i>${vial}<b>${g.vials}</b>`+
    offhand+
    `<i class="key">${kl('bomb')}</i>${flask}<b>${g.bombs}</b>`+
    paperHtml+boxHtml+
    `<span><i class="key">${kl('morph')}</i>${st.name}${rank?' +'+rank:''}${edge?' ✦':''} <small class="trait">${st.trait}</small> <i class="key">${kl('swap')}</i></span>`
   )
   this.tools=data
  }
  if(g.p.echoes!==this._echoes){
   this._echoes=g.p.echoes
   write(el.echoes,echo+g.p.echoes.toLocaleString('en-US'))
  }
  const bossHidden=!b
  if(bossHidden!==this._bossHidden){this._bossHidden=bossHidden;el.boss.hidden=bossHidden}
  if(b){
   const bIdx=b.type==='malakor'?2:b.type==='valen'?1:0
   write(el.bossName,b.miniboss?b.name:bosses[bIdx]+'<small>'+(b.phase===2?'II':'I')+'</small>')
   meter(el.bossHp,b.hp/b.max)
   meter(el.bossPoise,(b.poise||0)/(b.poiseMax||140))
   const bw=el.bossBleedWrap
   if(bw){
    const bh=!(b.bleed>0)
    if(bh!==this._bleedHidden){this._bleedHidden=bh;bw.hidden=bh}
    if(!bh)meter(el.bossBleed,b.bleed/(b.bleedMax||220))
   }
  }
  const execute=g.executionReady()
  const opening=!execute&&!dlg&&!q&&h.act==='idle'&&g.isGrounded()&&g.enemies.find(e=>
   e.hp>0&&e.act==='kneel'&&Math.abs(e.x-h.x)<130&&Math.abs(e.y-e.offset-h.y+h.offset)<24)
  const approach=opening&&((opening.x<h.x?'‹ ':'')+((opening.x-h.x)*h.d < -4?'Turn around':'Close in')+(opening.x>=h.x?' ›':''))
  const dlgEl=el.dialogue
  const face=dlg?.speaker==='Window of Central Alley'?'girl':dlg?.speaker?.includes('Valen')?'valen':dlg?.speaker?.includes('Cleric')?'cleric':dlg?.speaker?.includes('Malakor')?'malakor':''
  write(dlgEl,dlg&&!execute?`${portrait(face)}<strong>${dlg.speaker}</strong><span>${dlg.text}</span>`:'')
  if(dlg){
   const op=String(Math.min(1,(dlg.duration-dlg.left+1)/12,dlg.left/24))
   if(op!==this._dlgOp){this._dlgOp=op;dlgEl.style.opacity=op}
  }
  const promptEl=el.prompt
  const showPrompt=(!b||b.miniboss||q?.id==='stain')&&h.act!=='dead'&&q&&q.id!=='climb'&&!dlg
  const aboveBoss=!!b,execOn=!!execute
  if(aboveBoss!==this._aboveBoss){this._aboveBoss=aboveBoss;promptEl.classList.toggle('above-boss',aboveBoss)}
  if(execOn!==this._exec){this._exec=execOn;promptEl.classList.toggle('execution',execOn)}
  write(promptEl,execute?(pad?`<kbd>${kl('light')}</kbd> Visceral execution`:`<kbd>LMB</kbd> <kbd>${kl('light')}</kbd> Visceral execution`):approach || (showPrompt?`<kbd>${kl('use')}</kbd> &nbsp;${q.label}${q.trial?' &nbsp; · &nbsp; Hold ↓ for trial':''}`:''))
  const showHint=!(g.room>=0)&&!h.crouch&&!b&&!execute&&!opening&&!showPrompt&&!dlg&&!g.p.rush&&!g.p.cleric&&!g.p.lever&&g.zone===0&&h.x<260&&h.act!=='dead'
  const defense=st.twoHand?'Deflect at impact':'Shoot on gold star'
  write(el.hint,showHint?(pad?`<kbd>X</kbd> Strike · <kbd>RT</kbd> Hold to charge · <kbd>LB</kbd> ${defense} · <kbd>B</kbd> Dodge · <kbd>A</kbd> Jump`:`<kbd>LMB</kbd> Strike · <kbd>${kl('heavy')}</kbd> Hold to charge · <kbd>RMB</kbd> ${defense} · <kbd>${kl('step')}</kbd> Dodge · <kbd>${kl('jump')}</kbd> Jump · <kbd>S</kbd> Duck`):'')
  const big=t&&['You Died','Prey Slaughtered','Nightmare Slain','Lantern Lit','Shortcut Opened'].includes(t.title)
  const bCls=big?'great'+(t.title==='You Died'?' death':''):''
  if(bCls!==this._bannerCls){this._bannerCls=bCls;el.banner.className=bCls}
  write(el.banner,t?t.title+(t.small?'<small>'+t.small+'</small>':''):'')
  if(t){
   const op=String(Math.min(1,(t.duration-t.left+1)/12,t.left/23))
   if(op!==this._banOp){this._banOp=op;el.banner.style.opacity=op}
  }
 }
}
