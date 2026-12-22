import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decode } from '../src/storage.js'
import { exemplos } from '../src/exemplos.mjs'
import { makeTrack, presetsFor } from '../src/track.js'
import { boards } from '../src/maps.js'
import { conflict, footprint } from '../src/layout.js'
import { avaliarPosicao, avaliarTodas } from '../src/encaixe.mjs'
import { faixa } from '../src/faixa.mjs'
import { reposicionar, planejar, MARGENS } from '../src/mover.mjs'

const estados = exemplos.map(e => ({ nome: e.nome, ...decode(e.codigo) }))
const pista = (b, i = 1) => makeTrack(presetsFor(b)[i][1], b)

function conferir(track, items, cand, novas) {
  const f = faixa(cand), afet = new Set(items.map((it, i) => (f.sobrepoe(it[1], it[2], ...footprint(it)) ? i : -1)).filter(i => i >= 0))
  assert.equal(novas.length, items.length)
  novas.forEach((n, i) => {
    assert.equal(n[0], items[i][0], 'tipo mantido'); assert.equal(n[3], items[i][3], 'orientação mantida')
    if (!afet.has(i)) assert.deepEqual(n, items[i], `peça ${i} não afetada não pode mudar`)
    else {
      const [w, h] = footprint(n)
      assert.ok(!f.sobrepoe(n[1], n[2], w, h, MARGENS.destino), `peça ${i} ainda na água`)
      const outras = novas.filter((_, j) => j !== i)
      assert.equal(conflict(n, outras, -1, track), '', `peça ${i} em conflito: ${conflict(n, outras, -1, track)}`)
    }
  })
  return afet
}

test('Os três exemplos: toda candidata é reposicionada, só as afetadas se movem e nada conflita depois', () => {
  for (const s of estados) {
    const r = avaliarTodas(s.track, s.items, { passo: 4 })
    assert.ok(r.aceitos.length >= 2, s.nome)
    let comMovimento = 0
    for (const c of r.aceitos) {
      const copia = structuredClone(s.items)
      const novas = reposicionar(s.track, s.items, c)
      assert.deepEqual(s.items, copia, 'entrada intacta')
      assert.ok(novas, `${s.nome} reta ${c.index} tick ${c.tick}: não coube`)
      const afet = conferir(s.track, s.items, c, novas)
      assert.deepEqual([...afet].sort((a, b) => a - b), c.pecasAfetadas, 'mesmas peças que encaixe.mjs reporta')
      if (afet.size) comMovimento++
    }
    assert.ok(comMovimento > 0, s.nome)
  }
})

test('planejar: movimentos com origem, destino e distância; nenhuma peça é descartada', () => {
  const s = estados[0], c = avaliarTodas(s.track, s.items).aceitos.find(k => k.pecasAfetadas.length > 5)
  const p = planejar(s.track, s.items, c)
  assert.ok(p.ok && !p.semMudanca && p.movimentos.length === c.pecasAfetadas.length)
  assert.deepEqual(p.movimentos.map(m => m.indice), p.afetadas)
  for (const m of p.movimentos) {
    assert.deepEqual(m.de, [s.items[m.indice][1], s.items[m.indice][2]]); assert.deepEqual(m.para, [p.novas[m.indice][1], p.novas[m.indice][2]])
    assert.ok(Math.abs(m.distancia - Math.hypot(m.para[0] - m.de[0], m.para[1] - m.de[1])) < 1e-9 && m.distancia > 0)
    assert.equal(m.kind, s.items[m.indice][0]); assert.equal(m.turn, s.items[m.indice][3])
  }
  assert.equal(p.novas.length, s.items.length)
})

test('Sem peças na água: devolve uma cópia igual, sem movimentos', () => {
  const t = pista(boards[1]), c = avaliarPosicao(t, [], 0, 100)
  const items = [[0, 20, 10, 0], [2, -20, -10, 1]]
  const p = planejar(t, items, c)
  assert.ok(p.ok && p.semMudanca && p.movimentos.length === 0)
  const n = reposicionar(t, items, c)
  assert.deepEqual(n, items); assert.notEqual(n, items); assert.notEqual(n[0], items[0])
})

test('A estação (6,05 × 2,28) em cima do rio vai para fora da faixa, inteira, e mantém a orientação', () => {
  const t = pista(boards[1]), c = avaliarPosicao(t, [], 0, 100)
  for (const turn of [0, 1]) {
    const items = [[6, c.x + 1, c.z - 8, turn], [0, c.x + 30, c.z - 6, 0]]
    assert.ok(faixa(c).sobrepoe(items[0][1], items[0][2], ...footprint(items[0])), 'a estação começa na água')
    const copia = structuredClone(items)
    const n = reposicionar(t, items, c)
    assert.ok(n); assert.deepEqual(items, copia)
    conferir(t, items, c, n)
    const f = faixa(c), [w, h] = footprint(n[0])
    assert.ok(f.folga(n[0][1], n[0][2], w, h) >= MARGENS.destino - 1e-9)
    assert.equal(n[0][3], turn); assert.deepEqual(n[1], items[1])
    assert.ok(Math.hypot(n[0][1] - items[0][1], n[0][2] - items[0][2]) > 5)
  }
})

test('Terreno lotado: se uma peça afetada não couber, devolve null e não altera nada', () => {
  const t = pista(boards[0]), c = avaliarPosicao(t, [], 0, 40)
  // cobre a mesa inteira de casas (kind 2: 2,6 × 2,1), menos onde há trilho ou rio; a estação não tem onde ficar
  const items = [[6, c.x, c.z - 8, 0]]
  for (let x = -25; x <= 25; x += 2.7) for (let z = -15; z <= 15; z += 2.2) {
    const it = [2, +x.toFixed(1), +z.toFixed(1), 0]
    if (!t.touches(it[1], it[2], ...footprint(it)) && !faixa(c).sobrepoe(it[1], it[2], ...footprint(it))) items.push(it)
  }
  const copia = structuredClone(items)
  assert.ok(items.length > 100)
  const p = planejar(t, items, c)
  assert.equal(p.ok, false); assert.equal(p.novas, null); assert.match(p.motivo, /Não há espaço livre para 1 peça/)
  assert.equal(reposicionar(t, items, c), null)
  assert.deepEqual(items, copia)
  // com um único espaço grande aberto, a mesma peça passa a caber
  const aberto = items.filter(it => it[0] === 6 || !(it[1] >= -20 && it[1] <= -4 && Math.abs(it[2]) <= 8)) // abre um vão de 16 × 16 dentro do circuito, longe do rio
  const n = reposicionar(t, aberto, c)
  assert.ok(n && conferir(t, aberto, c, n).has(0))
})

test('Várias peças afetadas e parte não cabe: tudo ou nada', () => {
  const t = pista(boards[0]), c = avaliarPosicao(t, [], 0, 40)
  const items = Array.from({ length: 6 }, (_, k) => [6, c.x, c.z - 6 - k * 0.5, 0]) // seis estações sobrepostas na água
  const copia = structuredClone(items)
  assert.equal(reposicionar(t, items, c), null)
  assert.deepEqual(items, copia)
  const poucas = items.slice(0, 1), n = reposicionar(t, poucas, c)
  assert.ok(n); conferir(t, poucas, c, n)
})

test('A peça movida não cai sobre trilhos, túnel nem fora da mesa (regras de layout.conflict)', () => {
  const s = estados[1] // pátio com desvio
  const r = avaliarTodas(s.track, s.items, { passo: 4 })
  for (const c of r.aceitos) {
    const n = reposicionar(s.track, s.items, c)
    n.forEach((it, i) => {
      if (it === s.items[i] || (it[1] === s.items[i][1] && it[2] === s.items[i][2])) return
      assert.ok(!s.track.touches(it[1], it[2], ...footprint(it)), 'sobre os trilhos')
      assert.ok(Math.abs(it[1]) + footprint(it)[0] <= s.track.board.x + 0.1 && Math.abs(it[2]) + footprint(it)[1] <= s.track.board.z + 0.1, 'fora da mesa')
    })
  }
})

test('Entradas inválidas e imutabilidade', () => {
  const t = pista(boards[0]), c = avaliarPosicao(t, [], 0, 40)
  assert.throws(() => reposicionar(null, [], c), TypeError); assert.throws(() => reposicionar({}, [], c), TypeError)
  assert.throws(() => reposicionar(t, 'x', c), TypeError); assert.throws(() => reposicionar(t, [[1, 2]], c), TypeError)
  assert.throws(() => reposicionar(t, [[0, NaN, 0, 0]], c), TypeError)
  assert.throws(() => reposicionar(t, [], null), TypeError); assert.throws(() => reposicionar(t, [], { ok: false }), TypeError)
  assert.deepEqual(reposicionar(t, [], c), [])
  const track0 = t.path.length, trTouch = t.touches; reposicionar(t, [[0, c.x, c.z + 5, 0]], c)
  assert.equal(t.path.length, track0); assert.equal(t.touches, trTouch) // a pista original não é trocada
  assert.ok(!/\bprocess\b|import\.meta|^await /m.test(readFileSync(new URL('../src/mover.mjs', import.meta.url), 'utf8')))
})
