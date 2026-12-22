// A passing loop joins one straight with two mirrored S-curves. Distances
// are measured on the rails, including the extra length of the curved path.
const R=6, width=3, angle=Math.acos(1-width/(2*R))
const run=2*R*Math.sin(angle),bend=2*R*angle
export const carGap=5.63
const wrap=(d,length)=>(d%length+length)%length

function transition(s){
  if(s>R*angle){
    const t=(bend-s)/R
    return [run-R*Math.sin(t),width-R*(1-Math.cos(t)),t]
  }
  return [R*Math.sin(s/R),R*(1-Math.cos(s/R)),s/R]
}
// Quarter-unit ticks from the tangent point. Both ends are stored verbatim
// so sliding never changes the length and a resize keeps its other end fixed.
export const ticks=4,minSpan=18*ticks
export function boundsFor(base,line){
  if(!line)return null
  const lo=2,hi=Math.floor((line.length-.5)*ticks+1e-6)
  const maxSpan=Math.min(hi-lo,Math.floor((base.length-36)*ticks))
  return maxSpan>=minSpan?{lo,hi,maxSpan}:null
}
export function addSiding(track,index,side,range=null){
  const base=track.base||track
  const line=base.straights.find(l=>l.index===index)
  if(!line||![1,-1].includes(side))return null
  let start,span
  if(range!==null){
    const limits=boundsFor(base,line)
    if(!limits||!Array.isArray(range)||range.length!==2||!range.every(Number.isInteger))return null
    const [from,to]=range
    if(from<limits.lo||to>limits.hi||to-from<minSpan||to-from>limits.maxSpan)return null
    start=line.start+from/ticks;span=(to-from)/ticks
  }else{
    // Format 5 used the longest centred section. Retain its exact endpoints.
    if(line.length<20-1e-7)return null
    span=Math.min(48,line.length-1)
    if(base.length-span<36)return null
    start=line.start+(line.length-span)/2
  }
  const end=start+span
  const extra=2*(bend-run),length=span+extra
  const [X,Z,a]=base.route(start),cos=Math.cos(a),sin=Math.sin(a)
  function at(s){
    let x,y,t
    if(s<bend)[x,y,t]=transition(s)
    else if(s>length-bend){
      [x,y,t]=transition(length-s)
      x=span-x;t=-t
    }else{x=run+s-bend;y=width;t=0}
    return [X-x*cos+side*y*sin,Z+x*sin+side*y*cos,a+side*t]
  }
  const count=Math.ceil(length/.16)
  const path=Array.from({length:count+1},(_,i)=>at(i*length/count))
  const {board}=base
  for(const [x,z] of path){
    if(Math.abs(x)>board.x-1+1e-7||Math.abs(z)>board.z-1+1e-7)return null
  }
  if(base.tunnel&&path.some(([x,z])=>base.tunnel.overlaps(x,z,0,0,1.25)))return null
  for(const [x,z] of path)if(base.otherRailNear(x,z,start,span))return null
  function route(d){
    const s=wrap(d,base.length+extra)
    return s<start?base.route(s):s>end+extra?base.route(s-extra):at(s-start)
  }
  function touches(x,z,w,h,margin=.93){
    return base.touches(x,z,w,h,margin)||path.some(([u,v])=>
      Math.max(0,Math.abs(x-u)-w)**2+Math.max(0,Math.abs(z-v)-h)**2<margin**2)
  }
  const pointCount=base.points.length
  const segment=[base.points[index],base.points[(index+1)%pointCount]]
  const siding={index,side,segment,pointCount,range:range?.slice()||null,start,end,extra,length,at,path,route,lap:base.length+extra}
  return {...base,base,siding,touches}
}
export function options(track){
  const choices=[]
  for(const {index} of track.straights){
    for(const side of [1,-1]){
      const choice=addSiding(track,index,side)
      if(choice)choices.push(choice)
    }
  }
  return choices
}
export function segmentIndex(base,siding){
  // Adding a point before a turnout renumbers all the following straights.
  // If its own straight was split, let the planner ask before removing it.
  let index=siding.index
  if(siding.segment){
    const pts=base.points
    const same=pts.findIndex((_,i)=>siding.segment.every(([x,z],j)=>{
      const p=pts[(i+j)%pts.length]
      return p[0]===x&&p[1]===z
    }))
    if(same!==-1)index=same
    else if(pts.length!==siding.pointCount)return -1
  }
  return index
}
export function refit(base,siding){
  if(!siding)return base
  return addSiding(base,segmentIndex(base,siding),siding.side,siding.range)
}
export function startPosition(track,divert,cars,dir){
  const s=track.siding
  if(!s)return 12.7
  const lap=divert?s.lap:track.length
  const gap=Math.min(6,(track.length-(s.end-s.start)-cars*carGap)/2)
  return wrap(dir<0?s.end+(divert?s.extra:0)+cars*carGap+gap:s.start-gap,lap)
}
// A change requested under a vehicle waits until the whole consist clears.
// Remap the chainage after the exit to keep every wheel in the same place.
export function changeLine(track,d,cars,active,desired){
  const s=track.siding
  if(!s||active===desired)return {d,active:!!s&&active}
  const lap=active?s.lap:track.length
  const occupied=wrap(d-s.start+2.9,lap)<=s.end-s.start+(active?s.extra:0)+cars*carGap+5.8
  if(occupied)return {d,active}
  return {d:d<s.start?d:d+(desired?s.extra:-s.extra),active:desired}
}
export function sidingSVG(track){
  if(!track.siding)return ''
  const points=track.siding.path.map(([x,z])=>x.toFixed(2)+','+z.toFixed(2)).join(' ')
  return '<g fill="none" stroke-linecap="round"><polyline points="'+points+'" stroke="#222a2c" stroke-width="2.1"/><polyline points="'+points+'" stroke="#ffcf31" stroke-width="1.05"/></g>'
}
