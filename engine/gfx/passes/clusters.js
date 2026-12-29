// Finish small marks after palette snapping. Pick an existing colour from a connected
// cluster on the very same scroll plane. Never interpolate, and leave hard glints alone.
import {createProgram,createTarget,drawFullscreen,FULLSCREEN_VS} from '../gl.js'

const FRAGMENT=`#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D painting,depthMap;
out vec4 pixel;
const ivec2 axis[4]=ivec2[4](ivec2(-1,0),ivec2(1,0),ivec2(0,-1),ivec2(0,1));
vec4 readAt(ivec2 p){return texelFetch(painting,p,0);}
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy);
 vec4 origin=readAt(p);
 pixel=origin;
 float z=texelFetch(depthMap,p,0).r;

 if(any(lessThan(p,ivec2(2)))||any(greaterThanEqual(p,textureSize(painting,0)-2)))return;
 vec4 nb[4];
 float nz[4];
 for(int i=0;i<4;i++){
   nb[i]=readAt(p+axis[i]);
   nz[i]=texelFetch(depthMap,p+axis[i],0).r;
   if(z>.58&&nz[i]<z-.045)return;
   if(nb[i]==origin)return;
 }
 float best=z>.96?.24:z>.58?.16:z<.4?.046:.34;
 for(int i=0;i<4;i++){
   if(nb[i].a!=origin.a)continue;
   if(z>.58&&abs(nz[i]-z)>.045)continue;
   vec3 gap=origin.rgb-nb[i].rgb;
   float cost=dot(gap,gap);
   if(cost>=best)continue;
   ivec2 q=p+axis[i];
   ivec2 n=axis[i].yx;
   bool ok=false;
   ivec2 checks[3]=ivec2[3](q+axis[i],q+n,q-n);
   for(int k=0;k<3;k++){
     if(readAt(checks[k])==nb[i]&&(z<=.58||abs(texelFetch(depthMap,checks[k],0).r-z)<=.045)){ok=true;break;}
   }
   if(ok){pixel=nb[i];best=cost;}
 }
}`
export function clusterGrade(gl,size,grade){
 const prog=createProgram(gl,FULLSCREEN_VS,FRAGMENT,'vesper-clusters')
 const {width:w,height:h}=size
 const temp=createTarget(gl,{width:w,height:h,attachments:[{filter:gl.NEAREST}]})
 gl.useProgram(prog.program)
 gl.uniform1i(prog.loc.painting,0)
 gl.uniform1i(prog.loc.depthMap,1)
 const render=grade.render.bind(grade),dispose=grade.dispose.bind(grade)
 grade.render=(hdr,bloom,gAux,E,cls,snap,out=grade.target,gAlbedo=null)=>{
  render(hdr,bloom,gAux,E,cls,snap,temp,gAlbedo)
  const dst=out||grade.target
  dst.bind()
  gl.disable(gl.BLEND)
  gl.useProgram(prog.program)
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,temp.tex[0])
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,gAux)
  drawFullscreen(gl)
  gl.activeTexture(gl.TEXTURE0)
  return dst.tex[0]
 }
 grade.dispose=()=>{dispose();temp.dispose();gl.deleteProgram(prog.program)}
 return grade
}
