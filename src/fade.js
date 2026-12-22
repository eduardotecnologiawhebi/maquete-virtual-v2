// Objects between the camera and the locomotive turn translucent instead of
// vanishing. Everything here is continuous, so a passing train never makes an
// object pop or flicker.
export const MIN_OPACITY=.3
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}

// cam and focus are [x,y,z]. The object is a vertical cylinder standing at
// (x,z) with radius r and height h. reach is the half-size of what must stay
// visible (the locomotive), soft is the width of the transition band and lead
// is how far in front of the train, along the line of sight, an object must be
// before it starts to fade (it is fully faded `lead` metres further). Anything
// beside the train, behind it or behind the camera stays opaque.
export function opacityFor(cam,focus,x,z,r,h,reach=2,soft=1.2,lead=3,from=1){
  const dx=focus[0]-cam[0],dy=focus[1]-cam[1],dz=focus[2]-cam[2],span=dx*dx+dy*dy+dz*dz
  if(span<1e-6)return 1
  const length=Math.sqrt(span)
  let strength=0
  for(const level of [.2,.5,.8]){
    const px=x-cam[0],py=h*level-cam[1],pz=z-cam[2]
    const t=(px*dx+py*dy+pz*dz)/span
    if(t<=0||t>=1)continue
    const ex=px-t*dx,ey=py-t*dy,ez=pz-t*dz
    // The train's silhouette, seen from the camera, shrinks toward the camera.
    const gap=Math.sqrt(ex*ex+ey*ey+ez*ez)-r
    const covers=1-smooth(reach*t,reach*t+soft,gap)
    strength=Math.max(strength,covers*smooth(from,lead,(1-t)*length))
  }
  return 1-strength*(1-MIN_OPACITY)
}
