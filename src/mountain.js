import {refit,segmentIndex} from './siding.js'

// Keep the mountain on the main line, below the optional siding layer.
// Coordinates use the same quarter-unit increments as movable turnouts.
export function fitsMountain(t,board){
  return Math.abs(t.x)+t.w<=board.x+1e-6&&Math.abs(t.z)+t.h<=board.z+1e-6
}
export function mountainAt(track,index,tick){
  const plain=track.plain||track.base||track
  const line=plain.straights.find(l=>l.index===index)
  if(!line||!Number.isInteger(tick)||tick<28||tick/4>line.length-7+1e-7)return null
  const middle=line.start+tick/4
  const [x,z,yaw]=plain.route(middle),c=Math.cos(yaw),s=Math.sin(yaw)
  const w=Math.abs(c)*6+Math.abs(s)*4,h=Math.abs(s)*6+Math.abs(c)*4
  // Separating axes of the rotated mountain and an axis-aligned scenery item.
  function overlaps(u,v,a=0,b=0,pad=.15){
    const dx=u-x,dz=v-z
    return Math.abs(dx)<w+a+pad&&Math.abs(dz)<h+b+pad&&
      Math.abs(dx*c-dz*s)<6+Math.abs(a*c)+Math.abs(b*s)+pad&&
      Math.abs(dx*s+dz*c)<4+Math.abs(a*s)+Math.abs(b*c)+pad
  }
  const {points}=plain,pointCount=points.length
  const segment=[points[index],points[(index+1)%pointCount]]
  const t={index,tick,x,z,yaw,w,h,overlaps,pointCount,segment}
  if(!fitsMountain(t,plain.board))return null
  const {path,length}=plain
  for(let i=0;i<path.length;i++){
    const d=Math.abs(i*length/path.length-middle)
    if(Math.min(d,length-d)<8)continue
    if(overlaps(path[i][0],path[i][1],0,0,1.15))return null
  }
  if(track.siding?.path.some(([u,v])=>overlaps(u,v,0,0,1.25)))return null
  return t
}
export function setMountain(track,t){
  const plain=track.plain||track.base||track
  if(!t)return refit(plain,track.siding)
  const tunnel=mountainAt(track,segmentIndex(plain,t),t.tick)
  if(!tunnel)return null
  const touches=(x,z,w,h,margin)=>tunnel.overlaps(x,z,w,h)||plain.touches(x,z,w,h,margin)
  return refit({...plain,plain,tunnel,touches},track.siding)
}
export function tunnelSVG(track){
  const t=track.tunnel
  if(!t)return ''
  return `<g transform="translate(${t.x} ${t.z}) rotate(${-t.yaw*180/Math.PI})">
    <rect x="-6" y="-4" width="12" height="8" rx="2" fill="#79965a" stroke="#ffd244" stroke-width=".32"/>
    <path d="M-5.7 0H5.7" stroke="#29312a" stroke-width="2.6"/>
    <path d="M-5.7 0H5.7" stroke="#e5ecd7" stroke-width=".37" stroke-dasharray=".7 .55"/>
    <path d="M-5.6 -2V2M5.6 -2V2" stroke="#dac799" stroke-width=".7"/>
    <path d="M-3.5 -.6 -1 -3.4 .6 -1.8 1.7 -2.9 3.6 -.6" fill="#bacd99"/>
  </g>`
}
