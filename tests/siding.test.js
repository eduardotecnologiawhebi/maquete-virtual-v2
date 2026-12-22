import test from 'node:test'
import assert from 'node:assert/strict'
import {boards} from '../src/maps.js'
import {original,makeTrack,presetsFor,TRUCK_OFFSET} from '../src/track.js'
import {addSiding,options,changeLine,startPosition,carGap,refit} from '../src/siding.js'
import {blocked,conflict,relocate,resizeIssue} from '../src/layout.js'
import {encode,decode} from '../src/storage.js'

const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} ≠ ${b}`)
const compare=([x,z,a],[u,v,b])=>{close(x,u);close(z,v);close(Math.cos(a-b),1)}
const wrap=(d,lap)=>(d%lap+lap)%lap

test('As nove combinações de terreno e circuito têm desvios com tangentes contínuas',()=>{
  for(const board of boards)for(const [,points] of presetsFor(board)){
    const base=makeTrack(points,board),choices=options(base)
    assert.ok(choices.length)
    assert.equal(new Set(choices.map(({siding:s})=>[s.index,s.side].join())).size,choices.length)
    for(const {siding:s} of choices){
      compare(s.at(0),base.route(s.start));compare(s.at(s.length),base.route(s.end))
      compare(s.route(-.5),s.route(s.lap-.5))
      for(let i=0;i<=180;i++){
        const d=s.start+s.length*i/180
        const [x,z,a]=s.route(d),[u,v]=s.route(d+.0001)
        close((u-x)/.0001,-Math.cos(a),.00002)
        close((v-z)/.0001,Math.sin(a),.00002)
      }
    }
  }
})
test('O trem inteiro atravessa a mesma via nos dois sentidos, sem salto ao trocar',()=>{
  for(const track of options(original))for(const dir of [-1,1])for(const cars of [0,1,5])for(const active of [false,true]){
    const s=track.siding,lap=active?s.lap:track.length
    const route=active?s.route:track.route,newRoute=active?track.route:s.route
    let d=startPosition(track,active,cars,dir)
    assert.equal(changeLine(track,d,cars,active,!active).active,!active)
    let locked=0,switched=false
    for(let i=0;i<lap*4;i++){
      d=wrap(d+dir*.25,lap)
      const result=changeLine(track,d,cars,active,!active)
      if(result.active===active){locked++;continue}
      if(!locked)continue
      for(let k=0;k<=cars;k++)for(const axle of [-TRUCK_OFFSET,TRUCK_OFFSET]){
        compare(route(d-k*carGap+axle),newRoute(result.d-k*carGap+axle))
      }
      switched=true;break
    }
    assert.ok(switched)
    assert.ok(locked*.25>=s.end-s.start+cars*carGap+5.5)
  }
})
test('Cancelar uma troca ou inverter no meio do desvio conserva a via ocupada',()=>{
  const t=addSiding(original,2,-1),s=t.siding
  for(const fraction of [.5,.7,.45,.1,0]){
    const d=s.start+s.length*fraction
    for(const desired of [true,false])assert.deepEqual(changeLine(t,d,5,true,desired),{d,active:true})
  }
})
test('As duas vias bloqueiam peças e o reposicionamento conserva o cenário',()=>{
  const track=addSiding(original,0,1)
  const items=[[2,0,12,0],[1,0,9,1],[6,0,5,0]]
  assert.deepEqual(blocked(items,track),[0,1])
  const result=relocate(items,track,[0,1])
  assert.deepEqual(result[2],items[2])
  result.forEach((item,i)=>assert.equal(conflict(item,result,i,track),''))
  assert.equal(conflict(items[0],[], -1,track.base),'')
})
test('Os limites impedem um desvio impossível ou a redução de um mapa que o cortaria',()=>{
  assert.equal(addSiding(original,1,1),null)
  assert.equal(addSiding(original,0,0),null)
  const points=[[23,14],[-23,14],[-23,-9],[23,-9]]
  const track=addSiding(makeTrack(points,boards[1]),0,1)
  assert.ok(track)
  assert.match(resizeIssue({items:[],track},boards[0]),/desvio/)
  assert.equal(refit(makeTrack(points),track.siding),null)
  assert.ok(refit(makeTrack(points,boards[2]),track.siding))
})
test('O código 5 conserva via, trecho e posição em todos os mapas e rejeita dados inválidos',()=>{
  const old=decode('AgACCgIB')
  assert.equal(old.divert,false)
  for(const board of boards)for(const track of options(makeTrack(original.points,board)))for(const divert of [false,true]){
    const items=[[6,0,4,0],[2,-15,1.2,2]]
    const code=encode({...old,items,track,divert})
    const copy=decode(code)
    assert.deepEqual(copy.items,items)
    assert.equal(copy.divert,divert);assert.equal(copy.track.board,board)
    assert.equal(copy.track.siding.index,track.siding.index)
    assert.equal(copy.track.siding.side,track.siding.side)
    assert.equal(encode(copy),code)
  }
  const code='BQACKAIBBwACLxoDGgMCEQIaCiICLwIEkcYAmiFDAXxhpwHROSQA'
  assert.equal(encode(decode(code)),code)
  const damaged=Buffer.from(code,'base64url')
  damaged[8]=255
  assert.throws(()=>decode(damaged.toString('base64url')))
})
