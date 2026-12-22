import {fitsMountain} from './mountain.js'
import {fitsPoint} from './maps.js'
import {active} from './track.js'
import {PECAS} from './pecas.mjs'

// Half-extents of the base, in the same order as the palette.
const sizes=PECAS.map(p=>p.meia)
// Passagem de nível: encaixa no ponto mais próximo do trilho e acompanha o ângulo dele.
export const ehPassagem=item=>!!PECAS[item[0]]?.passagem
export function encaixe(x,z,track=active){
  let melhor=null
  for(let d=0;d<track.length;d+=.4){
    const [a,b,ang]=track.route(d),q=Math.hypot(a-x,b-z)
    if(!melhor||q<melhor.dist)melhor={x:a,z:b,ang,dist:q}
  }
  return melhor
}
export function encaixarPassagem(item,track=active){
  const e=encaixe(item[1],item[2],track)
  return [item[0],Math.round(e.x*10)/10,Math.round(e.z*10)/10,0]
}
export function footprint([kind,x,z,turn]){
  const [w,h]=sizes[kind]
  if(PECAS[kind].passagem){
    const a=encaixe(x,z).ang,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a))
    return [w*c+h*s,w*s+h*c]
  }
  return turn%2?[h,w]:[w,h]
}
function fitsItem(item,board){
  const [,x,z]=item,[w,h]=footprint(item)
  return Math.abs(x)+w<=board.x+.1&&Math.abs(z)+h<=board.z+.1
}
export function resizeIssue({items,track},board){
  if(track.points.length>board.maxPoints)return 'Reduza o traçado para até '+board.maxPoints+' pontos.'
  if(!track.points.every(point=>fitsPoint(point,board)))return 'Ajuste os trilhos para dentro do limite amarelo.'
  if(track.tunnel&&!fitsMountain(track.tunnel,board))return 'Mova o túnel para dentro do limite amarelo.'
  if(track.siding?.path.some(([x,z])=>Math.abs(x)>board.x-1+1e-7||Math.abs(z)>board.z-1+1e-7))return 'O desvio fica fora do limite amarelo. Mova ou remova o desvio.'
  if(items.length>board.maxItems)return 'Reduza o cenário para até '+board.maxItems+' peças.'
  if(!items.every(item=>fitsItem(item,board)))return 'Mova as peças para dentro do limite amarelo.'
  return ''
}
export function conflict(item,items,skip=-1,track=active){
  const [,x,z]=item,[w,h]=footprint(item)
  if(!fitsItem(item,track.board))return 'Fora da maquete'
  if(track.tunnel?.overlaps(x,z,w,h))return 'Espaço ocupado pelo túnel'
  if(ehPassagem(item)){
    const e=encaixe(x,z,track)
    if(e.dist>1.2)return 'Coloque a cancela sobre os trilhos'
    for(const s of [-1,1])for(const k of [2.6,3.6])if(track.touches(e.x+s*k*Math.sin(e.ang),e.z+s*k*Math.cos(e.ang),.5,.5,.4))return 'Perto demais de outra via'
  }else if(track.touches(x,z,w,h))return 'Sobre os trilhos'
  for(let i=0;i<items.length;i++){
    if(i===skip)continue
    const other=items[i],[a,b]=footprint(other)
    if(Math.abs(x-other[1])<w+a-.025&&Math.abs(z-other[2])<h+b-.025)return 'Espaço ocupado'
  }
  return ''
}
export const MAX_KMH=40, CRUISE=10, METRES_PER_UNIT=3
// Integrate the speed ramp in real seconds. Direction changes first brake to zero.
export function advance(speed,target,dt){
  let distance=0
  while(dt>0){
    const goal=speed*target<0?0:target
    const acc=Math.abs(speed)>Math.abs(goal)?8:4
    const time=goal===speed?dt:Math.min(dt,Math.abs(goal-speed)/acc)
    const end=goal===speed||Math.abs(goal-speed)<=time*acc+1e-8?goal:speed+Math.sign(goal-speed)*time*acc
    distance+=time*(speed+end)/2
    speed=end;dt-=time
  }
  return {speed,distance:distance/(3.6*METRES_PER_UNIT)}
}

export function blocked(items,track){
  return items.map((item,i)=>!ehPassagem(item)&&track.touches(item[1],item[2],...footprint(item))?i:-1).filter(i=>i>=0)
}
// Only move pieces after explicit approval. Preserve their ordering (and
// therefore their appearance) and never discard an item to fit a route.
export function relocate(items,track,indices){
  const result=items.slice(),occupied=items.filter((_,i)=>!indices.includes(i))
  const order=indices.slice().sort((a,b)=>Math.max(...footprint(items[b]))-Math.max(...footprint(items[a])))
  for(const i of order){
    const [kind,x,z,turn]=items[i]
    let found=false
    search:for(let k=1;k<=track.board.x*4+2;k++){
      for(let side=0;side<4;side++)for(let j=-k;j<k;j++){
        const dx=[j,k,-j,-k][side],dz=[-k,j,k,-j][side]
        const next=[kind,Math.round(x*10+5*dx)/10,Math.round(z*10+5*dz)/10,turn]
        if(conflict(next,occupied,-1,track))continue
        occupied.push(next);result[i]=next;found=true;break search
      }
    }
    if(!found)return null
  }
  return result
}
