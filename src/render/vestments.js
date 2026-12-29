import {compileSprite,stamp,stampRot} from './pixelart.js'
import {makeStyle} from '../../engine/gfx/batch.js'
const {sin,cos,round,max,PI}=Math
const S_REGALIA=makeStyle({z:.368,occ:0,shade:'bevel',emis:0,outline:null})
const S_GARGOYLE=makeStyle({z:.405,shade:'bevel'})
const S_REMAINS=makeStyle({z:.409,occ:0,shade:'bevel',outline:null,emis:0})
const S_WIN_EMIS=makeStyle({z:.478,shade:'bevel',occ:0,emis:55,outline:null})
const S_EMIS0=makeStyle({emis:0})
const S_FURN=makeStyle({shade:'bevel',z:.421,emis:0,occ:0,outline:null})
const S_EMIS220=makeStyle({emis:220})
const S_WINDLASS=makeStyle({z:.449,shade:'bevel',occ:0,emis:0,outline:null})
const S_EMIS145=makeStyle({emis:145})
const S_EMIS40=makeStyle({emis:40})
const FX_ADD_405={blend:'add',z:.405}
const FX_ALPHA_0={blend:'alpha',z:0}
const FX_ADD_46={blend:'add',z:.46}
const FX_ALPHA_413={blend:'alpha',z:.413}
const FX_ADD_33={blend:'add',z:.33}
const SIDES=[-1,1]
const WIN_XS=[278,558,924]
const CHURCH_COLS=[0x7da8cf,0xffbe65,0x99253d]
const BARREL_V=[3,17,21]
function rline(b,x,y,d,u,v,a,z,w,color){b.line(x+d*u,y-v,x+d*a,y-z,w,color)}
function fline(b,x,y,u,v,a,z,k,c){b.line(x+u,y-v,x+a,y-z,k,c)}
const shield=compileSprite([
'.......y.......',
'......gYG......',
'..kggGYWyGggk..',
'kGYmMmmYmMmYGgk',
'kYMaaskGksaamgk',
'kGsMWsgYgsMmsgk',
'kGsaaGGYGGaaagk',
'kGssgYyeyYgsagk',
'kYmGggGYGggGmgk',
'kGaaGkmYmkGaagk',
'kGssaksYskassgk',
'kYMsaksYskasmgk',
'kGmsaksYskassgk',
'kGsaakmGmkaasqk',
'.GYsakmGmkasgq.',
'.kGsskmgmksagk.',
'..GYsssgsssgg..',
'..kGMasgsasgk..',
'...kGmsgsagk...',
'....GYmsagg....',
'.....kGYgk.....',
'......kGk......',
'.......k.......'],7,11)
const skull=compileSprite([
'....kIIik....',
'..kIPPIIik...',
'.kIPiiIOOok..',
'.kIikkOkkoik.',
'..kOkkikkOk..',
'..kiIOkoIOk..',
'...kOiOiok...',
'....kIIIo....',
'....kiOio....'],6,5)
const helm=compileSprite([
'......G......',
'.....kYk.....',
'....kMYmg....',
'...kMWYmsg...',
'..kMWmYGmsg..',
'.kMMmsYgssak.',
'kYGgggYgggGGk',
'.ksssaGaaaak.',
'.kakeeyeeaak.',
'..ksmsgsmak..',
'..kMsYGgsak..',
'...kMsmgak...',
'....kGYgk....',
'.....kgk.....'],6,8)
export function regalia(r,e,x,y,t,guarding){
 if(!e.variant||e.act==='dead')return
 const b=r.batch,d=e.d,c=e.variant
 if(e.pose&&e.type!=='dog'){
  x+=d*round(e.pose.x-(c==='knight'?1:2))
  y+=round(e.pose.drop)
 }
 b.style(S_REGALIA)
 if(c==='knight'){
  const f=e.act==='swing'?max(0,1-Math.abs(e.age-e.attack.wind)/12):0
  if(e.miniboss){
   for(let si=0;si<2;si++){
    const s=SIDES[si]
    rline(b,x,y,d,4+s*4,54,4+s*10,64,3,0x9d6944)
    rline(b,x,y,d,4+s*10,64,4+s*8,71,1,0xf7da92)
    rline(b,x,y,d,4+s*5,43,4+s*16,34,4,0x865b39)
   }
  }
  if(guarding)stamp(b,shield,x+round((16-f*10)*d),y-23+round(f*6),d,.366)
  stamp(b,helm,x+d*4,y-52,d,.364)
 }else if(c==='cantor'){
  for(let j=0;j<11;j++){
   const a=j*.314
   rline(b,x,y,d,4+cos(a)*11,49+sin(a)*11,4+cos(a)*15,49+sin(a)*15,1,0xd8a44b)
  }
  rline(b,x,y,d,-2,53,3,68,4,0x633239);rline(b,x,y,d,4,67,9,54,5,0x9a603d)
  rline(b,x,y,d,4,68,4,55,1,0xffdb83)
  stamp(b,skull,x+5*d,y-47,d,.366)
 }else if(c==='ambusher'){
  for(let j=0;j<5;j++){
   const v=55-j*3
   rline(b,x,y,d,3,v,-13-j*2,v-7+sin(t*.07+j)*3,2,j%2?0x753334:0x381a25)
  }
  stamp(b,skull,x+d*7,y-46,d,.366)
 }else if(c==='crawler'){
  for(let j=-3;j<=3;j++){
   const u=j*5,v=18-Math.abs(j)-e.pose.dip
   rline(b,x,y,d,u,v,u-5,v+9,3,0x493143);rline(b,x,y,d,u,v+2,u-6,v+11,1,0xd4ba98)
   rline(b,x,y,d,u,v,u+4,6,2,0x886150)
  }
 }else if(c==='gargoyle'){
  b.style(S_GARGOYLE)
  const q=sin(t*.17),u=-17+q*6,v=32+e.pose.air*10+q*10-e.pose.dip
  for(let j=0;j<4;j++){
   const ax=-13-j*10,ay=24-j*2+q*6
   b.tri(x+u*d,y-v,x+ax*d,y-ay,x+(ax-10)*d,y-ay+2,j%2?0x584050:0x372c43)
   rline(b,x,y,d,u,v,ax,ay,1,0xab978e)
  }
  rline(b,x,y,d,2,15,u,v,4,0x5c5866);rline(b,x,y,d,3,17,u,v+2,1,0xc3b5a6)
  rline(b,x,y,d,u,v,-55,17+q*6,2,0x96858a);rline(b,x,y,d,u,v,u-3,v+7,1,0xe7c58d)
 }
}
export function remains(r,e){
 const b=r.batch,d=e.d,x=round(e.x),y=e.y-(e.miniboss||e.type==='rifle'?e.homeOffset:0)
 b.style(S_REMAINS)
 const fur=e.type==='dog',h=fur?4:6
 b.ellipse(x,y+3,21,2,0,0x300d1a)
 for(let i=-3;i<=3;i++){
  const u=x+i*d*4
  b.ellipse(u,y-1,7,h-Math.abs(i),.18*i,i%2?0x211822:0x352538)
  b.line(u-3,y-h+2,u+3,y,1,i%2?0x78605a:0x52212c)
 }
 b.line(x-9*d,y-4,x-21*d,y,3,0x493439)
 if(!fur)stamp(b,skull,x+14*d,y-3,d,.403)
 if(e.variant==='knight')stamp(b,shield,x-11*d,y-6,d,.404)
 if(e.type==='fork'||e.type==='rifle')b.line(x-20*d,y+1,x+27*d,y-2,2,0x695245)
}
export function haunt(r,g,t,left,show,reduced){
 const b=r.batch,fx=r.fx
 if(!reduced&&g.zone===0){
  for(let wi=0;wi<3;wi++){
   const x=WIN_XS[wi]
   if(!show(x)||(g.p.vow&&x===278))continue
   const y=x===278?166:121,shift=round(6*sin(t*.018+x))
   b.style(S_WIN_EMIS)
   for(let i=-10;i<=10;i++){
    const top=y-24+Math.abs(i)*1.15
    b.line(x+i,top,x+i,y+8,1,i%4?0xac5630:0x713324)
   }
   b.style(S_EMIS0)
   b.ellipse(x+shift,y-6,3,4,0,0x1b1321)
   b.tri(x+shift,y-5,x+shift-6,y+8,x+shift+5,y+8,0x1b1321)
   for(let si=0;si<2;si++){
    const s=SIDES[si]
    b.line(x+s*11,y+9,x+s*11,y-12,3,0x3c3137)
    b.line(x+s*11,y-12,x,y-26,3,0x4c4145)
   }
   b.line(x,y-23,x,y+9,2,0x271e24);b.line(x-11,y-8,x+11,y-8,2,0x30212a)
   b.line(x-13,y+9,x+13,y+9,3,0x645056)
  }
 }
 const boss=g.boss
 if(boss&&boss.act==='change'){
  const u=boss.age/78,swell=sin(u*PI)
  const color=boss.type==='cleric'?0xffd6a1:boss.type==='malakor'?0xf0ddff:0xff273c
  fx.style(FX_ADD_405)
  const X=boss.x,Y=boss.y-48
  if(boss.type==='malakor'){
   for(let k=0;k<24;k++){
    const a=k*PI/12+u*.74
    fx.line(X+cos(a)*55,Y-34+sin(a)*55,X+cos(a)*133,Y-34+sin(a)*133,1,color,.6*swell)
   }
  }else if(boss.type==='valen'){
   for(let si=0;si<2;si++){
    const d=SIDES[si]
    for(let j=0;j<5;j++){
     const a=u*PI*1.5+j*.16
     fx.line(X+d*23*cos(a),Y+30-14*j,X+d*83*cos(a-.6),Y-35-18*j,1,color,.67*swell)
    }
   }
  }else{
   for(let si=0;si<2;si++){
    const d=SIDES[si]
    for(let j=0;j<12;j++){
     const w=j*7
     fx.line(X+d*w,Y+42-3*sin(j),X+d*(w+7),Y+40-6*sin(j+1),1,color,swell)
     fx.line(X+d*w,Y+38,X+d*(w+8),Y+38-swell*(14+j*6),1,color,swell*.36)
    }
   }
  }
  fx.style(FX_ALPHA_0)
 }

 if(g.zone===3||g.zone===1){
  for(let j=0;j<3;j++){
   const x=round((g.zone===3?2960:1220)+j*188+sin(.008*t+j)*52)
   if(!show(x))continue
   const y=(g.zone===3?201:354)+sin(t*.04+j)*4
   fx.style(FX_ADD_46)
   fx.ellipse(x,y-19,3,5,0x92a6c2,.29)
   for(let i=-4;i<=4;i++)fx.line(x+i,y-14,x+i*2+sin(t*.04+i)*2,y+11+sin(i*13)*6,1,0x829bb6,.16)
  }
 }
 fx.style(FX_ALPHA_413)
 if(g.p.cleric||boss?.type==='cleric'&&boss.phase===2){
  for(let j=0;j<32;j++){
   const x=2050+j*17
   if(!show(x))continue
   const v=sin(j*33)*6
   fx.line(x,233,x+v,238,2,0x120b19,.93);fx.line(x+v,238,x+10,246,1,0x191421,.87)
   fx.line(x+1,233,x+v+1,238,1,0xcf9b72,.6)
  }
 }
 if(boss?.phase===2||g.p.malakor){
  const church=g.zone===4,ash=g.zone===2
  for(let j=0;j<45;j++){
   const phase=((j*79+t*(church?1.7:.68))%280)/280
   const x=left+(j*139%524)+sin(t*.03+j)*9,y=phase*236
   const c=church?CHURCH_COLS[j%3]:ash?0xf8c586:0xf7e5d2
   fx.line(x,y,x+cos(t*.1+j)*(church?3:1),y+(church?5:2),1,c,.66)
  }
 }
 for(let ei=0,en=g.enemies.length;ei<en;ei++){
  const e=g.enemies[ei]
  if(!e.boss||e.act!=='dead'||e.age>=67||!show(e.x))continue
  const v=e.age/67
  fx.style(FX_ADD_33)
  for(let i=0;i<32;i++){
   const a=i*2.4,x=e.x+cos(a)*v*84,y=e.y-38+sin(a)*v*56
   if(e.type==='cleric')fx.line(x,y,x+cos(a)*14,y+sin(a)*18,2,0xe5bf82,1-v)
   else if(e.type==='valen')fx.line(x,y-v*65,x+sin(i)*4,y-v*65+6,1,0xff4b32,1-v)
   else fx.line(x,e.y,x,e.y-v*240,1,0xf7ddad,(1-v)*.5)
  }
 }
 fx.style(FX_ALPHA_0)
}

export function furnishings(r,item,t){
 const b=r.batch,x=item.x,y=item.y-item.offset,w=item.w/2,h=item.h
 const oak=0x522e27,iron=0x423947,gilt=0xb5824d,lit=0x966249
 b.style(S_FURN)
 if(item.hp<=0){
  for(let j=-2;j<=2;j++)fline(b,x,y,j*6,0,j*6+5,2+j%2,2,j%2?oak:iron)
  return
 }
 if(item.kind==='barrel'){
  b.ellipse(x,y-12,10,13,0,oak)
  for(let i=-3;i<=3;i++)fline(b,x,y,2*i,2,2*i,22,1,i%2?lit:0x341b20)
  for(let bi=0;bi<3;bi++){
   const v=BARREL_V[bi]
   fline(b,x,y,-8,v,8,v,3,iron);fline(b,x,y,-8,v+1,6,v+1,1,0x988172)
  }
  b.ellipse(x,y-23,8,2,0,lit);b.ellipse(x,y-23,6,1,0,oak)
 }else if(item.kind==='candelabra'){
  fline(b,x,y,0,1,0,28,3,gilt)
  for(let si=0;si<2;si++){
   const d=SIDES[si]
   fline(b,x,y,d*6,1,0,6,2,gilt);fline(b,x,y,0,15,d*6,21,2,gilt)
  }
  for(let i=-1;i<=1;i++){
   const v=h-3-Math.abs(i)*6
   fline(b,x,y,i*6,v-6,i*6,v,2,0xf0d090)
   b.style(S_EMIS220);b.ellipse(x+i*6,y-v-2,1.3,2.7+sin(t*.27+i)*.65,0,0xffab48)
   b.style(S_EMIS0)
  }
 }else if(item.kind==='pew'){
  fline(b,x,y,-w,10,w,10,4,oak);fline(b,x,y,-w,12,w,12,1,lit)
  for(let si=0;si<2;si++){
   const d=SIDES[si]
   fline(b,x,y,d*11,0,d*11,21,5,oak);fline(b,x,y,d*11-1,2,d*11-1,20,1,lit)
   b.circle(x+d*11,y-21,2,gilt)
  }
 }else if(item.kind==='barricade'){
  for(let i=-2;i<=2;i++){
   const u=i*5,v=h-3+3*(i%2)
   fline(b,x,y,u,0,u-3,v-5,4,oak);fline(b,x,y,u+1,1,u-2,v-4,1,lit)
   b.tri(x+u-5,y-v+5,x+u-3,y-v,x+u-1,y-v+5,gilt)
  }
  fline(b,x,y,-w,7,w,14,4,iron)
 }else{
  for(let i=-9;i<=9;i+=3)fline(b,x,y,i,0,i,h,3,i%2?oak:0x402429)
  fline(b,x,y,-w,2,w,2,3,lit);fline(b,x,y,-w,h-2,w,h-2,3,lit)
  fline(b,x,y,-w+2,2,w-2,h-2,3,lit)
  b.circle(x+2-w,y-2,1.25,gilt);b.circle(x+2-w,y-(h-2),1.25,gilt)
  b.circle(x+w-2,y-2,1.25,gilt);b.circle(x+w-2,y-(h-2),1.25,gilt)
 }
 if(item.hp<item.maxHp){fline(b,x,y,0,h,3,h*.55,1,0x130c15);fline(b,x,y,3,h*.55,-4,3,2,0x1e121a)}
}
export function windlass(r,point,open){
 const b=r.batch,x=point.x,y=point.y-point.offset
 b.style(S_WINDLASS)
 for(let v=25;v<138;v+=4)b.ellipse(x,y-v,v%8===1?1.4:.8,2.5,0,0x655253)
 b.line(x-9,y,x,y-22,4,0x513233);b.line(x+9,y,x,y-22,4,0x513233)
 b.circle(x,y-17,10,0x281b26);b.circle(x,y-17,9,0x97704c);b.circle(x,y-17,7,0x312431)
 for(let i=0;i<8;i++){
  const a=i*PI/4
  b.line(x,y-17,x+10*cos(a),y-17+10*sin(a),1.7,0x987355)
 }
 b.style(open?S_EMIS145:S_EMIS40);b.circle(x,y-17,3,open?0x9adbee:0xf3a44a);b.style(S_EMIS0)
}

// Ragged cuff, three torn fingers and a splinter of bone at the cut.
const cuff=compileSprite([
'.....kagk......',
'.kRwaasYkskk...',
'PobBcsmGamsiIk.',
'.kRrcasGasmOioi',
'..BkaasqkskoiP.',
'..rk.ke.k..io..'],7,3,true)
const talon=compileSprite([
'....kkHh..kIP.',
'..kRHFfhhOI...',
'PrBbhHHhOoiik.',
'.kRrzhhhk..oIP',
'..kzZHhhoIk...',
'....kkk..iP...'],6,3,true)
export function fragment(r,p){
 stampRot(r.batch,p.claw?talon:cuff,p.x,p.y,p.angle,p.vx<0?-1:1,.363,0)
}
