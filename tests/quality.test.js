import test from 'node:test'
import assert from 'node:assert/strict'
import {profiles,qualityControl,resolution} from '../src/quality.js'

test('Preferência desconhecida usa o modo automático e telas de toque começam equilibradas',()=>{
  assert.equal(qualityControl('invalido',false).mode,'auto')
  assert.equal(qualityControl(null,false).profile,profiles.high)
  assert.equal(qualityControl(null,true).profile,profiles.medium)
  assert.equal(qualityControl('high',true).profile,profiles.high)
})
test('Leve dispensa sombras, pós-processamento e vegetação fina e limita a resolução',()=>{
  const {light}=profiles
  assert.ok(!light.shadow&&!light.blur&&!light.grass)
  for(const [w,h,dpr] of [[1280,720,1],[3840,2160,2],[375,812,3],[820,1180,2]]){
    let last=0
    for(const p of Object.values(profiles)){
      const [x,y]=resolution(p,w,h,dpr)
      assert.ok(x*y<=p.pixels&&x*y>=last)
      assert.ok(Math.abs(x/y-w/h)<.01)
      last=x*y
    }
  }
})
test('Só uma queda persistente em movimento reduz a qualidade, um nível por vez',()=>{
  const q=qualityControl('auto',false)
  const run=(dt,count)=>{for(let i=0;i<count;i++)q.sample(dt,true)}
  run(.1,25);q.sample(.1,false);run(.1,25)
  assert.equal(q.profile,profiles.high)
  run(.016,300);run(.1,60)
  assert.equal(q.profile,profiles.medium)
  run(.1,45)
  assert.equal(q.profile,profiles.light)
  run(.016,400)
  assert.equal(q.profile,profiles.light)
})
test('Modos manuais não mudam com o desempenho',()=>{
  const q=qualityControl('auto',true)
  for(const name of Object.keys(profiles)){
    q.select(name)
    for(let i=0;i<200;i++)assert.equal(q.sample(.25,true),false)
    assert.equal(q.profile,profiles[name])
  }
})
