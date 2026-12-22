import test from 'node:test'
import assert from 'node:assert/strict'
import {loudness} from '../src/sound.js'

test('O volume máximo mantém o nível original e o mínimo silencia',()=>{
  assert.equal(loudness(100),1)
  assert.equal(loudness(0),0)
})

test('A curva de volume é crescente e o meio do controle soa mais baixo que a metade',()=>{
  let previous=-1
  for(let v=0;v<=100;v++){
    const level=loudness(v)
    assert.ok(level>=previous,`${v}`)
    previous=level
  }
  assert.ok(loudness(50)<.5&&loudness(50)>0)
})

test('Valores inválidos ou fora da faixa não geram níveis inválidos',()=>{
  for(const v of [-20,150,NaN,undefined,null,'abc','40']){
    const level=loudness(v)
    assert.ok(Number.isFinite(level)&&level>=0&&level<=1,String(v))
  }
  assert.equal(loudness(300),1)
  assert.equal(loudness(-5),0)
  assert.equal(loudness('40'),loudness(40))
})
