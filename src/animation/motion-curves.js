const {min,max}=Math
export const unit = n => min(1,max(0,n))
export const mix = (a,b,u) => a+(b-a)*u
export function ease(t) { const u=unit(t); return u*u*(3-2*u) }
export const range = (x,a,b) => ease((x-a)/(b-a))

// Shape-preserving cubic interpolation keeps the planted parts stationary
// between identical keys, without pausing at each passing pose.
export function sample(keys,t) {
  let i=0
  while(i<keys.length-2 && keys[i+1][0]<t)i++
  const a=keys[i], b=keys[i+1], prev=keys[i-1], next=keys[i+2]
  const dt=b[0]-a[0], u=unit((t-a[0])/dt)
  const v=[]
  for(let j=1;j<a.length;j++){
    const d=(b[j]-a[j])/dt
    const l=prev ? (a[j]-prev[j])/(a[0]-prev[0]) : 0
    const r=next ? (next[j]-b[j])/(next[0]-b[0]) : 0
    const m=l*d>0 ? 2*l*d/(l+d) : 0
    const n=r*d>0 ? 2*r*d/(r+d) : 0
    v.push(mix(a[j],b[j],ease(u))+dt*u*(1-u)*((1-u)*m-u*n))
  }
  return v
}

