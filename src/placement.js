import {addSiding,boundsFor,minSpan,ticks} from './siding.js'

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const straight=(base,s)=>base.straights.find(l=>l.index===s.index)
export const sameSiding=(a,b)=>a===b||!!(a&&b&&a.index===b.index&&a.side===b.side&&
  Math.abs(a.start-b.start)<1e-7&&Math.abs(a.end-b.end)<1e-7)

function centered({lo,hi,maxSpan},span,mid=(lo+hi)/2){
  span=clamp(span,minSpan,maxSpan)
  const a=clamp(Math.round(mid-span/2),lo,hi-span)
  return [a,a+span]
}
export function placement(track){
  const {siding:s}=track,line=straight(track,s),limits=boundsFor(track,line)
  const range=s.range||centered(limits,Math.round((s.end-s.start)*ticks))
  const [x,z,yaw]=track.route(line.start)
  const dx=-Math.cos(yaw),dz=Math.sin(yaw)
  return {line,limits,range,dx,dz,x,z}
}

// Old layouts may cover the entire straight. Their exact geometry stays
// intact until the user changes an endpoint or explicitly shortens it.
export function shift(track,part,steps){
  const s=track.siding
  const {limits:{lo,hi,maxSpan},range:[a,b]}=placement(track)
  const n=Math.round(steps)
  let next
  if(part==='a')next=[clamp(a+n,Math.max(lo,b-maxSpan),b-minSpan),b]
  else if(part==='b')next=[a,clamp(b+n,a+minSpan,Math.min(hi,a+maxSpan))]
  else{
    const change=clamp(n,lo-a,hi-b)
    next=[a+change,b+change]
  }
  if(next[0]===a&&next[1]===b)return track
  return addSiding(track,s.index,s.side,next)
}
export function resizeSpan(track,span){
  const {limits,range:[a,b]}=placement(track)
  const s=track.siding
  const next=centered(limits,Math.round(span),(a+b)/2)
  if(next[0]===a&&next[1]===b)return track
  return addSiding(track,s.index,s.side,next)
}

// Select a usable initial section on each side, leaving room to slide it.
// On irregular layouts the middle may be blocked, so try shorter sections too.
export function placements(track){
  const base=track.base||track
  const result=track.siding?[track]:[]
  for(const line of base.straights){
    const limits=boundsFor(base,line)
    if(!limits)continue
    const {lo,hi,maxSpan}=limits
    for(const side of [1,-1]){
      if(track.siding?.index===line.index&&track.siding.side===side)continue
      const span=Math.min(48*ticks,Math.round(.72*maxSpan))
      let next=addSiding(base,line.index,side,centered(limits,span))
      if(!next){
        const count=Math.ceil((hi-lo-minSpan)/ticks)
        for(let i=0;i<=count&&!next;i++){
          const a=Math.min(lo+i*ticks,hi-minSpan)
          next=addSiding(base,line.index,side,[a,a+minSpan])
        }
      }
      if(next)result.push(next)
    }
  }
  return result
}

export function handleAt(track,point,radius){
  const s=track.siding
  const a=dist(point,s.path[0]),b=dist(point,s.path.at(-1))
  if(Math.min(a,b)<radius)return a<b?'a':'b'
  if(s.path.some(p=>dist(point,p)<radius))return 'move'
  return null
}
function project({x,z,dx,dz},[u,v]){
  return {along:(u-x)*dx+(v-z)*dz,across:(u-x)*dz-(v-z)*dx}
}
// The pointer can cross to the opposite side or another straight. Retain the
// grab offset when sliding on the same straight, including on diagonal lines.
export function dragTo(track,part,from,to,choices,allowTransfer=true){
  const loc=placement(track),s=track.siding
  const start=project(loc,from),end=project(loc,to)
  const n=(end.along-start.along)*ticks
  if(part!=='move'||!allowTransfer)return shift(track,part,n)
  let nearest=null,score=3.5
  for(const candidate of choices){
    const {index,side}=candidate.siding
    const pose=placement(candidate)
    const {along,across}=project(pose,to)
    const distance=Math.hypot(Math.max(0,-along,along-pose.line.length),across-side*3)
    const bias=index===s.index&&side===s.side?.7:0
    if(distance-bias<score){
      nearest={pose,along,index,side}
      score=distance-bias
    }
  }
  if(!nearest||nearest.index===s.index&&nearest.side===s.side)return shift(track,part,n)
  const {index,side,pose,along}=nearest
  const [a,b]=loc.range,span=b-a
  if(span>pose.limits.maxSpan)return null
  const mid=index===s.index?(a+b)/2+n:along*ticks
  return addSiding(track,index,side,centered(pose.limits,span,mid))
}
