import test from 'node:test'
import assert from 'node:assert/strict'
import {bridgeState} from '../src/bridge-routes.js'
import {cenarios} from '../src/patio.mjs'
import {passo,comando} from '../src/despacho.mjs'
import {encode,decode} from '../src/storage.js'
import {exemplos} from '../src/exemplos.mjs'
import {resumirMaquete} from '../src/lista-loja.mjs'
for(const c of cenarios)test('Voltas na ponte · '+c.id,()=>{
  let state=bridgeState(c)
  for(let i=0;i<900;i++){
    if(i===300&&c.comandos.length)state=comando(state,'B',20)
    state=passo(state,.5)
    assert.equal(state.alertas.length,0)
  }
  assert.ok(state.trens.every(t=>t.voltas>=1))
})
