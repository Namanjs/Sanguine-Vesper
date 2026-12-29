import { bakeReflection } from '../../engine/gfx/reflect.js'
import { setFrame } from '../../engine/core/scale.js'
import { layerStack } from '../../engine/world/stack.js'
import { registerPalette, buildPalette, rampFrom, mixRamps } from '../../engine/gfx/palette.js'
import { keyLight } from '../../engine/gfx/lightenv.js'
import { mergeEnv } from '../../engine/app/app.js'
import { bakeScene } from '../../engine/world/bake.js'
import { bakeOcclusion } from '../../engine/paint/rimbake.js'
import { paintSurface } from '../../engine/paint/form-surface.js'
import { formRound, formPlane, formRidged, formRelief } from '../../engine/paint/form-frame.js'
import { shapePoly, shapeRect } from '../../engine/paint/form-shape.js'
import { patternOf } from '../../engine/paint/form-material.js'
import { valueNoise as N, hash2 } from '../../engine/core/rng.js'
import { OCC_CAST } from '../../engine/gfx/pixelbuf.js'
import plan from './plan.json' with {type:'json'}
export const [W,H]=plan.size, [END,HEIGHT]=plan.scene
setFrame(W,H)
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
export const stack=layerStack({planes:3,near:1,sky:true,haze:{color:0x665060,from:.068,to:.33},quiet:true})
const ramp=rampFrom, ceil=Math.ceil, round=Math.round, sin=Math.sin, cos=Math.cos
const rock=ramp([0x0b0a12,0x302d38,0x686375,0xaba6ac],10)
const tin=ramp([0x07070e,0x202331,0x575769,0xa09a9a],9)
const sky=ramp([0x0a0a13,0x1f202e,0x474154,0x963947,0xcd5445,0xff9982],36)
const lunar=ramp([0x870e32,0xc91e33,0xed3c34,0xff7051,0xffbe7e],24)
const fire=ramp([0x160e19,0x53212b,0x942f24,0xd8692a,0xffb446,0xffedd2],22)
const blood=ramp([0x230711,0x710522,0xd50d2e,0xff6561],12)
export const R_COAT=[0x0b0b13,0x191a27,0x2b2c3e,0x44475d,0x676d84,0x97a0b5]
export const R_STEEL=[0x090a10,0x1e222f,0x3b4355,0x647185,0x93a3b8,0xc7d4de,0xf6f0de]
export const R_LEATHER=[0x120c0e,0x2a1b19,0x482f28,0x6e4a3b,0x9a6d54,0xc79c7b]
export const R_BRASS=[0x1e130c,0x492e18,0x7e532b,0xb68144,0xe4b66d,0xffe4a8]
export const R_WINE=[0x16050c,0x370a18,0x661325,0x991e31,0xcf333e,0xf26f68]
export const R_BONE=[0x1a1719,0x3a3435,0x655c59,0x94897d,0xc3b7a1,0xebe2ce]
export const R_HIDE=[0x110f12,0x262124,0x423a3a,0x645952,0x8a7d6f,0xb5a690]
export const R_FUR=[0x08070c,0x18151e,0x2d2834,0x494250,0x6e6575]
export const R_SKIN=[0x1f1415,0x4a312c,0x7b564b,0xac8370,0xd8b69d]
const mixed=mixRamps([rock,tin],[[.62,.76,1],[3,1.06,.26]],{steps:11,fill:[.09,.09,.13],from:0,to:1})
registerPalette('vespers',buildPalette({ramps:[sky,lunar,fire,blood,rock,tin,...mixed,
 R_COAT,R_STEEL,R_LEATHER,R_BRASS,R_WINE,R_BONE,R_HIDE,R_FUR,R_SKIN,
 ramp([0x04050a,0x141522,0x333649,0x687285,0xbec9cd,0xfff3dc],22),
 ramp([0x334054,0x63808b,0x91abc2],6),ramp([0x49323c,0x755361,0xbb8e94,0xe9c2b1],8),ramp([0x4d3038,0x875043,0xcb885c,0xffd7ab],8)]}))
export function lighting(title) {
 const key=keyLight({azimuth:126,elevation:31,intensity:title?.86:1.12,color:[.54,.68,1],actor:20,length:54})
 const env=mergeEnv(key,{palette:'vespers',ambient:{near:[.105,.108,.158],far:[.168,.16,.22],form:.55},
 sun:{cookie:{kind:'cloud',far:.6,scale:185,contrast:.36,speed:7,wind:[-1,.12],fps:12}},
 areas:[],lights:{dither:0},occlusion:{fill:.76,key:.46},actorLight:[.60,.56,.58],
 bloom:{intensity:1.22,threshold:.95,halo:0,radius:6,emissive:.6,glow:{radius:7,gain:1.6}},grade:{dither:0,contrast:1.08},
 rim:{plane:true,width:1,minThick:6,gain:.82,solid:.11,color:[1,.42,.27]},litClamp:.82})
 return stack.apply(env)
}
const at=(r,v)=>r[clamp(Math.floor(v),0,r.length-1)]
// Fractal strata are sampled in the sky's coordinates. A broad cloud shelf crosses the bottom of the moon.
function skyfield(p,title,dawn) {
 const disc=dawn?ramp([0x765656,0xc79279,0xffe7b7,0xfff2cb],24):lunar
 const cx=title?364:310,cy=title?92:73,R=title?65:51
 p.brush({z:1,occ:0,ztest:false})
 for(let y=0;y<Math.min(290,p.h);y++)for(let x=0;x<p.w;x++){
  const u=(x-cx)/R,v=(y-cy)/R,d=u*u+v*v
  const f=N(x/79,y/31,81),g=N(x/28+f*2,y/12,85),h=N(x/11,y/6+g,67),k=N(x/5,y/2.2,145)
  const billow=(f-.5)*1.25+(g-.5)*.68+(h-.5)*.37+(k-.5)*.19
  const vapor=1-clamp((d-1)/5), altitude=clamp((y+6)/161)
  let level=6+altitude*12+vapor*11+billow*13
  const veil=N(x/67+2,y/5+g*.48,23)*.72+N(x/23,y/2.2,51)*.28
  if(veil>.58)level-=(veil-.58)*29
  let col=at(sky,level)
  if(d<=1){
   let a=N(x/18,y/16,6),b=N(x/9+a,y/8,44),c=N(x/3,y/3,48)
   const maria=(a-.45)*9+(b-.5)*5+(c-.5)*3
   col=at(disc,12-v*6+Math.sqrt(1-d)*3+maria+(d>.95?5:0))
   if((veil>.68 && v>-.45)||(v>.48 && veil+v*.21>.69)||v>.75+billow*.43)
     col=at(sky,level+2-10*(veil-.64))
  }
  p.put(x,y,col)
 }
}
const lead=0x1a1822, iron=0x292837, brass=0xb17b48, gilt=0xfad08b
// Architectural pen. Thin ornaments carry their own face angle. Large forms use the surface pipeline.
function pen(p,z,rng) {
 const face=(nx=0,ny=0,emis=0,occ=0)=>p.brush({z,nx,ny,emis,occ,ztest:false,mat:0})
 const B=(x,y,w,h,c)=>p.rect(round(x),round(y),round(w),round(h),c)
 const L=(x,y,X,Y,c,w=1)=>p.line(round(x),round(y),round(X),round(Y),c,w)
 const P=(c,...pts)=>{let v=[];for(let i=0;i<pts.length;i+=2)v.push([round(pts[i]),round(pts[i+1])]);p.poly(v,c)}
 const D=(x,y,a,c)=>p.disc(round(x),round(y),a,c)
 function stone(x,y,w,h,t=4,type='wall',r=rock,occ=0){
  x=round(x);y=round(y);w=round(w);h=round(h);if(w<1||h<1)return
  let shape=shapeRect(x,y,w,h),post=type==='post',floor=type==='floor',pitch=floor?62:type==='lip'?52:0
  let form=post?formRound({of:'cylinder',box:[x,y,w,h],bands:5}):formPlane({pitch})
  form=formRidged(form,{along:post?'v':'u',period:post?4:floor?8:7,profile:post?'vee':'step',depth:1.4,tilt:.55})
  paintSurface(p,shape,form,{ramp:r,body:t,pattern:patternOf(post?'boards':'courses',{cell:post?[4,20]:floor?[16,8]:[16,7],seed:x+123,jitter:.32}),occ,wear:.24,seed:x*7+y,
    light:floor?{gloss:.67,reflect:.52,receive:.64}:post?{gloss:.19}:{}},{z,ztest:false});face()
 }
 function arc(x,y,r,c,w=1,start=0,end=Math.PI*2,sy=1){
  let a=start;for(let i=1,n=ceil((end-start)*r*.78);i<=n;i++){let b=start+(end-start)*i/n;L(x+r*cos(a),y+sy*r*sin(a),x+r*cos(b),y+sy*r*sin(b),c,w);a=b}
 }
 function cross(x,y,h,c){B(x,y-h,1,h,c);B(x-h*.23,y-h*.72,h*.46,1,c);D(x,y-h*.72,h>15?1.65:1,c)}
 function lancet(x,y,w,h,c,trim,lit=0) {
  let a=w*.5,b=y+w*.86
  face(.4,.19);P(trim,x,y-2,x+a+1,b,x+a+1,y+h+1,x-a-1,y+h+1,x-a-1,b)
  face(0,-.22,lit);P(c,x,y,x+a,b,x+a,y+h,x-a,y+h,x-a,b)
  face(-.6,-.1);if(w>=5){B(x,b,1,h-w*.86,lead);B(x-a,b+3,w,1,lead);if(h>22)B(x-a,y+h-7,w,1,lead)}
  face()
 }
 function rose(x,y,r) {
  face();D(x,y,r+3,lead);arc(x,y,r+2,rock[5]);arc(x,y,r,brass)
  face(0,0,52);D(x,y,r-1,0xb55939);D(x,y,r*.64,0xec9749)
  face();for(let k=0;k<8;k++){let a=k*Math.PI/4;L(x,y,x+cos(a)*r,y+sin(a)*r,lead,r>12?2:1);if(r>11)arc(x+cos(a+.39)*r*.7,y+sin(a+.39)*r*.7,.19*r,lead)}
  arc(x,y,r*.5,lead);D(x,y,r*.25,lead);face(0,0,95);D(x,y,r*.13,gilt);face()
 }
 function needle(x,y,b,w,t=3,rich=true){
  const r=w/2,h=b-y,cap=y+h*rng.range(.31,.57),c=tin[t]
  face(.56,-.21);B(x-r,cap,w,b-cap,c)
  face(-.59,.15);B(x+w*.19,cap,w*.31,b-cap,tin[t-1])
  face(.53,-.3);P(c,x,y,x+r+1,cap,x-r-1,cap)
  face(-.68,-.15);P(tin[t-1],x,y,x+r+1,cap,x+1,cap)
  face(.32,-.64);L(x,y+3,x-r-1,cap,tin[t+1]);L(x,y+6,x+1,cap,tin[t+1]);cross(x,y+3,round(w*.33+5),c)
  for(let j=0;j<4;j++){let f=.24+j*.19,yy=y+(cap-y)*f
   for(let s of [-1,1]){B(x+s*r*f-1,yy,3,2,c);L(x+s*r*f,yy,x+s*(r*f+1),yy-3,c)}}
  if(w<7)return
  for(let i of [-1,1]){
   face(i*.52,-.18);B(x+i*r-1,cap-6,3,b-cap+6,tin[t]);P(c,x+i*r-2,cap-5,x+i*r,cap-w*.96,x+i*r+2,cap-5)
   face(.35,-.64);B(x+i*r-2,cap+1,5,2,tin[t+1])
  }
  for(let yy=cap;yy<b-5;yy+=round(w*1.52)){
   face(.16,-.77);B(x-r-2,yy,w+4,2,tin[t+1]);face(0,.6);B(x-r,yy+2,w,2,c)
   let n=w>17?3:2;for(let j=0;j<=n;j++){face(.57,-.34);B(x+(j-n*.5)*w*.25,yy+3,1,w*1.34,tin[t+1])}
   for(let j=0;j<n;j++){
    let on=rich&&rng()>.47
    lancet(x+(j-(n-1)*.5)*w*.25,yy+5,w*.17,w*1.04,on?rng.pick([0xcc7642,0xeb9441,0x86412f]):lead,tin[t+1],on?38:0)
   }
  }
 }
 function church(x,y,k) {
  const m=round(41*k), b=y+166*k
  for(let i of [-1,1]){
   needle(x+i*m*1.62,y+47*k+rng.int(0,20),b,14*k,2)
   for(let j=0;j<3;j++){
    const xx=x+i*m*.92,yy=y+(40+j*24)*k
    face(.46,-.48);P(tin[3],xx,yy,xx+i*m*.68,yy+33*k,xx+i*m*.68,yy+47*k,xx+i*m*.47,yy+26*k,xx,yy+9*k)
    L(xx,yy,xx+i*m*.68,yy+33*k,rock[4],2)
   }
  }
  stone(x-m,y+44*k,m*2,ceil(b-y),3)
  face(.32,-.4);P(tin[3],x-m,y+46*k,x,y+6*k,x+m,y+46*k)
  for(let j=-5;j<=5;j++){
   let xx=x+j*m*.13
   face(-.5,-.36);L(xx,y+(10+Math.abs(j)*5)*k,xx,y+38*k,tin[4],1)
   if(Math.abs(j)>2)lancet(xx,y+(29+Math.abs(j)*2)*k,2*k,22*k,tin[1],tin[4])
  }
  for(let i of [-1,1]){
   L(x,y+5*k,x+i*m,y+46*k,tin[5],2)
   for(let j=0;j<6;j++)B(x+i*j*6*k,y+6*(j+1)*k-2,2,5,iron)
   needle(x+i*m*.87,y-rng.int(12,37)*k,b,22*k,3)
   needle(x+i*m*.58,y+30*k,b,6*k,3)
  }
  cross(x,y+9*k,16*k,iron);rose(x,y+48*k,15*k)
  for(let i=-2;i<=2;i++)lancet(x+i*8*k,y+(78+Math.abs(i)*4)*k,5*k,42*k,0xdf833d,rock[5],42)
 }
 function roofs(x,y,w,h){
  stone(x,y,w,h,3,'wall',tin)
  const peak=x+w*rng.range(.22,.68),top=y-w*rng.range(.38,.86)
  face(.52,-.48);P(tin[3],x-4,y,peak,top,x+w+4,y)
  face(-.6,-.29);P(tin[2],peak,top,x+w+4,y,peak+5,y)
  for(let i=y-4;i>top;i-=4){let u=(i-top)/(y-top);L(peak-u*(peak-x+3),i,peak+u*(x+w+3-peak),i,tin[2])}
  face(.39,-.7);L(x-4,y,peak,top,tin[5],2);L(peak,top,x+w+4,y,tin[4],2);B(x-4,y,w+8,3,tin[4])
  if(rng()>.35){let u=x+w*.41;P(tin[2],u-6,y-1,u-6,y-12,u,y-19,u+6,y-12,u+6,y);lancet(u,y-12,4,10,tin[1],tin[5]);L(u-6,y-11,u,y-19,tin[5])}
  let chim=x+w*(.63+hash2(x,y,321)*.28);stone(chim,top+4,6,(y-top)*.8,3);B(chim-1,top,8,4,tin[4])
  for(let j=y+7;j<y+h-13;j+=24)for(let i=x+8;i<x+w-4;i+=12){
   let on=rng()>.58;lancet(i,j,5,14,on?0xbf6635:0x0f1019,tin[4],on?40:0)
   B(i-4,j+14,9,2,tin[4])
  }
 }
 face()
 return {B,L,P,D,arc,face,stone,needle,church,roofs,cross,lancet,rose}
}
// Group low-contrast stone and vapour in the plane's own coordinates before any movement.
// The chosen texel brings its relief along.
function settlePlane(p,limit=41){
 const {w,h}=p,colors=new Uint32Array(p.albedo.buffer),aux=new Uint32Array(p.aux.buffer)
 const lim2=limit*limit
 for(let y=1,ym=h-1;y<ym;y++){
  const row=w*y
  for(let x=1,xm=w-1;x<xm;x++){
   const i=row+x,form=aux[i]
   if(!(form&255)||(form&65280))continue
   const here=colors[i],hr=here&255,hg=(here>>8)&255,hb=(here>>16)&255
   let best=lim2,other=i
   for(let k=0;k<4;k++){
    const off=k===0?-1:k===1?1:k===2?-w:w
    const j=i+off,aj=aux[j]
    if(!(aj&255)||(aj&65280))continue
    const there=colors[j]
    if(there===here&&aj===form){other=i;break}
    const dr=hr-(there&255),dg=hg-((there>>8)&255),db=hb-((there>>16)&255)
    const cost=dr*dr+dg*dg+db*db
    if(cost<best){
     const perp=k<2?w:1
     if(colors[j+off]===there||colors[j+perp]===there||colors[j-perp]===there){best=cost;other=j}
    }
   }
   if(other!==i){colors[i]=colors[other];aux[i]=aux[other]}
  }
 }
}
function skyline(ctx,title,dawn){
 const {layers:l,rng}=ctx
 skyfield(l.sky,title,dawn)
 let p=pen(l.bg3,.92,rng)
 for(let x=0;x<l.bg3.w+25;){
  let w=rng.int(7,27),y=rng.int(63,153)-21*cos(x*.029)
  if(!title){
   let gap=Math.abs(x-311)
   // The iron span crosses a gap in the upper city. The graveyard looks onto a sunken quartier.
   let chasm=130*clamp(1-Math.abs(x-738)/140),burial=x>845?43:0
   y=gap<57?y+53:y*.62-9+chasm+burial
   w=round(w*1.5)
  }else if(Math.abs(x-365)<55)y+=62
  p.needle(x,y,266,w,3,false);x+=rng.int(7,20)
 }
 p=pen(l.bg2,.8,rng)
 for(let x=-5;x<l.bg2.w+50;x+=rng.int(62,128))p.needle(x,rng.int(84,155),286,rng.int(12,32),2)
 if(title){p.church(288,74,.94);p.needle(470,32,280,33,2);p.needle(494,85,256,21,3);p.needle(454,88,240,15,2);p.needle(225,52,240,22);p.needle(397,102,279,12)}
 else {
  for(let [x,y,k] of [[35,7,1.45],[392,66,1.08],[702,58,1.31],[1060,44,1.27],[1470,54,1.13],[1810,43,1.36],[2015,71,1]])p.church(x,y,k)
  // Iconic Yharnam Astral Clocktowers rising in bg2 with backlit Gothic clockfaces & ornate hands!
  for(let [cx,cy,r] of [[248,54,15],[1245,42,18]]){
   p.stone(cx-r-5,cy-r-8,(r+5)*2,250-cy,2,'wall',tin)
   p.face(.45,-.35);p.P(tin[2],cx-r-8,cy-r-8,cx,cy-r-46,cx+r+8,cy-r-8)
   p.face(.3,-.55);p.L(cx-r-8,cy-r-8,cx,cy-r-46,tin[4],2);p.L(cx,cy-r-46,cx+r+8,cy-r-8,tin[3],2)
   p.cross(cx,cy-r-44,18,iron);p.rose(cx,cy,r)
   p.face();p.L(cx,cy,cx+r*.58,cy-r*.48,lead,2);p.L(cx,cy,cx-r*.38,cy-r*.66,lead,2);p.D(cx,cy,2.6,gilt)
  }
 }
 for(let x=-7;x<l.bg2.w;x+=56){p.stone(x,173,74,15,3);p.stone(x-2,170,56,3,4,'lip');for(let i=0;i<8;i++){p.B(x+i*7,162,1,8,tin[2]);p.B(x+i*7-1,163,3,2,tin[3])}p.B(x,166,56,1,tin[3]);p.stone(x,187,9,117,3,'post')
  for(let s of [-1,1])for(let i=0;i<24;i++)p.L(x+5+s*i,186,x+5+s*i,188+round((24-i)**2*.059),tin[3])}
 p=pen(l.bg1,.68,rng)
 for(let x=-18;x<l.bg1.w;){
  let w=rng.int(32,65),y=title?rng.int(206,250):rng.int(135,203)
  if(!title&&x>1350&&x<2110)y+=54
  p.roofs(x,y,w,127);x+=w-rng.int(1,6)
 }
 if(title){p.needle(237,98,293,25,2);p.needle(511,17,276,40,2)}
 settlePlane(l.sky,95);settlePlane(l.sky,95)
 for(let layer of [l.bg3,l.bg2,l.bg1])settlePlane(layer,68)
 for(let l1 of [l.bg1,l.bg2])bakeOcclusion(l1,{reach:3})
}
export const lamps=[ [42,160],[94,205,'lantern'],[307,148],[525,161],[693,195,'fire'],[925,156],[1056,184,'cage'],
 [1104,321],[1260,279,'cage'],[1483,302],[1640,333,'fire'],[1766,280,'cage'],[1916,160],[2048,141],[2260,150],[2520,143],[2688,205,'lantern'],[2767,145],[2940,170],[3200,154],[3460,182,'fire'],[3530,205,'lantern'],
 [3685,152],[3885,134,'cage'],[4065,134,'cage'],[4245,134,'cage'],[4405,186,'fire']]
export const ground=round(plan.shapes.find(s=>s.id==='road').shape.box[1]*HEIGHT)
export const crypt=round(plan.shapes.find(s=>s.id==='crypt').shape.box[1]*HEIGHT)
function stoneworks(ctx,title){
 const {layers:l,rng:r}=ctx,p=l.surface
 let {face,B,P,L,D,arc,stone,cross,lancet,rose}=pen(p,.51,r)
 function chain(x,y,X,Y,sag=0,w=1){
  let n=ceil(Math.hypot(X-x,Y-y)/(w*3))
  for(let j=0;j<n;j++){
   let a=j/n,b=(j+1)/n
   let u=x+(X-x)*a,v=y+(Y-y)*a+4*a*(1-a)*sag
   L(u,v,x+(X-x)*b,y+(Y-y)*b+4*b*(1-b)*sag,tin[1],j%2?Math.max(2,w):2*w+1)
   if(j%2===0)B(u-w,v,Math.max(1,w),Math.max(2,w),tin[4])
  }
 }
 function spike(x,y,h,w=3){
  face(-.67,-.29);B(x-1,y,2,h,tin[1]);P(tin[1],x-w,y+2,x,y-w*3,x+w,y+2,x,y+6)
  face(.66,-.5);L(x,y-w*3,x-w,y+2,tin[5]);B(x-w,y+6,w*2,2,tin[3]);B(x-1,y+8,1,h-8,tin[4])
 }
 function fence(x,X,y,h=34){
  for(let j=x;j<X;j+=9){
   let t=h+(j%2?3:-2)+r.int(-1,1)
   spike(j,y-t,t,2);face();B(j+3,y-20,3,2,tin[2]);B(j+4,y-24,2,14,tin[2]);B(j+3,y-13,3,2,tin[3])
  }
  for(let k of [9,23]){
   face(-.2,.47);B(x,y-k,X-x,3,tin[2]);face(.16,-.8);B(x,y-k,X-x,1,tin[5])
  }
 }
 function pillar(x,y,h,w){
  stone(x-w*.5,y-h,w,h,5,'post',rock,OCC_CAST)
  for(let i of [0,6,15,h-23,h-12,h-7]){
   let d=i%3?4:2
   stone(x-w*.5-d,y-h+i,w+d*2,i%3?5:3,i%3?4:6,'lip',rock,OCC_CAST)
  }
 }
 function arch(x,y,w,h,open){
  const b=y-h,d=w*.5
  for(let s of [-1,1]){
   pillar(x+s*(d+6),y,h-w*.58,11)
   for(let k=0;k<=10;k++){
    let u=d+k,a=x,v=b-k
    for(let i=1;i<=16;i++){
     let t=i/16,X=x+s*u*(t*1.78-t*t*.78),Y=b-k+t*(w*.65+k)
     face(-s*.48,k%5===0?-.64:.32);L(a,v,X,Y,rock[k%5===0?6:3+(i%3===0)],2)
     a=X;v=Y
    }
   }
   for(let i=0;i<3;i++){let xx=x+s*(d+6)+(i-1)*5;spike(xx,b+w*.5-(i===1?26:16),22,3)}
  }
  if(!open){
   face(.2,.4);P(lead,x-d,y,x-d,b+w*.59,x-d*.73,b+w*.26,x,b,x+d*.73,b+w*.26,x+d,b+w*.59,x+d,y)
   for(let j=-4;j<5;j++){let u=j*d/5,v=b+10+Math.abs(j)**1.72*3;spike(x+u,v,y-v,2)}
   for(let i of [12,41,63]){face(.6,-.3);B(x-d,y-i,w,3,tin[4]);for(let j=-4;j<=4;j++)D(x+j*d/5,y-i+1,1,brass)}
   for(let s of [-1,1]){
    for(let i=0;i<3;i++){arc(x+s*13,y-31-i*20,9,tin[4],2);arc(x+s*11,y-31-i*20,5,tin[3],2)}
    L(x+s*22,y-68,x+s*5,y-80,brass,2)
   }
   rose(x,b+26,10);cross(x,b-8,23,tin[4])
  }
 }
 function carriage(x){
  let y=222
  for(let a of [x-26,x+29]){
   for(let j=0;j<4;j++){let f=j*.7854;L(a-12*cos(f),y-12-12*sin(f),a+12*cos(f),y-12+12*sin(f),tin[2],2)}
   arc(a,y-12,13,tin[1],3);arc(a,y-12,14,tin[5],2);D(a,y-12,3,brass)
  }
  stone(x-39,y-56,76,34,2,'wall',tin)
  for(let i=-2;i<=2;i++)lancet(x+i*13,y-54,9,24,0x793525,brass,8)
  stone(x-42,y-59,82,4,4,'lip');stone(x-41,y-29,88,4,4,'lip')
  for(let a of [-1,1]){
   P(tin[2],x+a*41,y-59,x+a*12,y-69,x,y-69,x,y-59)
   spike(x+a*37,y-64,7);L(x+38,y-24,x+64,y-29,tin[2],2)
  }
  cross(x,y-66,12,iron)
 }
 function statue(x,y,h) {
  pillar(x,y,26,22)
  let b=y-27,k=h-26
  for(let s of [-1,1]){
   face(.4*s,-.4);P(rock[5],x,b-28,x+s*28,b-k-10,x+s*24,b-32,x+s*8,b-13)
   for(let j=0;j<6;j++)L(x+s*(28-j*2),b-k-9+j*5,x+s*6,b-15+j,rock[j%2?4:6],2)
  }
  face(-.46,-.12);P(rock[6],x-12,b,x-8,b-k+12,x,b-k,x+8,b-k+12,x+12,b)
  for(let i=-4;i<=4;i++){face(sin(i)*.8,-.25);L(x+i*2.6,b-2,x+i,b-k+18,rock[4+i%2],2)}
  face(.46,-.46);D(x,b-k+5,7,rock[6]);arc(x,b-k+5,10,brass)
  face(-.66,.16);P(tin[2],x-5,b-k+8,x,b-k+1,x+5,b-k+8,x,b-k+14)
  for(let s of [-1,1]){
   face(.5*s,-.32);L(x+s*8,b-k+16,x+s*10,b-k+28,rock[6],5);L(x+s*10,b-k+28,x+s*2,b-k+10,rock[5],4)
   L(x+s*2,b-k+6,x+s*2,b-k+20,0x291b26)
  }
 }
 function lamp(x,y,type){
  let b=y>240?crypt-5:ground-6
  if(type==='fire'){
   // Towering Bloodborne crucified Beast Effigy burning atop the Central Pyre!
   for(let j=0;j<21;j++){
    let d=r.int(-26,26);face(.55,-.45);L(x+d,b,x-d*.52,b-r.int(12,48),r.pick([0x401f23,0x282029,0x492924]),r.int(3,6))
   }
   // Heavy timber crucifixion gallows
   face(.4,-.3);B(x-2,b-82,5,82,0x261a1d);B(x-26,b-66,52,5,0x261a1d);L(x-24,b-64,x+24,b-64,0x492924,2)
   // Lashed charred beast effigy silhouette (arms bound to crossbar, slumped horned head, rib silhouette)
   face(.3,-.2);P(0x160f16,x-21,b-63,x-8,b-60,x-9,b-38,x-4,b-24,x+5,b-24,x+10,b-40,x+9,b-60,x+22,b-63,x+20,b-57,x+10,b-52,x-10,b-52,x-19,b-57)
   D(0x1e151d,x,b-69,6,7);L(x-3,b-74,x-9,b-85,0x3a3435,2);L(x+3,b-74,x+9,b-86,0x3a3435,2)
   for(let s of [-1,1]){L(x+s*18,b-66,x+s*18,b-57,brass,2);L(x+s*18,b-57,x+s*22,b-46,tin[2],1)}
   return
  }
  if(type==='cage'){
   chain(x,0,x,y-18)
   for(let i of [-1,1]){L(x,y-18,x+i*9,y-9,tin[2],2);L(x+i*9,y-9,x+i*7,y+7,tin[2],2);L(x+i*7,y+7,x,y+12,tin[2],2)}
   for(let i=-1;i<=1;i++)L(x+i*4,y-11,x+i*4,y+6,tin[3])
   B(x-10,y+6,21,2,brass);B(x-10,y-9,21,2,brass)
  }else{
   let shrine=type==='lantern'
   stone(x-2,y+8,5,b-y-8,4,'post',tin);stone(x-6,b-11,13,12,4,'post')
   // Ornate Blasphemous scrolled wrought-iron lamp brackets & filigree collar
   for(let i of [-1,1]){
    arc(x+i*6,y+15,5,iron,2);arc(x+i*5,y+28,4,tin[3],2)
    L(x,y+24,x+i*11,y+13,tin[4],2);if(shrine)arc(x,y,12,brass,2)
   }
   spike(x,y-17,9,3);P(tin[2],x,y-17,x-9,y-6,x+9,y-6);B(x-6,y-6,13,14,tin[1])
   face(.5,-.55);L(x-7,y-6,x,y-14,brass);L(x-7,y+7,x+7,y+7,brass)
   if(shrine){
    face(.4,-.56);D(x,y,15,tin[1]);arc(x,y,14,brass);arc(x,y,10,0xfbd282);cross(x,y-11,14,brass)
    for(let s of [-1,1]){L(x+s*12,y-8,x+s*17,y-18,brass);L(x+s*12,y-10,x+s*13,y-23,brass)}
   }
   face(0,0,114);B(x-4,y-5,9,11,0xffab43);B(x-2,y-4,5,9,0xffe3a5);face();L(x-3,y-6,x-3,y+6,brass);L(x+3,y-6,x+3,y+6,brass)
  }
 }
 function road(x,X,y){
  let w=X-x
  stone(x,y-8,w,32,3,'floor')
  for(let j=0;j<7;j++)for(let i=x;i<X;){
   let u=r.int(7,22),v=y-8+round(j*4.52),h=r.int(3,5)
   let c=r.int(3,6)
   face(.27,-.72);P(rock[c],i,v+1,i+3,v,i+u-2,v,i+u,v+1,i+u-1,v+h,i+1,v+h)
   face(-.55,-.18);B(i+u-1,v+1,1,Math.max(2,h-1),rock[c-2])
   face(.37,-.88);B(i+2,v,r.int(2,u-4),1,rock[c+1])
   if(r()>.46){face(-.08,-.56);B(i+1,v+2,r.int(2,u-2),1,tin[c-1])}
   i+=u
  }
  stone(x,y+24,w,7,5,'lip',rock,OCC_CAST)
  stone(x,y+31,w,66,3,'wall',rock,255)
  for(let j=x+3;j<X;j+=r.int(9,24)){
   face(.2,-.7);B(j,y+r.int(0,23),r.int(3,16),1,rock[r.int(5,8)])
   if(r()>.42){face(-.6,.42);L(j,y+25,j+3,y+29,tin[1]);L(j+3,y+29,j+1,y+32,tin[1])}
  }
 }
 if(title){
  fence(439,520,232,52)
  for(let x of [462,505]){pillar(x,232,48,10);spike(x,163,22,4)}
  face(.34,-.3);P(tin[1],260,288,363,228,512,224,512,300,260,300)
  for(let j=0;j<65;j++){
   let x=r.int(282,534),y=225+Math.max(0,353-x)*.54+r.int(-4,8),w=r.int(11,34)
   let sh=shapePoly([x-w,y+7,x-6,y-2,x+w,y,x+w+2,y+34,x-w,y+52])
   paintSurface(p,sh,formRelief({shape:sh,round:5,bumps:[[.11,2.1]],seed:j}),{ramp:tin,body:r.int(1,4),pattern:patternOf('cells',{cell:10,seed:j}),wear:.37,occ:OCC_CAST},{z:.46,ztest:false})
  }
  for(let i=0;i<40;i++){let x=r.int(291,530),y=227+Math.max(0,352-x)*.52;face(-.4,.3);L(x,y+3,x+r.int(-7,2),y-r.int(2,13),tin[1])}
 }else{
  for(let [a,b] of [[0,1100],[1818,3572]]){
   stone(a,212,b-a,15,4,'wall');stone(a,211,b-a,4,6,'lip')
   fence(a,b,213)
   for(let x=a+9;x<b;x+=r.int(69,121)){pillar(x,223,44,11);spike(x,166,14,3)}
  }
  // Red-Lantern Window townhouse facade (Central Alley NPC at x=278)
  {
   const wx=278
   stone(wx-24,118,48,106,3,'wall',tin)
   face(.4,-.4);P(tin[3],wx-28,118,wx,94,wx+28,118);L(wx-28,118,wx,94,rock[5],2);L(wx,94,wx+28,118,rock[4],2)
   lancet(wx,142,16,32,0xc62436,rock[6],74)
   face();B(wx-10,174,20,3,rock[5]);B(wx-11,148,3,26,tin[2]);B(wx+8,148,3,26,tin[2])
   // Hanging red incense lantern beside the sill
   L(wx+13,152,wx+13,166,iron,1);B(wx+11,166,5,7,tin[1])
   face(0,0,120);B(wx+12,167,3,5,0xff3a42);face()
  }
  for(let i=0;i<3;i++){let x=38+i*81;chain(x,73-i*11,x+81,62-i*11,23)}
  arch(210,224,65,114,false);arch(1880,224,65,114,false)
  carriage(467);statue(850,224,83)
  // The bridge's iron trusses sit high enough for the creature to charge under.
  for(let x of [2021,2627]){
   let side=x===2021?1:-1
   pillar(x,224,200,23);pillar(x-side*19,224,156,12)
   rose(x,86,12);spike(x,12,19,5)
   chain(x,61,x-side*67,-10,32,2)
   for(let j=0;j<6;j++){
    let u=x+side*(19+j*4),v=32+j*9
    face(.41,-.4);L(x,v,u,v+7,tin[3],3);L(u,v+7,x,v+32,tin[2],3)
   }
   for(let i=0;i<2;i++){
    let u=x+side*(22+23*i),y=78+13*i
    chain(u,-9,u,y,0)
    for(let a of [-1,1]){face(.18,-.27);L(u,y,u+a*6,y+13,brass);L(u+a*6,y+13,u,y+19,tin[4],2)}
    face(.22,-.27,105);B(u-3,y+10,7,5,0xffb452);face()
   }
  }
  // Rivets, ties and openwork take the place of the solid roadside parapet.
  for(let j=2052;j<2606;j+=42){
   face(.33,-.52);B(j,175,7,48,tin[3]);B(j-3,174,13,3,tin[5]);D(j+3,170,4,iron)
   if(j+42<2614){
    for(let s of [0,1]){L(j+4,181+29*s,j+45,210-29*s,tin[1],3);L(j+4,180+29*s,j+45,209-29*s,tin[4])}
    D(j+24,195,3,brass);D(j+24,195,2,tin[2])
   }
  }
  for(let x of [6,1038,2018,2611,2850,3340,3544])statue(x+10,224,r.int(72,93))
  for(let x of [355,757,994,1970,2726,3420]){
   chain(x,0,x,87,0,1.4);for(let i=-2;i<=2;i++){L(x,87,x+5*i,99,tin[2],2);L(x+5*i,99,x+4*i,130,tin[2],Math.abs(i)===2?2:1)}
   B(x-12,98,25,3,iron);B(x-9,128,19,4,iron);B(x-10,116,21,2,iron)
   D(x,106,4,rock[5]);B(x-3,110,7,13,tin[2]);for(let i=0;i<4;i++)L(x-3,111+i*3,x+3,112+i*3,rock[4])
  }
  for(let j=0;j<32;j++){
   let x=r.int(2790,3570),h=r.int(23,62),w=r.int(10,23)
   if(j%3===0){face(.56,-.22);L(x-r.int(-7,7),214-h,x,214,tin[3],5);L(x-12,224-h,x+11,226-h,tin[3],4)}
   else{stone(x-w/2,214-h,w,h,3,'post',tin);stone(x-w/2-1,214-h,w+2,3,4,'lip',tin);cross(x,214-h,13,tin[2])}
  }
  for(let x of [2840,3000,3174,3305,3504]){
   function branch(x,y,a,h,w){
    let X=x+cos(a)*h,Y=y+sin(a)*h
    face(.51,-.3);L(x,y,X,Y,tin[2],w);L(x-1,y,X-1,Y,tin[4])
    if(h>8){branch(X,Y,a+r.range(-.56,.61),h*.71,Math.max(w*.72,1));branch(X,Y,a+r.pick([1,-1])*r.range(.39,1.2),h*.62,Math.max(1,w*.45))}
   }
   branch(x,219,-1.72,r.int(42,59),10)
  }
  // Haunted Victorian Stone Mausoleum Chapel facades framing Oedon's Tombyard
  for(let mx of [2920,3380]){
   stone(mx-34,132,68,88,3,'wall',tin)
   face(.42,-.45);P(tin[3],mx-39,132,mx,98,mx+39,132);L(mx-39,132,mx,98,rock[5],2);L(mx,98,mx+39,132,rock[4],2)
   cross(mx,101,18,iron);rose(mx,126,8)
   lancet(mx,150,24,62,0x100d16,rock[5],0);B(mx-1,164,2,48,tin[4])
   for(let s of [-1,1])lancet(mx+s*22,158,7,32,0x8c452b,rock[5],32)
  }
  // ZONE 5 — THE SANGUINE NAVE: Towering Blasphemous-Baroque Cathedral Interior (x=3580..4480)
  stone(3580,0,900,224,2,'wall',tin)
  // Grand Cathedral Portal Arch marking entry from Oedon's Tombyard
  arch(3596,224,78,162,true)
  for(let bx=3650;bx<4470;bx+=146){
   pillar(bx,224,224,18)
   // Soaring ribbed vault arches overhead
   for(let s of [-1,1]){
    face(.32,-.44);L(bx,12,bx+s*73,0,rock[5],3);L(bx,38,bx+s*73,12,tin[4],2)
   }
  }
  // 3 Colossal Crimson-Gold Stained Glass Rose Windows & Tall Choir Lancets
  for(const rx of [3760,4052,4344]){
   rose(rx,68,26)
   face(0,0,48);D(rx,68,18,0xaa1e34);D(rx,68,9,0xef7445);face()
   for(let k=0;k<8;k++){let a=k*Math.PI/4;L(rx,68,rx+cos(a)*25,68+sin(a)*25,lead,2)}
   arc(rx,68,26,brass,2);arc(rx,68,14,lead,1)
   for(let i=-2;i<=2;i++){
    const lx=rx+i*22
    lancet(lx,108,12,96,i%2===0?0xa82135:0xd66b3a,rock[5],i%2===0?42:34)
   }
   // Ornate choir wainscoting & golden candle sconces along the nave wall
   stone(rx-62,202,124,22,4,'wall',rock)
   stone(rx-64,199,128,4,6,'lip',rock)
  }
  // High Sanguine Altar & Golden Triptych at the eastern apse (x=4425)
  stone(4386,184,78,40,4,'wall',rock);stone(4382,180,86,5,6,'lip',rock)
  face(.3,-.4);P(brass,4405,180,4425,112,4445,180);cross(4425,108,34,gilt)
  for(let s of [-1,1])statue(4376+s*58,224,88)
  // Crimson velvet altar runner along the nave flagstones
  face(.1,-.6);B(3630,224,820,6,0x661325);B(3630,224,820,1,brass);B(3630,229,820,1,brass);face()
  stone(1104,0,713,421,2,'wall',tin)
  for(let x=1152;x<1830;x+=112){
   let cryptH=r.int(160,186)
   arch(x,378,86,cryptH,false)
   if((x-1152)%224===0){
    // Ossuary niches. Dressed voussoirs frame a stack of tiny bone masks.
    const top=378-cryptH
    for(let s of [-1,1])for(let j=0;j<5;j++){
     let a=x+s*29,b=top+67+j*15
     if(b>363)continue
     face(-s*.43,-.45);D(a,b,5,rock[4]);B(a-3,b,7,6,rock[4])
     face(.47,-.38);D(a-1,b-1,4,rock[5]);D(a-2,b,1,tin[1]);D(a+2,b,1,tin[1]);B(a,b+2,1,2,tin[1])
     face(.24,-.5);B(a-7,b+6,15,3,tin[4])
    }
   }
   // Limestone efflorescence, votives and broken drain covers under the vaulted cells.
   for(let j=0;j<9;j++){
    let u=x+r.int(-50,50)
    face(.32,-.24);P(tin[3],u-3,171,u+3,171,u+1,171+r.int(4,29))
    if(j%3===0){
     let k=r.int(4,12);B(u,376-k,3,k,0x927667);face(0,0,99);B(u+1,373-k,1,3,0xffbc61)
    }
   }
   for(let i=0;i<3;i++){let u=x+31*i-37;chain(u,169,u,190+r.int(0,86))}
   for(let i=0;i<10;i++)lancet(x-45+i*10,126,5,29,tin[1],tin[3])
   stone(x-56,159,112,13,4,'lip')
  }
  // Stepped cornices on the abutments make the entrances to the undercroft distinct.
  for(let [x,d] of [[1104,1],[1817,-1]]){
   pillar(x+d*10,378,363,18)
   for(let j=0;j<6;j++){
    let w=16+j*4; stone(x+d*10-w*.5,j*11+26,w,6,j%2?3:4,'lip')
   }
   rose(x+d*10,111,9)
   chain(x,119,x-d*56,-10,24,1.3)
   for(let j=0;j<18;j++)lancet(x+d*(35+j*16),34,8,37,j%4?tin[1]:0xa66042,tin[4],j%4?0:32)
  }
  for(let x of [1207,1550,1712])statue(x,376,93)
  for(let [a,b,y] of [[0,1104,ground],[1817,END,ground],[860,2070,crypt]])road(a,b,y)
  for(let x of [1082,1836]){
   for(let s of [-1,1]){stone(x+s*10-2,212,4,172,5,'post',tin);B(x+s*10-3,212,6,7,brass)}
   for(let i=223;i<384;i+=9){face(.4,-.45);B(x-10,i,21,3,brass);face(.1,.8);B(x-10,i+2,21,1,tin[2])}
  }
  for(let args of lamps)lamp(...args)
  for(const [x,w,y] of [[0,1104,ground],[1817,END-1817,ground],[860,1210,crypt]])
   bakeReflection(p,p,{line:y,x,y,w,h:23,stretch:3,row:2,jitter:3,fade:.76,strength:.26,gap:.38,seed:191})
 }
 settlePlane(p,30)
 bakeOcclusion(p,{reach:4})
 const near=pen(l.fore,.2,r)
 if(!title){
  // A low vault in front of the opening alley. Keep clear sight of the actors below the springline.
  for(let x=0;x<186;x++){
   let h=round(89*(1-Math.sqrt(x/186))**2+7+2*cos(x*.14))
   near.face(.16,-.36);near.B(x,0,1,h,tin[1])
   near.face(.44,-.63);near.B(x,h-1,1,3,tin[3])
   near.face(.33,.16);near.B(x,h-5,1,3,tin[x%14>11?1:2])
  }
  near.stone(0,-12,22,179,2,'post',tin)
  near.stone(-2,158,27,8,2,'lip',tin)
  for(let i=0;i<9;i++){let u=32+i*7;near.P(tin[1],u,12,u+7,10,u+3,round(35+12*cos(i*.88)))}
  for(let x of [0,610,1080,1450,1930,2270,2944,3470,3924,4380,4760]){
   let h=r.int(28,54)
   near.stone(x-9,-14,18,h,2,'post',tin);near.stone(x-13,h-16,26,5,3,'lip',tin)
   near.P(tin[1],x-10,h-11,x+10,h-11,x,h+14)
   for(let s of [-1,1])near.P(tin[1],x+s*11,h-11,x+s*5,h-11,x+s*8,h+6)
   for(let j=0;j<39;j++){
    let u=x+8+j*3,v=h-28-j*1.6+sin(j*.081)*22
    if(v>-6)near.arc(u,v,2.4,tin[1],j%2?2:1)
   }
  }
  for(let j=0;j<680;j++){
   let x=r.int(0,l.fore.w),lower=x>1101&&x<2105,y=lower?434:288
   let h=lower?r.int(5,15):r.int(8,25),s=lower?r.int(5,16):r.int(8,28)
   near.face(.42,-.14);near.P(tin[r.int(1,3)],x-25,y+8,x-8,y-h,x+13,y-3,x+25,y+9)
   near.L(x,y,x-r.int(-6,6),y-s,tin[1],2)
  }
 }
}
export function bake(title,dawn=false){
 return bakeScene({seed:plan.seed,view:[W,H],size:title?[W,H]:plan.scene,layers:stack.layers.map(l=>({...l,finish:false})),
  stages:[{name:'eclipse',paint:c=>skyline(c,title,dawn)},{name:'ironwork',paint:c=>stoneworks(c,title)}]})
}

// The undercity is a second stack, uploaded only on crossing a threshold.
export function bakeInterior(id){
 return bakeScene({seed:plan.seed+id+1,view:[W,H],size:[1024,H],layers:stack.layers.map(l=>({...l,finish:false})),
  stages:[{name:'ambulatory',paint:ctx=>interior(ctx,id)}]})
}
function interior({layers:l,rng},id){
 const lake=id===0,crypt=id===1,clock=id===2,garden=id===3,stars=id===4
 const tint=[0x75cada,0xf6be77,0xf99249,0xf0bdaf,0xa5a9ff][id]
 const tones=ramp([0x080815,[0x1b4255,0x382327,0x4d2822,0x634052,0x202148][id],tint],27)
 const skyPen=pen(l.sky,1,rng)
 for(let y=0;y<H;y++)for(let x=0;x<l.sky.w;x++){
  const u=N(x/45,y/16,15)+N(x/19,y/6,62)*.35
  l.sky.put(x,y,at(tones,1+y*.044+u*7))
 }
 if(stars||garden){
  for(let n=0;n<430;n++){
   skyPen.face(0,0,rng.int(18,140));skyPen.D(rng.int(0,512),rng.int(0,184),n%23?.58:1.3,tint)
  }
  skyPen.face(0,0,58);skyPen.D(269,81,48,tint)
  skyPen.face();skyPen.D(257,73,44,tones[6])
 }
 const far=pen(l.bg3,.93,rng),mid=pen(l.bg2,.81,rng),back=pen(l.bg1,.67,rng)
 for(let x=0;x<l.bg3.w;x+=26)far.needle(x,rng.int(72,165),259,rng.int(13,27),2)
 function vault(p,x,y,w,bottom){
  for(const d of [-1,1]){
   for(let j=0;j<5;j++){
    const r=w-j*3
    let u=x,v=y+j*4
    for(let k=1;k<=32;k++){
     const a=k/32,h=x+d*r*(1-(1-a)**2),b=y+j*4+a*w*1.4
     p.face(.49*d,-.4)
     p.L(u,v,h,b,[rock[5],tin[2],rock[4],tin[1],brass][j],j===4?1:4)
     if(j===1&&k%3===0)p.L(h,b,h-4*d,b+6,tin[1],2)
     u=h;v=b
    }
    p.L(u,v,u,bottom,tin[j%2?2:4],3)
   }
   p.stone(x+d*w-6,y+w*1.34,13,bottom-y-w*1.34,4,'post',rock)
   for(const off of [0,5,12])p.stone(x+d*w-9,y+w*1.34+off,19,4,5,'lip')
  }
 }
 for(let x=70;x<l.bg2.w+100;x+=140){
  if(!garden&&!stars){
   mid.stone(x-70,0,140,246,2)
   for(let j=-2;j<=2;j++){
    const u=x+j*16,v=40+Math.abs(j)*15
    mid.lancet(u,v,13,130,tones[lake?13:7],rock[4],lake?23:6)
    for(let h=0;h<10;h++){
     const k=v+14+h*11
     mid.face(.1,-.2,lake?30:12)
     for(let d of [-1,1]){
      mid.P(tones[rng.int(6,lake?18:12)],u,k,u+d*5,k+5,u,k+10)
      mid.L(u,k,u+d*5,k+5,lead);mid.L(u+d*5,k+5,u,k+10,lead)
     }
    }
    mid.face()
   }
   mid.rose(x,34,18)
  }
  vault(mid,x,-7,70,235)
 }
 for(let x=110;x<l.bg1.w+120;x+=220){
  if(crypt){
   back.stone(x-110,0,220,245,2,'wall',tin)
   for(let j=0;j<4;j++){
    const v=26+j*48
    back.stone(x-100,v+37,200,8,5,'lip')
    for(let k=-5;k<=5;k++){
     const u=x+k*17
     back.lancet(u,v,15,36,tin[0],rock[4])
     const pile=rng.int(0,5)
     for(let q=0;q<pile;q++){
      const a=u+rng.int(-4,4),b=v+33-q*6+rng.int(-1,1)
      back.face(.35,-.52);back.D(a,b,4,R_BONE[rng.int(1,4)]);back.B(a-2,b+1,5,4,R_BONE[3])
      for(const d of [-1,1])back.D(a+d*2,b,1.3,lead)
      back.L(a,b+1,a,b+3,tin[1])
     }
    }
   }
  }else if(garden){
   for(let j=0;j<6;j++){
    const u=x-90+j*32,v=rng.int(124,199)
    back.stone(u,v,16,247-v,3,'post')
    back.cross(u+8,v,24,rock[5]);back.arc(u+8,v-15,8,brass)
   }
  }else if(lake){
   for(let d of [-1,1]){
    const u=x+d*75
    back.stone(u-10,0,20,216,3,'post',tin)
    for(let j=0;j<8;j++)back.L(u-6+j*2,48,u-6+j*2,183+rng.int(0,21),tones[6+j%3],2)
    back.cross(u,121,56,brass);back.arc(u,82,13,gilt)
   }
  }else if(clock){
   for(let i=-3;i<=3;i++){
    let u=x+i*21
    back.stone(u-8,0,16,148-5*i*i,4,'post',R_BRASS)
    for(let v of [28,87])back.stone(u-9,v,18,6,3,'lip',tin)
   }
  }else {
   for(let k=0;k<6;k++)back.arc(x,86,35+k*7,k%2?tin[4]:brass)
   for(let j=0;j<60;j++){
    const a=j*Math.PI/30
    back.L(x+59*cos(a),86+59*sin(a),x+69*cos(a),86+69*sin(a),j%5?tin[4]:gilt)
   }
  }
  if(!garden&&!stars)vault(back,x,-44,110,244)
  if(garden){
   for(const d of [-1,1]){
    let u=x+d*95,v=240
    for(let i=0;i<36;i++){
     const a=u+sin(i*.48)*3-d*1.8,h=v-7
     back.L(u,v,a,h,0x21121e,Math.max(1,14-i*.36))
     back.L(u+d*3,v,a+d*3,h,0x47313a,2)
     if(i%3===1){
      const m=i%2?1:-1
      back.L(u,v,u+m*20,v-21,0x21121e,3)
      back.L(u+m*20,v-21,u+m*35,v-24,0x261820,2)
      back.L(u+m*16,v-18,u+m*17,v-37,0x20121b)
      for(let a=0;a<8;a++)back.D(u+m*rng.int(18,38),v-rng.int(21,32),rng.int(1,3),tones[rng.int(4,11)])
     }
     u=a;v=h
    }
   }
  }
 }
 const p=pen(l.surface,.51,rng)
 for(let x=0;x<=1024;x+=128){
  p.stone(x-5,229,132,7,5,'lip',rock,OCC_CAST)
  p.stone(x,236,128,18,5,'floor',rock)
  p.stone(x,254,128,42,2,'wall',tin)
  if(!garden)for(let i=0;i<9;i++){
   const u=x+i*14
   p.L(u,230,u,212,tin[3],2);p.P(tin[4],u-2,213,u,206,u+2,213)
   p.L(u,216,u+14,216,rock[3])
  }
 }
 for(let x=0;x<1024;x+=256){
  p.stone(x-13,0,26,232,2,'post',tin)
  for(let i=0;i<5;i++)p.stone(x-17,203+i*5,34,4,3,'lip',rock)
  p.arc(x,118,12,brass);p.cross(x,148,58,rock[6])
  if(!garden&&!stars)for(let j=0;j<72;j++){
   const u=x+j*3,v=35+44*sin(Math.PI*j/85)
   p.arc(u,v,2.4,tin[3],2)
  }
 }
 if(garden){
  for(let i=0;i<620;i++){
   const x=rng.int(0,1024),y=rng.int(194,230)
   p.face(-.3,-.25);p.L(x,y,x+4,231,0x354038)
   p.P(0x596449,x+2,y+12,x-6,y+4,x-2,y+12)
   if(i%3)continue
   p.face(.38,-.43,24);for(const d of [-1,1])p.D(x+d*2,y,2,R_BONE[5])
   p.D(x,y-2,2,0xffdacb);p.D(x,y,1,brass)
  }
 }
 p.face();bakeReflection(l.surface,l.surface,{line:232,x:0,y:232,w:1024,h:21,stretch:3,row:2,jitter:3,fade:.73,strength:.32,gap:.35,seed:67})
 for(const layer of [l.bg1,l.surface])bakeOcclusion(layer,{reach:4})
 const front=pen(l.fore,.21,rng)
 for(let i=0;i<60;i++){
  const x=rng.int(0,l.fore.w),h=rng.int(10,46)
  front.L(x,0,x,h,lead,2);front.arc(x,h+3,3,rock[3])
  front.P(tin[1],x-13,288,x,277-rng.int(0,12),x+8,288)
 }
}
