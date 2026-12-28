// Overscan by less than a single scale step. The camera accounts for the clipped
// edges so a resize never teleports the hunter or puts a lantern out of reach.
export const view={cut:0,top:0,w:512,h:288}
export function fit(){
 const stage=document.getElementById('stage'),d=window.devicePixelRatio||1
 stage.style.width='';stage.style.height=''
 let frame=stage.getBoundingClientRect()
 let k=Math.max(1,Math.ceil((frame.width*d-.3)/512))
 if(k>1&&frame.width*d/k<370){
  k--
  stage.style.width=(512*k/d)+'px';stage.style.height=(288*k/d)+'px'
  frame=stage.getBoundingClientRect()
 }
 const w=512*k,h=288*k,dx=w-frame.width*d,dy=h-frame.height*d,px=v=>Math.round(v)/d+'px'
 view.cut=Math.max(0,Math.round(dx*.5/k));view.w=512-dx/k;view.h=288-dy/k
 view.top=Math.round(dy*.8/k)
 const sizing={cw:w,ch:h,cx:-view.cut*k,cy:-view.top*k,tx:-dx*.71,ty:-dy*.35}
 if(frame.width*d<512){
  // On sub-native viewports let the browser fit the full camera.
  for(const name in sizing)stage.style.setProperty('--'+name,name[1]==='w'||name[1]==='h'?'100%':'0px')
  view.cut=0;view.w=512;view.h=288;view.top=0
 }else for(const name in sizing)stage.style.setProperty('--'+name,px(sizing[name]))
}
