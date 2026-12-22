import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { makeTrack } from '../src/track.js'
import { boards } from '../src/maps.js'
import { avaliarPosicao } from '../src/encaixe.mjs'
import { filtrarDetalhes } from '../src/filtrar.mjs'

const P = [[22, 12], [-22, 12], [-22, -12], [22, -12]]
const rnd = s => () => ((s = Math.imul(1664525, s) + 1013904223 >>> 0) / 4294967296)
const track = b => makeTrack(P.map(p => p.map(v => Math.round(v * b.scale))), b)
const cand = (b = boards[0], idx = 0, tick = 60) => avaliarPosicao(track(b), [], idx, tick)

// mesma construção de land.js: 13000 tufos de 3 lâminas (9 vértices), com cor por vértice
function grama(t, n = 13000, seed = 1) {
  const r = rnd(seed), blades = [], colors = []
  for (let i = 0; i < n; i++) {
    let [x, z, a] = t.route(t.length * r()), w = (r() > 0.5 ? 1 : -1) * (0.79 + r() ** 2 * 2)
    x += Math.sin(a) * w; z += Math.cos(a) * w
    const h = 0.023 + r() * 0.133, c = 0.3 + (i % 5) * 0.1
    for (let k = 0; k < 3; k++) {
      blades.push(x - 0.016, 0, z, x + 0.016, 0, z, x + r() * 0.144 - 0.072, h, z + r() * 0.156 - 0.078)
      colors.push(c * 0.53, c, c * 1.51, c * 0.53, c, c * 1.51, c * 0.53, c, c * 1.51)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return g
}
const uDe = (c, x, z) => (x - c.x) * c.rumo[0] + (z - c.z) * c.rumo[1]
// verdade por força bruta
function esperado(g, c, lim, tam = 3) {
  const p = g.getAttribute('position'), manter = []
  for (let b = 0; b < p.count / tam; b++) {
    let lo = Infinity, hi = -Infinity
    for (let k = 0; k < tam; k++) { const u = uDe(c, p.getX(b * tam + k), p.getZ(b * tam + k)); lo = Math.min(lo, u); hi = Math.max(hi, u) }
    if (!(lo < lim && hi > -lim)) manter.push(b)
  }
  return manter
}

test('Lâminas no canal saem, as de fora ficam intactas, com cor e agrupamento preservados', () => {
  const t = track(boards[0]), c = cand(), g = grama(t, 4000)
  const f = filtrarDetalhes(g, c), p = f.getAttribute('position'), col = f.getAttribute('color')
  const manter = esperado(g, c, 6)
  assert.equal(p.count, manter.length * 3); assert.ok(manter.length < g.getAttribute('position').count / 3 && manter.length > 0)
  assert.deepEqual([f.userData.filtro.removidas, f.userData.filtro.mantidas], [g.getAttribute('position').count / 3 - manter.length, manter.length])
  manter.forEach((b, i) => { for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) {
    assert.equal(p.getComponent(i * 3 + k, j), g.getAttribute('position').getComponent(b * 3 + k, j)); assert.equal(col.getComponent(i * 3 + k, j), g.getAttribute('color').getComponent(b * 3 + k, j))
  } })
  for (let b = 0; b < p.count / 3; b++) { // nenhuma lâmina cruza o canal
    const us = [0, 1, 2].map(k => uDe(c, p.getX(b * 3 + k), p.getZ(b * 3 + k)))
    assert.ok(Math.min(...us) >= 6 || Math.max(...us) <= -6)
  }
  assert.ok(f.getAttribute('position').array instanceof Float32Array)
})

test('Margem: cresce o que é removido de forma monótona e cada lâmina na margem é removida', () => {
  const t = track(boards[0]), c = cand(), g = grama(t, 4000)
  const n = m => filtrarDetalhes(g, c, { margem: m }).userData.filtro.removidas
  assert.ok(n(0) < n(0.5) && n(0.5) < n(2)); assert.equal(n(0.5), g.getAttribute('position').count / 3 - esperado(g, c, 6.5).length)
  // lâminas encostadas: base exata na borda fica (margem 0), 1 mm para dentro sai
  const um = (x) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([x, 0, 0, x + 0.03, 0, 0, x + 0.01, 0.1, 0], 3)); return q }
  const cc = { ...c, x: 0, z: 0, yaw: Math.PI, rumo: [1, 0] }; cc.rio = { de: [0, -9], ate: [0, 9] }
  assert.equal(filtrarDetalhes(um(6), cc).userData.filtro.mantidas, 1); assert.equal(filtrarDetalhes(um(5.999), cc).userData.filtro.mantidas, 0)
  assert.equal(filtrarDetalhes(um(6), cc, { margem: 0.1 }).userData.filtro.mantidas, 0)
  assert.equal(filtrarDetalhes(um(-6.03), cc).userData.filtro.mantidas, 1) // do outro lado, tangente
  assert.equal(filtrarDetalhes(um(-6.02), cc).userData.filtro.mantidas, 0) // a ponta pende sobre a água
})

test('Diagonais: confere com a força bruta em vários ângulos e mapas', () => {
  for (const ang of [0.15, Math.PI / 4, 1.2, 2.6, -0.9]) for (const b of boards) {
    const base = cand(b), yaw = Math.PI - ang, c = { ...base, x: 4, z: -3, yaw, rumo: [-Math.cos(yaw), Math.sin(yaw)] }
    const g = grama(track(b), 1500, 7), f = filtrarDetalhes(g, c)
    assert.equal(f.getAttribute('position').count / 3, esperado(g, c, 6).length, `${b.name} ${ang}`)
  }
})

test('Cenário vazio, entrada intacta e malha indexada com grupos', () => {
  const vazio = new THREE.BufferGeometry(); vazio.setAttribute('position', new THREE.Float32BufferAttribute([], 3))
  const v = filtrarDetalhes(vazio, cand()); assert.equal(v.getAttribute('position').count, 0); assert.equal(v.userData.filtro.total, 0)
  const g = grama(track(boards[0]), 300), antes = [...g.getAttribute('position').array]
  filtrarDetalhes(g, cand()); assert.deepEqual([...g.getAttribute('position').array], antes)
  // indexada: caixas de 36 índices (como os tufos de detail.leaf), duas por grupo de material
  const caixa = new THREE.BoxGeometry(0.1, 0.1, 0.1), ge = new THREE.BufferGeometry(), pos = [], ix = []
  const c = { ...cand(), x: 0, z: 0, yaw: Math.PI, rumo: [1, 0] }; c.rio = { de: [0, -9], ate: [0, 9] }
  for (let i = 0; i < 12; i++) { const base = pos.length / 3; const p = caixa.getAttribute('position'); for (let k = 0; k < p.count; k++) pos.push(p.getX(k) + (i - 6) * 3, p.getY(k), p.getZ(k)); caixa.index.array.forEach(j => ix.push(base + j)) }
  ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(ix); ge.addGroup(0, 36 * 6, 0); ge.addGroup(36 * 6, 36 * 6, 1)
  const fe = filtrarDetalhes(ge, c, { tamanhoDoGrupo: 36 })
  assert.equal(fe.userData.filtro.total, 12); assert.equal(fe.userData.filtro.mantidas, 7) // caixas de meia largura 0,05 em x = −18…15 (passo 3): saem −6, −3, 0, 3 e 6, que tocam |u| < 6; x = −18,−15,−12,−9 e 9,12,15… a |x|<6.05 saem: −6,−3,0,3 → centros em −18..15 passo 3
  assert.equal(fe.groups.reduce((s, x) => s + x.count, 0), fe.index.count)
  assert.equal(fe.getAttribute('position').count, ge.getAttribute('position').count, 'malha indexada mantém os vértices')
})

test('Custo em mapa grande: 13 000 tufos × 3 lâminas (117 mil vértices) em poucas dezenas de ms', () => {
  const b = boards[2], t = track(b), g = grama(t, 13000 * 2 / 2 * b.scale), c = cand(b)
  assert.ok(g.getAttribute('position').count >= 117000 * 1.9)
  filtrarDetalhes(g, c) // aquecimento
  const t0 = performance.now(); const f = filtrarDetalhes(g, c); const ms = performance.now() - t0
  assert.ok(ms < 400, `${ms.toFixed(0)} ms`)
  assert.ok(f.userData.filtro.removidas > 0)
  assert.equal(f.getAttribute('position').count, f.getAttribute('color').count)
})

test('Erros e ausência de DOM', () => {
  const g = grama(track(boards[0]), 10)
  for (const ruim of [null, {}, new THREE.BufferGeometry()]) assert.throws(() => filtrarDetalhes(ruim, cand()), TypeError)
  assert.throws(() => filtrarDetalhes(g, null), TypeError)
  for (const o of [{ margem: -1 }, { margem: NaN }, { meiaLargura: 0 }, { tamanhoDoGrupo: 0 }, { tamanhoDoGrupo: 2.5 }, { tamanhoDoGrupo: 7 }]) assert.throws(() => filtrarDetalhes(g, cand(), o), RangeError)
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\./m.test(readFileSync(new URL('../src/filtrar.mjs', import.meta.url), 'utf8')))
})
