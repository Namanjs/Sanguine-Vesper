const {sin,cos,PI,round}=Math
export const places=['Drowned Basilica','Ossuary','Clockwork Monastery','Garden of Martyrs','Observatory']
const colors=[[.19,.68,1],[1,.49,.19],[1,.36,.08],[1,.48,.39],[.48,.45,1]]
const accents=[0x8cdeff,0xffcb78,0xffaf4c,0xffddd0,0xbcb3ff]
function portal(r,x,y,id,t){
 const b=r.batch,c=accents[id]
 b.style({z:.463,shade:'bevel',occ:0,emis:0,outline:null})
 b.tri(x-16,y-45,x,y-66,x+16,y-45,0x140f1e)
 for(let i=-15;i<=15;i+=3)b.line(x+i,y-46,x+i,y,3,i%2?0x211c28:0x16121b)
 for(let d of [-1,1]){
  for(let i=0;i<3;i++){
   const u=x+(16+i*3)*d
   b.line(u,y,u,y-44,3,i===1?0x86654c:0x473b46)
   b.line(u,y-44,x,y-66-i*4,3,i===1?0xcfa36d:0x473b46)
  }
  for(let v of [4,8,41,45])b.line(x+d*13,y-v,x+d*24,y-v,3,0x826858)
  b.line(x+d*14,y-9,x+d*5,y-9,2,0x936742)
 }
 b.line(x,y,x,y-49,1,0xb3855d)
 b.style({emis:110});b.circle(x,y-32,8,c)
 b.style({emis:0});b.circle(x,y-32,7,0x171522)
 for(let i=0;i<=id;i++)b.line(x-id*2+i*4,y-35,x-id*2+i*4,y-29,1,c)
 b.style({emis:0})
 r.addLight({kind:'point',x,y:y-32,radius:65,intensity:.85+.12*sin(.065*t),color:colors[id],soft:true})
}
export function entrances(r,t,show){
 for(const [i,x] of [489,1580,1960,3460,3660].entries())if(show(x))portal(r,x,i===1?384:232,i,t)
}
function wheel(r,x,y,R,a,c=0x99633d,z=.59){
 const b=r.batch
 b.style({z,occ:0,shade:'bevel',outline:null,emis:0})
 for(let i=0;i<36;i++){
  const k=a+i*PI/18,u=cos(k),v=sin(k)
  b.line(x+u*R,y+v*R,x+cos(k+.18)*R,y+sin(k+.18)*R,6,c)
  b.line(x+u*(R-3),y+v*(R-3),x+cos(k+.18)*(R-3),y+sin(k+.18)*(R-3),1,0xe5b579)
  if(i%2===0)b.line(x+u*R,y+v*R,x+u*(R+6),y+v*(R+6),4,c)
  if(i%6===0)b.line(x,y,x+u*R,y+v*R,4,c)
 }
 b.circle(x,y,10,0x342b35);b.circle(x,y,6,c);b.circle(x,y,2,0xffdb91)
}
export function sanctuary(r,g,t,show){
 const b=r.batch,fx=r.fx,id=g.room,c=accents[id]
 for(let i=0;i<5;i++){
  const x=112+202*i
  if(!show(x))continue
  r.addLight({kind:'point',x,y:145+sin(t*.05+i)*8,color:colors[id],radius:166,intensity:1.1,soft:true})
  fx.style({z:.56,blend:'add'})
  fx.band(x-11,1,x+56,230,9,38,c,.086+.023*sin(.03*t+i))
  if(id===2&&i%2===0){
   const t=g.p.districts.puzzles.clockworkBrake?0:g.roomTime
   wheel(r,x,52,50,t*.008)
   wheel(r,x+72,98,28,-t*.014,0x725445)
  }
  if(id===4&&i%2===1){
   for(let j=0;j<4;j++){
    const a=t*.007/(1+j)+j*3
    fx.ring(x,78,46+j*8,1,c,.42,.35+j*.19)
    fx.star(x+cos(a)*(46+j*8),78+sin(a)*(46+j*8)*(.35+j*.19),4+j,c,.9,.4)
   }
  }
  for(let j=0;j<18;j++){
   const a=t*.018+8*j,y=(t*(id===3?.32:.12)+j*37)%230
   fx.line(x+cos(a)*55,y,x+cos(a)*55+(id===3?3:1),y+1,1,c,.24+.18*sin(j+t*.05))
  }
  fx.style({blend:'alpha',z:0})
 }
 for(const item of g.roomObjects||[]){
  const {x,kind}=item,y=item.y-(item.offset||0)
  if(!show(x))continue
  if(item.taken||item.hp===0||item.used||kind==='water'||item.revealed===false)continue
  if(kind.endsWith('Door')){
   portal(r,x,y,item.targetRoom??id,t)
   if(item.locked){
    b.style({z:.42,shade:'bevel',emis:0})
    for(const d of [-1,1])for(let i=-14;i<=14;i+=2)b.ellipse(x+i,y-22+d*i,i%4?1:2,1.6,0,0x96735b)
    b.rect(x-3,y-26,7,9,0xcba466);b.circle(x,y-22,1.6,0x120d17)
   }
   continue
  }
  b.style({z:.425,shade:'bevel',occ:0,outline:null,emis:0})
  if(kind==='gear'){
   wheel(r,x,y,item.radius,item.angle,0x765039,.446)
  }else if(kind==='blade'){
   const {pivotX:u,pivotY:v,angle:a}=item
   b.style({z:.369,shade:'bevel',emis:0})
   b.line(u,v,x,y,5,0x30212e);b.line(u-1,v,x-1,y,1,0xc49866)
   b.circle(u,v,7,0x60453c);b.circle(u,v,4,0xd69d53)
   for(let j=-1;j<1;j+=.125){
    const p=a+j,q=p+.125
    const X=k=>x+16*sin(k),Y=k=>y+16*cos(k)
    b.tri(x,y-7,X(p),Y(p),X(q),Y(q),j<0?0x687286:0x38333f)
    b.line(X(p),Y(p),X(q),Y(q),2,item.active?0xffdec3:0x636074)
   }
   b.circle(x,y,7,0x976044);b.style({emis:item.active?185:0});b.circle(x,y,3,item.active?0xff3926:0x17141a)
   b.style({emis:0})
  }else if(kind==='flower'){
   const hot=item.state==='bloom',v=hot?.6+.4*item.bloomRatio:item.bloomRatio,h=y-8-v*15
   b.line(x,y,x,h,3,0x536443)
   for(let d of [-1,1]){
    b.tri(x,y-1,x+d*14,y-13,x+d*8,y-2,0x60684a)
    b.line(x,y-2,x+d*12,y-10,1,0xaaa664)
    for(let i=0;i<4;i++){
     const u=x+d*(2+i*3*v)
     b.line(x,h,u,h-9+i*v*4,4,item.hazard?0x87263d:0xddd2ac)
     b.line(u,h-7+i*v*4,u+d*2,h-11+i*v*4,2,hot?0xff392f:0xffdfb7)
    }
   }
   b.style({emis:145});b.circle(x,h-4,2.5,item.hazard?0xfe5230:0xfff1a6);b.style({emis:0})
   if(item.hazard&&hot)fx.ring(x,y-2,item.radius,1.5,0xff3920,.94,.26)
   else if(item.hazard&&item.state==='bud'&&(g.roomTime+item.phaseOffset)%240>=110)fx.ring(x,y-2,item.radius,1,0xffb166,.72,.26)
  }else if(kind==='switch'){
   b.line(x,y,x,y-20,6,0x704e38)
   if(item.variant==='wheel')wheel(r,x,y-21,10,item.activated?1.2:.4,0xc48149,.421)
   else{
    const u=x+(item.activated?11:-11)
    b.line(x,y-12,u,y-30,4,0xba9668);b.circle(u,y-30,4,0xe1bd84)
   }
   b.circle(x,y-14,4,0xb58652)
   if(!item.activated)fx.star(x,y-42,5,0xffefb9,.95,.5)
  }else if(kind==='starDial'||kind==='orrery'){
   const center=kind==='orrery',R=center?31:14,Y=center?y:y-22
   if(!center)b.line(x,y,x,Y,7,0x916442)
   b.circle(x,Y,R+2,0x9c7249);b.circle(x,Y,R,0x161320)
   for(let k=0;k<16;k++){
    const a=k*PI/8
    b.line(x+sin(a)*(R-1),Y+cos(a)*(R-1),x+sin(a)*(R-(k%4?2:5)),Y+cos(a)*(R-(k%4?2:5)),1,0xf4ce8c)
   }
   const hands=center?item.states.map(v=>v*PI/2):[item.angle]
   hands.forEach((a,i)=>{
    const u=x+(R-4-i*6)*sin(a),v=Y+(R-4-i*6)*cos(a)
    b.line(x,Y,u,v,2,0xf8e7c2);fx.star(u,v,5,cos(a)<-.99?0xffda80:0xb3a3ff,.99,.46)
   })
   fx.star(x,Y-R-4,5,0xffcc64,1,.45)
  }else if(kind==='breakableWall'){
   const vine=item.material==='vine'
   for(let j=0;j<item.h/8;j++)for(let i=-1;i<2;i++){
    const u=x+i*8,v=y-j*8-4
    b.rect(u-4,v-4,8,8,vine?0x344437:0x584749)
    if(!vine){
     b.ellipse(u,v,3.4,3.5,0,0xab957d)
     for(let d of [-1,1])b.circle(u+d*1.7,v,1,0x25151c)
    }else b.line(u-4,v-4,u+5,v+6,2,0x867449)
   }
   for(let j=0;j<item.h/8;j++)b.line(x+4*sin(j*4),y-j*8,x+4*sin((j+1)*4),y-j*8-8,2,0x130c16)
  }else if(/merchant/.test(kind)){
   b.tri(x-19,y,x,y-49,x+13,y,0x2b1d2b)
   for(let i=0;i<6;i++){
    b.line(x-14+i,y-1,x-5+i,y-32,1,0x785148)
    b.line(x-13+i,y-38,x-17-i,y-42+i,2,0xb18b66)
   }
   for(let j=-3;j<=3;j++)b.line(x+j,y-34,x+4*j,y-3,3,j%2?0x281a29:0x854537)
   b.ellipse(x,y-41,8,11,0,0x543144);b.ellipse(x+1,y-41,6,7,0x140f18)
   b.line(x+12,y,x+9,y-51,2,0xbc8d58);b.circle(x+10,y-52,4,0xf2c780)
   for(let i=-2;i<=2;i++){
    b.line(x+i*2,y-34+Math.abs(i),x+i*3,y-30,1,0xc89557)
    b.line(x+i*2,y-49,x+i*4,y-57+Math.abs(i),1,0xac8155)
   }
   b.style({emis:120});b.circle(x-2,y-42,1,0xffc75b);b.circle(x+3,y-42,1,0xffc75b);b.style({emis:0})
   r.addLight({kind:'point',x:x+10,y:y-48,radius:55,color:[1,.53,.21],soft:true,intensity:.93})
  }else{
   b.rect(x-7,y-6,15,6,0x726061);b.rect(x-4,y-21,9,15,0x514450)
   b.rect(x-7,y-24,15,4,0xb28554)
   if(item.locked){b.circle(x,y-32,6,0x49374a);b.line(x-3,y-35,x+3,y-29,2,0xce9877);continue}
   fx.style({z:.39,blend:'add'});fx.star(x,y-32,9+sin(t*.12),c,.9,.4);fx.style({z:0,blend:'alpha'})
  }
 }
}
export function flood(r,g,t,left){
 const fx=r.fx,depth=g.waterDepth||0
 if(depth<1)return
 const top=232-depth
 fx.style({z:.29,blend:'alpha'})
 for(let i=0;i<524;i+=4){
  const x=left+i
  if(x<135||x>905)continue
  const y=top+sin(t*.11+i*.072)*1.3+sin(i*.23-t*.067)
  fx.line(x,y,x,242,4,0x16425a,.46)
  fx.line(x,y,x+4,y,1,0xb7edf3,.42+.32*sin(i*3+t*.06))
  fx.line(x,y+4+(i*7%11),x+6,y+4+(i*7%11),1,0x67a6cb,.23)
 }
 if(g.h.x>=135&&g.h.x<=905&&g.h.offset<depth)fx.ring(g.h.x,top,9+t%24,1,0xe1f8ff,.66*(1-t%24/24),.18)
 fx.style({z:0})
}
