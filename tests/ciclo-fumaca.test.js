import test from 'node:test'
import assert from 'node:assert/strict'
import { criarFumaca } from '../src/escape.mjs'
import { profiles } from '../src/quality.js'
import * as THREE from 'three'

const loco = x => { const o = new THREE.Object3D(); o.position.set(x, 0, 0); return o }
const quadros = (f, n, v = 30) => { for (let i = 0; i < n; i++) f.atualizar(1 / 30, [{ v }, { v: v * 0.7 }]) }
const montar = () => { const cena = new THREE.Scene(), f = criarFumaca({ cena }); f.definirLocomotivas([{ objeto: loco(0), modelo: 0 }, { objeto: loco(20), modelo: 1 }]); return { cena, f } }


test('mudar de perfil muitas vezes seguidas não acumula objetos, texturas nem emissores', () => {
  const { cena, f } = montar()
  for (let i = 0; i < 25; i++) { f.sincronizar(profiles[['high', 'light', 'medium'][i % 3]]); quadros(f, 5) }
  f.sincronizar(profiles.high); quadros(f, 30)
  const c = f.custo(); assert.equal(cena.children.length, 1); assert.equal(c.emissores, 2); assert.equal(c.chamadasDeDesenho, 1)
  assert.equal(c.criacoes - c.liberacoes, 1, 'no máximo um conjunto de recursos vivo: criações − liberações = 1')
})

test('reiniciar repetidas vezes (definirLocomotivas + limpar) mantém 2 emissores e nenhuma partícula velha', () => {
  const { cena, f } = montar(); f.sincronizar(profiles.high)
  for (let i = 0; i < 10; i++) {
    quadros(f, 90); assert.ok(f.particulasVivas() > 0)
    f.limpar(); assert.equal(f.particulasVivas(), 0, 'limpar zera os dois emissores')
    assert.equal(f.definirLocomotivas([{ objeto: loco(0), modelo: 0 }, { objeto: loco(20), modelo: 1 }]), 2)
    assert.equal(f.custo().emissores, 2); assert.equal(cena.children.length, 1)
  }
  assert.throws(() => f.definirLocomotivas([1, 2, 3].map(x => ({ objeto: loco(x), modelo: 0 }))), RangeError, 'um terceiro emissor é recusado, não duplicado')
})

test('reiniciar com o perfil fora do Alto não cria nada; liberar() é idempotente', () => {
  const { cena, f } = montar(); f.sincronizar(profiles.light)
  f.limpar(); f.definirLocomotivas([{ objeto: loco(0), modelo: 0 }]); assert.equal(cena.children.length, 0)
  f.sincronizar(profiles.high); f.liberar(); f.liberar(); assert.equal(cena.children.length, 0); assert.equal(f.custo().ativo, false)
})

test('pausa não deixa partículas "congeladas" após trocar para Leve', () => {
  const { f } = montar(); f.sincronizar(profiles.high); quadros(f, 90); f.pausar(true); quadros(f, 30)
  f.sincronizar(profiles.light); f.pausar(false); assert.equal(f.particulasVivas(), 0)
})
