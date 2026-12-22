import test from 'node:test'
import assert from 'node:assert/strict'
import {makeTrack,original,presets,useTrack,total,route,JOINT_SPACING,JOINT_COUNT,clearance} from '../src/track.js'
import {blocked,relocate,conflict} from '../src/layout.js'
import {crossings} from '../src/sound.js'
import {encode,decode} from '../src/storage.js'

const close=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,`${a} ≠ ${b}`)
test('Oval original preserva a extensão e a posição da estação',()=>{
  close(original.length,56+18*Math.PI)
  close(original.route(14)[0],0)
  close(original.route(14)[1],9)
  close(original.route(0)[0],14)
})
test('A posição e a direção são contínuas, inclusive entre voltas',()=>{
  for(const [,points] of presets){
    for(const path of [points,points.slice().reverse()]){
      const track=makeTrack(path)
      for(let i=0;i<450;i++){
        const s=i*track.length/450
        const [x,z,yaw]=track.route(s)
        const [a,b]=track.route(s-track.length)
        const [c,d]=track.route(s+.0001)
        close(a,x);close(b,z)
        close((c-x)/.0001,-Math.cos(yaw),.00002)
        close((d-z)/.0001,Math.sin(yaw),.00002)
      }
    }
  }
})
test('Emendas e distâncias acompanham o circuito selecionado nos dois sentidos',()=>{
  try{
    for(const [,points] of presets){
      const track=makeTrack(points)
      useTrack(track)
      close(total,track.length);close(JOINT_SPACING*JOINT_COUNT,total)
      assert.equal(route,track.route)
      for(const dir of [-1,1])assert.equal(crossings(.2,dir*total).length,2*track.joints)
      close(clearance(0,9,original),0,.1)
    }
  }finally{useTrack(original)}
})
test('Restrições de espaço, curvas e cruzamentos',()=>{
  assert.throws(()=>makeTrack([[0,0],[1,0]]),/3 a 20/)
  assert.throws(()=>makeTrack([[26,0],[0,0],[1,5]]),/fora/)
  assert.throws(()=>makeTrack([[0,0],[15,0],[15,6],[0,6]]),/fechada/)
  assert.throws(()=>makeTrack([[-20,-12],[20,12],[-20,12],[20,-12]]),/cruzar/)
})
test('Reposicionar preserva o original, a ordem e as peças livres',()=>{
  const items=[[6,0,9,0],[2,0,0,1],[0,-7,9,0],[1,6.9,9,0]]
  const copy=structuredClone(items)
  const indices=blocked(items,original)
  assert.deepEqual(indices,[0,2,3])
  const next=relocate(items,original,indices)
  assert.deepEqual(items,copy)
  assert.deepEqual(next[1],items[1])
  assert.equal(next.length,items.length)
  next.forEach((item,i)=>{
    assert.equal(item[0],items[i][0]);assert.equal(item[3],items[i][3])
    assert.equal(conflict(item,next,i,original),'')
  })
})
test('Códigos antigos carregam o oval e novos preservam o percurso e os objetos',()=>{
  assert.equal(decode('AgACCgIB').track,original)
  assert.equal(decode('AQADHAIB').speed,11)
  const code='AwACCgIBBy8aAxoDAhECGgoiAi8CBEkzmpFRfLFr0R0K'
  const state=decode(code)
  assert.equal(state.track.points.length,7)
  assert.equal(state.items.length,4)
  assert.deepEqual(blocked(state.items,state.track),[])
  assert.equal(encode(state),code)
  for(const bad of ['','AwACCgIB','AwACCgIB/w','AgACCgIBA','AgACCgIB'.repeat(99)])assert.throws(()=>decode(bad))
})
