// Coordinates in the X/Z plane. The original oval is a rounded rectangle
// with two zero-length straight sections. Angles match the locomotive's -X nose.
import {standard,fitsPoint} from './maps.js'
export const TRUCK_OFFSET=1.57
export const OVAL=[[23,9],[-23,9],[-23,-9],[23,-9]]
export const presets=[
  ['Oval',OVAL],
  ['Circuito amplo',[[22,12],[-22,12],[-22,-12],[22,-12]]],
  ['Vale',[[22,11],[-22,11],[-22,-13],[-8,-13],[0,-7],[9,-13],[22,-13]]]
]
export function presetsFor(board){
  return presets.map(([name,pts])=>[name,pts.map(p=>p.map(v=>Math.round(v*board.scale)))])
}
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const along=(p,a,d)=>[p[0]+d*Math.cos(a),p[1]+d*Math.sin(a)]
const heading=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0])
const wrap=(d,len)=>(d%len+len)%len
const {PI}=Math
function check(ok,reason){if(!ok)throw new Error(reason)}
export function makeTrack(points,board=standard,cornerRadii={}){
  const n=points.length
  check(n>=3&&n<=board.maxPoints,'Marque de 3 a '+board.maxPoints+' pontos.')
  check(points.every(([x,z])=>Number.isInteger(x)&&Number.isInteger(z)&&fitsPoint([x,z],board)),'Ponto fora da mesa.')
  const corners=points.map((p,i)=>{
    const prev=points[(i+n-1)%n],next=points[(i+1)%n]
    const from=heading(prev,p),to=heading(p,next)
    const angle=wrap(to-from+PI,2*PI)-PI
    const length=distance(p,next)
    check(length>=2,'Afaste os pontos vizinhos.')
    return {p,from,to,angle,length,k:Math.tan(Math.abs(angle)/2)}
  })
  // Trim adjacent straights by r*tan(turn/2). The arcs are tangent at both ends.
  const radius=Math.min(9,...corners.map((c,i)=>c.length/(c.k+corners[(i+1)%n].k)))
  check(radius>=5.5-1e-7,'Curva muito fechada. Afaste os pontos ou suavize o ângulo.')
  const parts=[],straights=[]
  let length=0
  for(let i=0;i<n;i++){
    const c=corners[i],next=corners[(i+1)%n]
    const trim=(cornerRadii[i]??radius)*c.k
    const r=cornerRadii[(i+1)%n]??radius
    const start=along(c.p,c.to,trim)
    const straight=c.length-trim-r*next.k
    check(r>=5.5-1e-7&&straight>=-1e-7,'Raio incompatível com os pontos da curva.')
    if(straight>1e-7){
      straights.push({index:i,start:length,length:straight})
      parts.push({offset:length,at:s=>[...along(start,c.to,s),PI-c.to]})
      length+=straight
    }
    if(Math.abs(next.angle)>1e-7){
      const sign=Math.sign(next.angle),radial=c.to-sign*PI/2
      const center=along(along(next.p,c.to,-r*next.k),radial,-r)
      parts.push({offset:length,at:s=>[...along(center,radial+sign*s/r,r),PI-c.to-sign*s/r]})
      length+=r*Math.abs(next.angle)
    }
  }
  check(length>=38,'Aumente o circuito para acomodar os vagões.')
  function route(d){
    const s=wrap(d,length)
    let i=parts.length-1
    while(i>0&&parts[i].offset>s)i--
    return parts[i].at(s-parts[i].offset)
  }
  // Exclude non-neighbouring segments that touch or leave too little room.
  const count=Math.ceil(length/.55)
  const samples=Array.from({length:count},(_,i)=>route(i*length/count))
  // Bucket nearby samples so long tracks can still be edited by dragging.
  const cell=v=>Math.floor(v/3)
  const key=(x,z)=>x+128*z
  const near=new Map()
  for(let i=0;i<count;i++){
    const [x,z]=samples[i],u=cell(x),v=cell(z)
    for(let a=u-1;a<=u+1;a++)for(let b=v-1;b<=v+1;b++){
      const bucket=near.get(key(a,b))
      if(!bucket)continue
      for(const j of bucket){
        if(i-j<6||count-i+j<6)continue
        const dx=x-samples[j][0],dz=z-samples[j][1]
        check(dx*dx+dz*dz>4.84,'Separe os trilhos. O traçado não pode se cruzar.')
      }
    }
    const k=key(u,v)
    if(!near.has(k))near.set(k,[])
    near.get(k).push(i)
  }
  const path=Array.from({length:count*3},(_,i)=>route(length*i/(count*3)))
  const cells=new Map()
  for(let i=0;i<path.length;i++){
    const point=path[i]
    const k=key(cell(point[0]),cell(point[1]))
    if(!cells.has(k))cells.set(k,[])
    cells.get(k).push(i)
  }
  function touches(x,z,w,h,margin=.93){
    for(let a=cell(x-w-margin);a<=cell(x+w+margin);a++)
      for(let b=cell(z-h-margin);b<=cell(z+h+margin);b++){
        const bucket=cells.get(key(a,b))
        if(bucket)for(const i of bucket){
          const [X,Z]=path[i]
          if(Math.max(0,Math.abs(X-x)-w)**2+Math.max(0,Math.abs(Z-z)-h)**2<margin**2)return true
        }
      }
    return false
  }
  // Check only the cells beside the proposed branch. Ignore its own straight
  // and the two adjoining approaches, including those across the lap seam.
  function otherRailNear(x,z,start,span){
    const u=cell(x),v=cell(z)
    for(let a=u-1;a<=u+1;a++)for(let b=v-1;b<=v+1;b++){
      const bucket=cells.get(key(a,b))
      if(!bucket)continue
      for(const i of bucket){
        const [X,Z]=path[i]
        if((x-X)**2+(z-Z)**2<2.24**2&&wrap(i*length/path.length-start+2.5,length)>=span+5)return true
      }
    }
    return false
  }
  const joints=Math.round(length/1.407)
  return {board,points,route,length,path,radius,touches,otherRailNear,joints,spacing:length/joints,straights}
}
export const original=makeTrack(OVAL)
export let active=original,total=original.length,route=original.route,
  JOINT_COUNT=original.joints,JOINT_SPACING=original.spacing
export function useTrack(track){
  active=track;total=track.length;route=track.route
  JOINT_COUNT=track.joints;JOINT_SPACING=track.spacing
}
export function clearance(x,z,track=active){
  let sq=Infinity
  for(const [X,Z] of track.path)sq=Math.min(sq,(x-X)**2+(z-Z)**2)
  return Math.sqrt(sq)
}
