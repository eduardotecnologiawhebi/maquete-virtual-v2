import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decode } from '../src/storage.js'
import { exemplos } from '../src/exemplos.mjs'
import { criarVias } from '../src/vias.mjs'
import { passo } from '../src/despacho.mjs'
import { TRUCK_OFFSET } from '../src/track.js'
import { carGap } from '../src/siding.js'
import { poses, conferirFolgas, distanciaRetangulos, DIM } from '../src/poses.mjs'

const patio = decode(exemplos[1].codigo).track
const A = ['carga', 'tanque', 'passageiros'], B = ['tanque', 'carga', 'passageiros']
const vias = (a = A, b = B, o) => criarVias(patio, a, b, o)
const mod = (d, n) => ((d % n) + n) % n

test('Constantes iguais às de view.js, siding.js e track.js', () => {
  assert.equal(DIM.carGap, carGap); assert.equal(DIM.truque, TRUCK_OFFSET); assert.equal(DIM.locomotivaU, 5.18); assert.equal(DIM.metros, 3)
})

test('Cada unidade segue a fórmula de view.js: centro entre os truques, rotação atan2, passo de carGap', () => {
  const v = vias(), e = v.estado
  for (const id of ['A', 'B']) {
    const trem = e.trens.find(t => t.id === id), p = poses(v, e, id, id === 'A' ? A : B)
    assert.equal(p.unidades.length, 4); assert.deepEqual(p.unidades.map(u => u.tipo), ['locomotiva', ...(id === 'A' ? A : B)])
    const d = v.cabecas[id] + trem.s / 3 - 5.18 / 2, rota = v.rotas[id], volta = v.voltas[id]
    p.unidades.forEach((u, i) => {
      const uu = d - i * 5.63, [xa, za] = rota(mod(uu - 1.57, volta)), [xb, zb] = rota(mod(uu + 1.57, volta))
      assert.ok(Math.abs(u.x - (xa + xb) / 2) < 1e-12 && Math.abs(u.z - (za + zb) / 2) < 1e-12)
      assert.ok(Math.abs(u.rotacaoY - Math.atan2(zb - za, xa - xb)) < 1e-12)
      assert.ok(Math.abs(u.u - uu) < 1e-12)
      assert.deepEqual(u.truques, [{ x: xa, z: za }, { x: xb, z: zb }])
    })
  }
})

test('Orientação pelos truques: a frente aponta para o sentido do percurso e as pontas ficam a ±2,61 do centro', () => {
  const v = vias(), p = poses(v, v.estado, 'A', A)
  for (const u of p.unidades) {
    const [a, b] = u.truques, dir = [b.x - a.x, b.z - a.z], n = Math.hypot(...dir)
    const frente = [u.frente.x - u.x, u.frente.z - u.z]
    assert.ok(Math.abs((frente[0] * dir[0] + frente[1] * dir[1]) / n - 2.61) < 1e-9, 'frente na direção a→b')
    assert.ok(Math.abs(Math.hypot(...frente) - 2.61) < 1e-9)
    assert.ok(Math.abs(Math.hypot(u.engateFrente.x - u.x, u.engateFrente.z - u.z) - 2.87) < 1e-9)
    assert.ok(Math.abs(-Math.cos(u.rotacaoY) * dir[0] / n + Math.sin(u.rotacaoY) * dir[1] / n - 1) < 1e-9, '(−cos, sin) é o eixo X local do modelo no mundo')
    assert.ok(Math.abs(distanciaRetangulos(u.retangulo, u.retangulo) + 1.1) < 1e-9, 'corpo 5,22 × 1,10 (penetração mínima = a menor dimensão)')
  }
})

test('Engates: entre cada par de unidades, no ponto médio, com 0,11 de sobreposição das cabeças em reta e corpos separados', () => {
  const v = vias(), p = poses(v, v.estado, 'B', B)
  assert.equal(p.engates.length, 3)
  p.engates.forEach((en, i) => {
    const a = p.unidades[i], b = p.unidades[i + 1]
    assert.deepEqual(en.entre, [i, i + 1])
    assert.ok(Math.hypot(en.x - (a.x + b.x) / 2, en.z - (a.z + b.z) / 2) < 0.2, 'perto do ponto médio entre os centros')
    assert.ok(en.desalinho < 1 && en.folgaCorpos > 0.1 && en.folgaCorpos < 0.45, `desalinho ${en.desalinho} folga ${en.folgaCorpos}`)
    assert.ok(Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - 5.63) < 0.2)
  })
  assert.ok(Math.abs(p.cabeca.u - (v.cabecas.B + v.estado.trens[1].s / 3)) < 1e-9)
})

test('A margem de parada do despacho cobre o que o engate da frente avança além de `s`', () => {
  const v = vias(), saliencia = DIM.engateMeio - DIM.locomotivaU / 2 // 0,28 unidade além da ponta que o despacho conhece
  assert.ok(v.margemParadaM / 3 > 10 * saliencia, `${v.margemParadaM / 3} > ${10 * saliencia}`)
  const p = poses(v, v.estado, 'A', A)
  assert.ok(Math.abs(Math.hypot(p.unidades[0].engateFrente.x - p.cabeca.x, p.unidades[0].engateFrente.z - p.cabeca.z) - saliencia) < 0.02)
})

test('20 voltas no pátio (dois trens de 3 vagões mistos): nenhuma colisão entre trens nem no mesmo trem, com as dimensões reais', { timeout: 300000 }, () => {
  for (const [a, b] of [[A, B], [['passageiros', 'passageiros', 'passageiros'], ['tanque', 'tanque', 'carga']], [['carga'], ['tanque', 'passageiros']], [[], []]]) {
    const v = vias(a, b); assert.ok(v.ok, v.mensagens?.join(' '))
    const r = conferirFolgas(v, { A: a, B: b }, passo, { voltas: 20 })
    assert.deepEqual(r.colisoes.slice(0, 3), [], `colisões: ${JSON.stringify(r.colisoes[0])}`)
    assert.ok(r.concluiu && r.voltas.every(x => x >= 20))
    assert.ok(r.minimos.entreTrens > 0.5, `entre trens ${r.minimos.entreTrens}`)
    assert.ok(a.length < 2 || r.minimos.mesmoTrem > 0.05, `mesmo trem ${r.minimos.mesmoTrem}`)
    assert.ok(r.minimos.engateMax < 2, `desalinho ${r.minimos.engateMax}`)
  }
})

test('O conferidor enxerga a colisão: com a margem padrão do despacho (6 m) os corpos reais se encontram', () => {
  const v = criarVias(patio, A, B, { config: { margemParada: 6 } }); assert.ok(v.ok)
  const r = conferirFolgas(v, { A, B }, passo, { voltas: 6 })
  assert.ok(r.colisoes.length > 0 && r.colisoes.some(c => c.tipo === 'entre-trens'), `colisões ${r.colisoes.length}`)
})

test('distanciaRetangulos: folga, tangência, penetração e giro', () => {
  const r = (cx, cz, w, h, a = 0) => [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, z]) => [cx + x * Math.cos(a) - z * Math.sin(a), cz + x * Math.sin(a) + z * Math.cos(a)])
  assert.ok(Math.abs(distanciaRetangulos(r(0, 0, 1, 1), r(3, 0, 1, 1)) - 1) < 1e-9)
  assert.ok(Math.abs(distanciaRetangulos(r(0, 0, 1, 1), r(2, 0, 1, 1))) < 1e-9)
  assert.ok(Math.abs(distanciaRetangulos(r(0, 0, 1, 1), r(1.5, 0, 1, 1)) + 0.5) < 1e-9)
  assert.ok(Math.abs(distanciaRetangulos(r(0, 0, 1, 1), r(3, 3, 1, 1)) - Math.hypot(1, 1)) < 1e-9) // canto a canto
  const d = distanciaRetangulos(r(0, 0, 1, 1), r(2.9, 0, 1, 1, Math.PI / 4)); assert.ok(d > 0 && d < 0.5)
})

test('Erros e ausência de DOM/three', () => {
  const v = vias(), e = v.estado
  assert.throws(() => poses(null, e, 'A', A), TypeError); assert.throws(() => poses({ ok: false }, e, 'A', A), TypeError)
  assert.throws(() => poses(v, null, 'A', A), TypeError); assert.throws(() => poses(v, e, 'Z', A), TypeError)
  assert.throws(() => poses(v, e, 'A', B.slice(0, 2)), /composição tem/)
  assert.throws(() => poses(v, e, 'A', ['xyz', 'carga', 'tanque']), RangeError)
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\.|from 'three'/m.test(readFileSync(new URL('../src/poses.mjs', import.meta.url), 'utf8')))
})
