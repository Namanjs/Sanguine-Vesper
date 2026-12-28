// Deterministic controller for capture and balance checks across all 5 zones & 3 bosses.
export function pilot(g){
 const h=g.h, out={x:0,y:0,action:null}, action=a=>({...out,action:a})
 if(g.freeze||g.victory)return out
 if(h.act==='climb')return {x:0,y:h.x<1400?1:-1,action:null}
 if(h.act==='swing'&&h.age===h.attack.wind+2&&h.sp>18&&!h.attack.morph&&g.zone===1&&h.combo===0)return action('morph')
 if(h.act!=='idle')return out
 // Dodge out of Malakor's incoming Crimson Light Pillars!
 const badPillar=g.pillars.find(pl=>Math.abs(pl.x-h.x)<32)
 if(badPillar){
  const prefer=h.x<badPillar.x?-1:1
  const ok=dir=>h.x+dir*40>3725&&h.x+dir*40<4405&&!g.pillars.some(pl=>Math.abs(pl.x-(h.x+dir*40))<24)
  const away=ok(prefer)?prefer:ok(-prefer)?-prefer:prefer
  return h.sp>0?{x:away,y:0,action:'step'}:{x:away,y:0,action:null}
 }
 // Jump over approaching ground shockwaves
 const nearWave=g.waves.find(w=>!w.playerWave&&Math.abs(w.y-h.y)<22&&Math.abs(w.x-h.x)<48&&(h.x-w.x)*w.vx>=-12)
 if(nearWave&&g.isGrounded())return {...out,x:Math.sign(h.d),action:'jump'}
 // Duck under incoming enemy bullets / incense volleys
 const threatBullet=g.darts.find(a=>!a.bomb&&!a.playerBullet&&Math.abs(a.x-h.x)<75&&(h.x-a.x)*a.vx>0)
 if(threatBullet&&g.isGrounded())return {x:0,y:1,action:null}
 // Jump over intact tombstones blocking movement
 if(h.y===232&&g.isGrounded()){
  const graveAhead=g.graves.find(gr=>gr.hp>0&&Math.abs(gr.x-h.x)<22&&(gr.x-h.x)*h.d>0)
  if(graveAhead)return {x:h.d,y:0,action:'jump'}
 }
 const near=g.interactable()
 if(near?.id==='stain'||near?.id==='loot'||(near?.id==='gate'&&h.x>1800&&!g.p.lever))return action('use')
 if(near?.id==='npc'&&!g.p.musicBox)return action('use')
 if(h.y===232&&h.x>=1076&&h.x<1120||h.y===384&&h.x>=1832)return action('use')
 const targets=g.enemies.filter(e=>e.hp>0&&!e.miniboss&&Math.abs(e.y-h.y)<30&&(e.awake||!e.boss&&Math.abs(e.x-h.x)<150)).sort((a,b)=>Math.abs(a.x-h.x)-Math.abs(b.x-h.x))
 const t=targets[0]
 if(!t){if(h.hp<70&&g.vials)return action('heal');return {...out,x:1}}
 const d=t.x-h.x,s=Math.sign(d),dist=Math.abs(d)
 out.x=s||h.d
 // Drop down from catwalks/ledges when target enemy is on the ground directly below
 if(h.offset>16&&t.offset<10&&dist<90&&g.isGrounded()&&g.platformAt())return {x:0,y:1,action:'jump'}
 // Kneeling enemy at same elevation -> visceral execution
 if(t.act==='kneel'&&Math.abs((t.y-t.offset)-(h.y-h.offset))<24){
  return dist<(t.boss?50:38)?action('light'):out
 }
 // Use Tiny Music Box on Father Valen!
 if(t.type==='valen'&&g.p.musicBox&&t.musicCount===0&&dist<210&&t.act==='idle'&&g.isGrounded())return action('musicBox')
 // Ignite Fire Paper when engaging bosses!
 if(t.boss&&h.fireBuff===0&&g.papers>0&&dist>90&&t.act==='idle'&&g.isGrounded())return action('paper')
 // Jump onto rifleman perch or shoot him
 if(t.type==='rifle'&&t.offset>10&&h.offset<10){
  if(dist<54&&g.isGrounded())return {x:s,y:0,action:'jump'}
  if(dist<190&&g.bullets+g.bloodBullets>0&&t.act!=='swing')return action('gun')
 }
 // Hovering gargoyle: shoot out of the sky or wait to parry dive
 if(t.variant==='gargoyle'&&t.offset>22&&h.offset<10){
  if(g.parry(t)&&g.bullets+g.bloodBullets>0&&dist<155)return action('gun')
  if(dist<165&&g.bullets+g.bloodBullets>0&&t.act==='idle')return action('gun')
  if(dist<46&&g.isGrounded())return {x:s,y:0,action:'jump'}
 }
 if(g.unparryableWarn(t)&&t.attack.wind-t.age<=10){
  if(t.attack.low&&g.isGrounded())return {x:s,y:0,action:'jump'}
  if(h.sp>0)return {x:dist<70?-s:s,y:0,action:'step'}
 }
 if(g.parry(t)&&t.attack.wind-t.age<=9&&t.attack.wind-t.age>=2){
  if(g.bullets+g.bloodBullets>0&&dist<155)return action('gun')
  if(h.sp>0)return {x:-s,y:0,action:'step'}
 }
 if(h.hp<58&&g.vials&&g.isGrounded())return action('heal')
 if(t.act==='change'){
  if(dist<120)return {x:-s,y:0,action:h.sp>0?'step':null}
  if(h.hp<88&&g.vials)return action('heal')
  if(g.bullets+g.bloodBullets<4&&g.bloodBullets<5&&h.hp>45)return action('sacrifice')
  return {...out,x:0}
 }
 if(t.act==='swing'&&t.attack?.armor&&!t.attack.hit&&dist<t.attack.reach+12){
  if(t.attack.wind-t.age<=10&&h.sp>0)return {x:t.boss?-s:s,y:0,action:'step'}
  return {x:-s,y:0,action:null}
 }
 if(t.type==='saw'&&dist>80&&dist<130&&g.bombs===4)return action('bomb')
 if(t.boss&&dist>75&&dist<135&&g.bombs>1&&t.act==='idle')return action('bomb')
 const inFire=g.fires.some(f=>f.enemyFire&&Math.abs(f.x-h.x)<26)
 if(inFire&&g.isGrounded())return {x:s,y:0,action:'jump'}
 if(dist<46+(t.boss?12:0)&&Math.abs((t.y-t.offset)-(h.y-h.offset))<28){
  out.x=h.d!==s?s:0
  // Counter shielded knights with heavy attacks to shatter frontal guard!
  const knightShielded=t.variant==='knight'&&(t.shieldBreak||0)<=0&&(h.x-t.x)*t.d>0&&t.act==='idle'
  if(knightShielded){
   if(h.sp>=g.heavyCost())return action('heavy')
   return {...out,x:0}
  }
  return action(h.sp>35&&t.boss&&t.act==='idle'?'heavy':'light')
 }
 return out
}
