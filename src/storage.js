import {criarCurso} from './curso.mjs'
import {pecasAtingidas as molhadas} from './ocupacao.mjs'
import {empacotarRiacho,separarRiacho} from './config.mjs'
import {avaliarPosicao} from './encaixe.mjs'
import {faixa,pecasAtingidas} from './faixa.mjs'
import {footprint} from './layout.js'
import {limiteVagoes,MAX_VAGOES,bytesDaV8,lerComposicao} from './composicao.mjs'
import {setMountain} from './mountain.js'
import {addSiding} from './siding.js'
import {original,makeTrack} from './track.js'
import {boards,standard} from './maps.js'
import {MAX_KMH} from './layout.js'

import {CLASSICAS,PECAS} from './pecas.mjs'
import {VAGOES_V2,validarComposicao} from './composicao.mjs'
// Código da V2: o código clássico seguido de "~" e dos dados novos (locomotiva, vagões, pinturas, clima e peças novas).
const b64=t=>btoa(unescape(encodeURIComponent(t))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
const deb64=t=>decodeURIComponent(escape(atob(t.replaceAll('-','+').replaceAll('_','/'))))
export function encode(state){
  const novos=state.items.filter(([k])=>k>=CLASSICAS),x={}
  if(state.engine>2)x.e=state.engine
  if(state.types?.some(t=>Object.hasOwn(VAGOES_V2,t)))x.t=state.types
  if(novos.length)x.i=novos.flatMap(([k,a,b,g])=>[k,Math.round(a*10),Math.round(b*10),g])
  if(state.cores&&(state.cores.l?.some(c=>c!=null)||state.cores.v?.some(c=>c!=null)))x.c=state.cores
  if(state.clima&&state.clima!=='limpo')x.w=state.clima
  const base=classico({...state,engine:Math.min(2,state.engine),items:state.items.filter(([k])=>k<CLASSICAS)})
  return Object.keys(x).length?base+'~'+b64(JSON.stringify(x)):base
}
const corOk=c=>c===null||Number.isInteger(c)&&c>=0&&c<=0xffffff
export function decode(texto){
  const [antigo,novo]=String(texto??'').split('~')
  const r=decodeClassico(antigo)
  r.cores=null;r.clima='limpo'
  if(!novo)return r
  if(novo.length>9000)throw Error()
  const x=JSON.parse(deb64(novo)),{board}=r.track
  if(x.e!==undefined){if(!Number.isInteger(x.e)||x.e<0||x.e>4)throw Error();r.engine=x.e}
  if(x.t!==undefined){const v=validarComposicao(x.t);if(!v.ok||v.vagoes!==r.cars)throw Error();r.types=v.composicao}
  if(x.w!==undefined&&['nublado','chuva','neblina','neve'].includes(x.w))r.clima=x.w
  if(x.c!==undefined){
    const l=Array.isArray(x.c.l)?x.c.l.slice(0,2):[null,null],v=Array.isArray(x.c.v)?x.c.v.slice(0,8):[]
    if(![...l,...v].every(corOk))throw Error()
    r.cores={l,v}
  }
  if(x.i!==undefined){
    if(!Array.isArray(x.i)||x.i.length%4||!x.i.every(Number.isInteger)||r.items.length+x.i.length/4>board.maxItems)throw Error()
    r.items=r.items.slice()
    for(let k=0;k<x.i.length;k+=4){
      const [kind,a,b,g]=x.i.slice(k,k+4)
      if(kind<CLASSICAS||kind>=PECAS.length||g<0||g>3||Math.abs(a)>board.x*10||Math.abs(b)>board.z*10)throw Error()
      r.items.push([kind,a/10,b/10,g])
    }
  }
  return r
}
function classico(state){
  const {points,board,siding,tunnel}=state.track,wide=!!tunnel||!!siding||board!==standard
  // Keep the original board byte-compatible with the earlier track editor.
  const a=[tunnel?7:siding?.range?6:siding?5:wide?4:3,state.engine,state.cars,state.speed,state.dir+1,+state.light,points.length]
  if(wide)a.push(board.id)
  if(tunnel)a.push(tunnel.index,tunnel.tick&255,tunnel.tick>>8,siding?.range?2:siding?1:0)
  if(siding)a.push(siding.index*4+(siding.side===1?2:0)+Number(!!state.divert))
  if(siding?.range)for(const t of siding.range)a.push(t&255,t>>8)
  for(const [x,z] of points)a.push(x+board.x-1,z+board.z-1)
  for(const [kind,x,z,turn] of state.items){
    const u=Math.round((x+board.x)*10),v=Math.round((z+board.z)*10)
    const n=wide?u+(v<<11)+(kind<<21)+(turn<<24):u+(v<<10)+(kind<<19)+(turn<<22)
    a.push(n&255,(n>>8)&255,(n>>16)&255)
    if(wide)a.push(n>>24)
  }
  const types=state.types?.length===state.cars&&bytesDaV8(state.types)
  if(types){a.splice(6,0,...types,a[0]);a[0]=8}
  const code=btoa(String.fromCharCode(...a)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
  return state.river?empacotarRiacho(code,state.river,state.river.config):code
}
function decodeClassico(str){
  if(!str||str.length>1414)throw Error()
  const envelope=separarRiacho(str)
  if(!envelope.ok)throw Error()
  str=envelope.codigo
  const a=Array.from(atob(str.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0))
  let types=null
  if(a[0]===8){
    const result=lerComposicao(a)
    if(!result.ok||a[8]<3||a[8]>7)throw Error()
    types=result.composicao
    a[0]=a[8];a.splice(6,3)
  }
  const [v,engine,cars,speed,dir,light]=a,items=[]
  if(![1,2,3,4,5,6,7].includes(v)||a.length<6||engine>2||cars>MAX_VAGOES||speed>100||![0,2].includes(dir)||light>1)throw Error()
  const wide=v>=4,board=wide?boards[a[7]]:standard,step=wide?4:3
  if(!board||v===4&&board===standard)throw Error()
  let track=original,start=6,divert=false
  if(v>=3){
    const mode=v===7?a[11]:v===6?2:v===5?1:0
    if(![0,1,2].includes(mode))throw Error()
    const flags=v===7?12:wide?8:7
    const count=a[6],offset=flags+[0,1,5][mode]
    if(!count||count>board.maxPoints||a.length<offset+2*count)throw Error()
    track=makeTrack(Array.from({length:count},(_,i)=>[a[offset+i*2]-board.x+1,a[offset+1+i*2]-board.z+1]),board)
    if(v===7){
      track=setMountain(track,{index:a[8],tick:a[9]+256*a[10]})
      if(!track)throw Error()
    }
    if(mode){
      const range=mode===2?[a[flags+1]+256*a[flags+2],a[flags+3]+256*a[flags+4]]:null
      divert=!!(a[flags]&1)
      track=addSiding(track,a[flags]>>2,(a[flags]&2)?1:-1,range)
      if(!track)throw Error()
    }
    start=offset+count*2
  }
  if((a.length-start)%step||a.length-start>step*board.maxItems)throw Error()
  for(let i=start;i<a.length;i+=step){
    const n=a[i]+(a[i+1]<<8)+(a[i+2]<<16)
    const kind=(n>>(wide?21:19))&7,turn=wide?a[i+3]:n>>22
    const x=((n&(wide?2047:1023))-board.x*10)/10
    const z=(((n>>(wide?11:10))&(wide?1023:511))-board.z*10)/10
    if(kind>6||turn>3||Math.abs(x)>board.x||Math.abs(z)>board.z)throw Error()
    items.push([kind,x,z,turn])
  }
  const river=envelope.rio?avaliarPosicao(track,items,envelope.rio.index,envelope.rio.tick):null
  if(river){
    if(!river.ok)throw Error()
    if(envelope.config){
      river.config=envelope.config
      river.curso=criarCurso(track,river,river.config)
      if(!river.curso.ok||molhadas(river.curso,items).length)throw Error()
    }else if(pecasAtingidas(faixa(river),items,footprint).length)throw Error()
  }
  if(cars>limiteVagoes(track))throw Error()
  return {river,items,track,divert,types,engine,cars,speed:v===1?(speed?Math.max(1,Math.round(speed*MAX_KMH/100)):0):Math.min(speed,MAX_KMH),dir:dir-1,light:!!light,run:speed>0}
}
