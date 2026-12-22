import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { makeTrack } from '../src/track.js'
import { boards } from '../src/maps.js'
import { avaliarPosicao } from '../src/encaixe.mjs'
import { criarTerreno } from '../src/recorte.js'
import { recortarSolo, areaDoCanalNoQuadrado } from '../src/recortar.mjs'

const P = [[22, 12], [-22, 12], [-22, -12], [22, -12]]
const cand = (b = boards[0], idx = 0, tick = 60) => avaliarPosicao(makeTrack(P, b), [], idx, tick)
// chão como land.js: PlaneGeometry girada −π/2 em X, já em coordenadas do mundo, com cor por vértice
function chao(board, seg = 1) {
  const L = 150 * board.scale, g = new THREE.PlaneGeometry(L, L, seg, seg)
  g.rotateX(-Math.PI / 2)
  const n = g.getAttribute('position').count, cor = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { const x = g.getAttribute('position').getX(i), z = g.getAttribute('position').getZ(i); cor.set([(x / L + 0.5), (z / L + 0.5), 0.25], i * 3) }
  g.setAttribute('color', new THREE.BufferAttribute(cor, 3))
  return g
}
const area = g => { const p = g.getAttribute('position'), ix = g.index; let s = 0; for (let t = 0; t < ix.count / 3; t++) { const [a, b, c] = [0, 1, 2].map(k => ix.getX(t * 3 + k)); s += ((p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a)) - (p.getX(c) - p.getX(a)) * (p.getZ(b) - p.getZ(a))) / 2 } return -s }

test('Rio reto: área restante = chão − canal, nada dentro da faixa, normais para cima', () => {
  const b = boards[0], c = cand(), L = 150, g = chao(b)
  const r = recortarSolo(g, c), p = r.getAttribute('position'), [hx, hz] = c.rumo
  assert.ok(Math.abs(area(r) - (L * L - 12 * L)) < 1e-6, `área ${area(r)}`)
  assert.ok(area(r) > 0, 'faces com a mesma orientação (+Y) da entrada')
  for (let i = 0; i < p.count; i++) assert.ok(Math.abs((p.getX(i) - c.x) * hx + (p.getZ(i) - c.z) * hz) >= 6 - 1e-6)
  const n = r.getAttribute('normal'); for (let i = 0; i < n.count; i++) assert.ok(Math.abs(n.getY(i) - 1) < 1e-6)
  assert.ok(Math.abs(r.userData.recorte.areaRemovida - 12 * L) < 1e-6)
})

test('Rios diagonais: a área removida bate com recorte.js (poligonos) e com a conta exata do quadrado', () => {
  for (const ang of [0.2, Math.PI / 6, Math.PI / 4, 1.3, 2.4, -0.8]) {
    for (const b of boards) {
      const c = { ...cand(b), x: 3, z: -2, yaw: Math.PI - ang, rumo: [-Math.cos(Math.PI - ang), Math.sin(Math.PI - ang)] }
      c.rio = { de: [c.x - 40 * c.rumo[1] * -1, 0], ate: [0, 0] }; c.rio = { de: [c.x + c.rumo[1] * -80, c.z + c.rumo[0] * 80], ate: [c.x + c.rumo[1] * 80, c.z - c.rumo[0] * 80] }
      const r = recortarSolo(chao(b, 3), c), L = 150 * b.scale
      const exata = areaDoCanalNoQuadrado(L, c)
      assert.ok(Math.abs(r.userData.recorte.areaRemovida - exata) < 5e-2, `${b.name} ${ang}: ${r.userData.recorte.areaRemovida} ≠ ${exata}`)
      assert.ok(Math.abs(area(r) - (L * L - exata)) < 5e-2)
      // mesma conta que criarTerreno (angulo = rotation.y da ponte = yaw + π)
      const t = criarTerreno(b, [c.x, c.z], c.yaw + Math.PI)
      assert.ok(Math.abs(t.userData.area - area(r)) < 5e-2, `recorte.js ${t.userData.area} ≠ ${area(r)}`)
    }
  }
})

test('Interpolação de cor, normal e UV nas bordas: valores exatos da função linear do plano', () => {
  const b = boards[1], L = 150 * b.scale, c = { ...cand(b), x: 5, z: 1, yaw: Math.PI - 0.7, rumo: [-Math.cos(Math.PI - 0.7), Math.sin(Math.PI - 0.7)] }
  c.rio = { de: [-100, -100], ate: [100, 100] }
  const g = chao(b, 4), r = recortarSolo(g, c), p = r.getAttribute('position'), uv = r.getAttribute('uv'), col = r.getAttribute('color')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i)
    assert.ok(Math.abs(uv.getX(i) - (x / L + 0.5)) < 1e-5 && Math.abs(uv.getY(i) - (0.5 - z / L)) < 1e-5, 'uv')
    assert.ok(Math.abs(col.getX(i) - (x / L + 0.5)) < 1e-5 && Math.abs(col.getY(i) - (z / L + 0.5)) < 1e-5 && Math.abs(col.getZ(i) - 0.25) < 1e-6, 'cor')
  }
  // normal interpolada entre duas normais diferentes é renormalizada
  const t = new THREE.BufferGeometry()
  t.setAttribute('position', new THREE.Float32BufferAttribute([-10, 0, -5, 10, 0, -5, 0, 0, 5], 3))
  t.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 1, 0, 0, 0, 0, 1], 3))
  const cc = { ...cand(), x: 0, z: 0, yaw: Math.PI, rumo: [1, 0] }; cc.rio = { de: [0, -50], ate: [0, 50] }
  const rr = recortarSolo(t, cc, { meiaLargura: 2 }), n = rr.getAttribute('normal')
  for (let i = 0; i < n.count; i++) assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 1e-6)
})

test('Entrada intacta, malha indexada e com grupos, e falhas claras', () => {
  const g = chao(boards[0], 2), antes = [...g.getAttribute('position').array], idx = [...g.index.array], nome = Object.keys(g.attributes).join()
  g.addGroup(0, 12, 0); g.addGroup(12, g.index.count - 12, 1)
  const r = recortarSolo(g, cand())
  assert.deepEqual([...g.getAttribute('position').array], antes); assert.deepEqual([...g.index.array], idx); assert.equal(Object.keys(g.attributes).join(), nome)
  assert.notEqual(r, g); assert.deepEqual(r.groups.map(x => x.materialIndex).sort(), [0, 1]); assert.equal(r.groups.reduce((s, x) => s + x.count, 0), r.index.count)
  const nao = new THREE.BufferGeometry(); nao.setAttribute('position', new THREE.Float32BufferAttribute([-80, 0, -80, 80, 0, 80, 80, 0, -80, -80, 0, -80, -80, 0, 80, 80, 0, 80], 3))
  assert.ok(Math.abs(area(recortarSolo(nao, cand())) - (160 * 160 - 12 * 160)) < 5e-2) // malha sem índice
  assert.throws(() => recortarSolo(null, cand()), TypeError); assert.throws(() => recortarSolo(new THREE.BufferGeometry(), cand()), TypeError)
  assert.throws(() => recortarSolo(g, null), TypeError); assert.throws(() => recortarSolo(g, cand(), { meiaLargura: 0 }), RangeError)
})

test('Canal fora da malha não remove nada; malha toda dentro do canal some', () => {
  const pequena = new THREE.PlaneGeometry(4, 4); pequena.rotateX(-Math.PI / 2); pequena.translate(40, 0, 0)
  const c = { ...cand(), x: 0, z: 0, yaw: Math.PI, rumo: [1, 0] }; c.rio = { de: [0, -50], ate: [0, 50] }
  assert.ok(Math.abs(area(recortarSolo(pequena, c)) - 16) < 1e-9)
  const dentro = new THREE.PlaneGeometry(4, 4); dentro.rotateX(-Math.PI / 2)
  const vazio = recortarSolo(dentro, c); assert.equal(vazio.index.count, 0); assert.equal(vazio.getAttribute('position').count, 0)
})

test('Sem DOM e determinístico', () => {
  const g = chao(boards[0], 2), a = recortarSolo(g, cand()), b = recortarSolo(g, cand())
  assert.deepEqual([...a.getAttribute('position').array], [...b.getAttribute('position').array])
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\./m.test(readFileSync(new URL('../src/recortar.mjs', import.meta.url), 'utf8')))
})
