import test from 'node:test'
import assert from 'node:assert/strict'
import {opacityFor,MIN_OPACITY} from '../src/fade.js'

// Camera 10 m south of the train, looking north along -z, a little above it.
const cam=[0,3,10],focus=[0,.76,0]
const tree=(x,z)=>opacityFor(cam,focus,x,z,1,3.4)

test('Um objeto entre a câmera e o trem fica translúcido, nunca invisível',()=>{
  const a=tree(0,5)
  assert.ok(a<=MIN_OPACITY+1e-9&&a>0,`${a}`)
})

test('Objetos atrás do trem, ao lado dele ou atrás da câmera ficam opacos',()=>{
  assert.equal(tree(0,-4),1)
  assert.equal(tree(0,-1),1)
  assert.equal(tree(0,14),1)
  assert.equal(tree(9,5),1)
  assert.equal(tree(-9,5),1)
})

test('Um objeto ao lado do trem, na mesma profundidade, não some',()=>{
  assert.equal(tree(2.5,0),1)
  assert.equal(tree(-2.5,0.3),1)
})

test('Objetos baixos sob a linha de visada não ficam translúcidos',()=>{
  const high=[0,12,10]
  assert.equal(opacityFor(high,focus,0,5,.2,.6),1)
})

test('A opacidade varia sem saltos ao passar de lado, e ao se aproximar do trem',()=>{
  let previous=tree(-6,5),worst=0,low=1
  for(let i=1;i<=1200;i++){
    const value=tree(-6+i*.01,5)
    worst=Math.max(worst,Math.abs(value-previous));low=Math.min(low,value);previous=value
  }
  assert.ok(worst<.03,`salto de ${worst}`)
  assert.ok(low<=MIN_OPACITY+1e-9)
  let last=tree(0,-1)
  worst=0
  for(let z=-1;z<=9;z+=.01){
    const value=tree(0,z);worst=Math.max(worst,Math.abs(value-last));last=value
  }
  assert.ok(worst<.03,`salto de ${worst}`)
})

test('Entradas degeneradas não geram valores inválidos',()=>{
  assert.equal(opacityFor(focus,focus,0,0,1,3),1)
  for(const [x,z] of [[0,0],[0,10],[0,.0001],[1e6,1e6]]){
    const a=tree(x,z)
    assert.ok(Number.isFinite(a)&&a>=MIN_OPACITY-1e-9&&a<=1)
  }
})
