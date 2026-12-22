// Regras próprias da V2: níveis de desempenho, reconhecimento do aparelho, produtos sem preço e lugares da Serra.
import test from 'node:test'
import assert from 'node:assert/strict'
import { profiles, classificar, nomePlaca, qualityControl } from '../src/quality.js'
import { PRODUTOS } from '../src/produtos.mjs'
import { OUTDOORS } from '../src/serra-visual.mjs'
import * as G from '../src/serra-geo.mjs'
import { criarMapa } from '../src/mapas.mjs'
import { conflict } from '../src/layout.js'
import { PECAS } from '../src/pecas.mjs'
import { resumirMaquete } from '../src/lista-loja.mjs'
test('cada placa começa no nível certo', () => {
  const casos = { light: ['ANGLE (Intel, Mesa Intel(R) HD Graphics 5500 (BDW GT2), OpenGL 4.6)', 'Adreno (TM) 610', 'Mali-G57 MC2', 'SwiftShader'], medium: ['Apple GPU', 'Adreno (TM) 750', 'Mali-G78', 'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)', 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)'], high: ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)', 'ANGLE (AMD, AMD Radeon RX 6600 Direct3D11)', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)'] }
  for (const [n, l] of Object.entries(casos)) for (const gpu of l) assert.equal(classificar({ gpu }), n, gpu)
  assert.equal(nomePlaca(casos.light[0]), 'Intel HD Graphics 5500')
})
test('automático sobe com folga, desce com lentidão e não insiste no nível que engasgou', () => {
  const q = qualityControl('auto', true), anda = (dt, n) => { for (let i = 0; i < n; i++) q.sample(dt, true) }
  assert.equal(q.profile, profiles.medium); anda(1 / 60, 600); assert.equal(q.profile, profiles.high)
  anda(.1, 60); assert.equal(q.profile, profiles.medium); anda(1 / 60, 2000); assert.equal(q.profile, profiles.medium)
})
test('produtos sem preço, com link da categoria', () => {
  for (const p of Object.values(PRODUTOS)) { assert.ok(!('preco' in p) && !/R\$/.test(JSON.stringify(p))); assert.match(p.url, /categoria-produto\/ferreo-ho\/(locomotivas-importadas|vagoes-e-carros-americanos|construcoes-prontas)\//) }
})
test('outdoors da Serra fora dos trilhos e mapas prontos sem peças sobrepostas', () => {
  for (const [x, z] of OUTDOORS) for (let s = 0; s < G.COMPRIMENTO; s += .5) { const p = G.amostra(s); assert.ok(Math.hypot(p[0] - x, p[2] - z) > 2.4) }
  for (const id of ['ultrapassagens', 'blocos', 'encontro']) { const m = criarMapa(id); m.items.forEach((q, i) => assert.equal(conflict(q, m.items, i, m.track), '', id + ' ' + PECAS[q[0]].nome)) }
})
test('lista da loja soma locomotiva, vagões e peças', () => {
  const g = resumirMaquete({ engine: 2, cars: 2, types: ['carvao', 'carvao'], items: [[7, 0, 0, 0]], track: {} }), t = JSON.stringify(g)
  assert.match(t, /C39-8/); assert.match(t, /Igreja barroca/)
})
