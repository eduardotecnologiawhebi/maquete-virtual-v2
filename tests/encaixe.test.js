import test from 'node:test'
import assert from 'node:assert/strict'
import { makeTrack, presetsFor } from '../src/track.js'
import { boards } from '../src/maps.js'
import { addSiding } from '../src/siding.js'
import { setMountain } from '../src/mountain.js'
import { candidatos, avaliarPosicao, avaliarTodas, motivos, ENCAIXE } from '../src/encaixe.mjs'

const mapas = boards.flatMap(b => presetsFor(b).map(([nome, pts]) => ({ b, nome: `${b.name} · ${nome}`, track: makeTrack(pts, b) })))
const hd = yaw => [-Math.cos(yaw), Math.sin(yaw)]

test('Os três mapas × três circuitos: lista de candidatos coerente e rápida', () => {
  assert.equal(boards.length, 3)
  let total = 0
  for (const m of mapas) {
    const t0 = Date.now(), r = avaliarTodas(m.track, [])
    assert.ok(Date.now() - t0 < 1500, m.nome)
    total += r.aceitos.length
    for (const c of r.aceitos) {
      const reta = m.track.straights.find(l => l.index === c.index)
      assert.ok(reta, 'reta existe'); assert.ok(Number.isInteger(c.tick))
      assert.ok(c.tick / 4 >= 6 - 1e-9 && c.tick / 4 <= reta.length - 6 + 1e-9, `${m.nome}: 12 cabem na reta`)
      const [x, z, yaw] = m.track.route(reta.start + c.tick / 4)
      assert.ok(Math.hypot(x - c.x, z - c.z) < 1e-9 && Math.abs(yaw - c.yaw) < 1e-9)
      assert.ok(Math.abs(c.x) <= m.b.x && Math.abs(c.z) <= m.b.z)
      assert.ok(Number.isFinite(c.anguloGraus) && c.anguloGraus >= 0 && c.anguloGraus < 360)
      assert.equal(c.comprimento, 12)
      assert.ok(c.pontes.length === (c.tipo === 'par' ? 2 : 1) && c.pontes[0].index === c.index && c.pontes[0].tick === c.tick)
    }
    // todo motivo de rejeição é conhecido
    for (const q of r.rejeitados) assert.ok(['curva', 'diagonal', 'desvio', 'tunel', 'travessias', 'reta-curta', 'reta', 'tick'].includes(q.motivo), q.motivo)
  }
  assert.ok(total > 300)
})

test('Oval, circuito amplo e Vale: pares de pontes em retas opostas, e o Vale rejeita cortes em curva', () => {
  const por = n => mapas.find(m => m.nome.endsWith(n))
  for (const b of boards) {
    for (const n of ['Oval', 'Circuito amplo']) {
      const m = mapas.find(k => k.b === b && k.nome.endsWith(n)), c = candidatos(m.track, [])
      assert.ok(c.length > 10, m.nome)
      assert.ok(c.every(k => k.tipo === 'par'), 'rio fechado cruza duas vezes')
    }
  }
  const v = mapas.find(k => k.b.id === 0 && k.nome.endsWith('Vale')), rv = avaliarTodas(v.track, [])
  assert.equal(rv.aceitos.length, 0); assert.ok(motivos(rv.rejeitados).curva > 5)
  const g = mapas.find(k => k.b.id === 2 && k.nome.endsWith('Vale')), rg = avaliarTodas(g.track, [])
  assert.ok(rg.aceitos.length > 0 && motivos(rg.rejeitados).curva > 5 && motivos(rg.rejeitados).travessias >= 1, JSON.stringify(motivos(rg.rejeitados)))
  void por
})

test('Par de pontes: simétrico, em retas paralelas, ambas com 12 de reta e na mesma faixa do rio', () => {
  const m = mapas.find(k => k.b.id === 1 && k.nome.endsWith('Circuito amplo')), c = candidatos(m.track, [])
  for (const k of c) {
    const [p1, p2] = k.pontes, [hx, hz] = hd(p1.yaw), u = p => (p.x - p1.x) * hx + (p.z - p1.z) * hz
    assert.ok(Math.abs(u(p2)) <= 0.125 + 1e-9, `segunda ponte a ${u(p2)} do centro do rio`)
    assert.ok(Math.abs(Math.sin(p1.yaw - p2.yaw)) < 0.05)
    assert.notEqual(p1.index, p2.index)
    assert.ok(k.retasAfetadas.includes(p1.index) && k.retasAfetadas.includes(p2.index))
    const reta2 = m.track.straights.find(l => l.index === p2.index)
    assert.ok(p2.tick / 4 >= 6 - 1e-9 && p2.tick / 4 <= reta2.length - 6 + 1e-9)
    // a candidata da outra ponta aponta de volta
    const volta = avaliarPosicao(m.track, [], p2.index, p2.tick)
    assert.ok(volta.ok && volta.par.index === p1.index && Math.abs(volta.par.tick - p1.tick) <= 1)
  }
})

test('A faixa do rio vai da borda à borda da mesa, perpendicular ao trilho, com 12 de largura', () => {
  for (const m of mapas.filter(k => !k.nome.endsWith('Vale'))) for (const c of candidatos(m.track, []).slice(0, 12)) {
    const { de, ate, direcao, largura } = c.rio, [hx, hz] = c.rumo
    assert.equal(largura, 12)
    assert.ok(Math.abs(direcao[0] * hx + direcao[1] * hz) < 1e-9, 'perpendicular')
    const naBorda = p => Math.abs(Math.abs(p[0]) - m.b.x) < 1e-6 || Math.abs(Math.abs(p[1]) - m.b.z) < 1e-6
    assert.ok(naBorda(de) && naBorda(ate), m.nome)
    assert.ok(Math.abs(de[0]) <= m.b.x + 1e-6 && Math.abs(ate[1]) <= m.b.z + 1e-6)
    const centro = [(de[0] * 0 + c.x), c.z]
    const t = ((c.x - de[0]) * direcao[0] + (c.z - de[1]) * direcao[1])
    assert.ok(t > 0 && t < c.rio.extensao, 'o centro da ponte está entre as bordas'); void centro
  }
})

test('Peças do cenário dentro da faixa são reportadas por índice, as de fora não', () => {
  const m = mapas.find(k => k.b.id === 0 && k.nome.endsWith('Oval')), base = candidatos(m.track, [])
  const c0 = base.find(k => k.index === 0 && k.tick === 40) // centro em x ≈ ?
  const { x, z } = c0
  const items = [
    [0, x, z + 5, 0], // dentro da faixa (árvore a 5 do trilho)
    [0, x + 6.6, z + 5, 0], // 6,6 ao longo: árvore (meia largura 0,46) fora da faixa
    [6, x + 6, z + 3, 0], // estação (meia largura 6,05) toca a faixa
    [2, x - 5.8, z - 5, 1], // casa girada: meia largura em u = 1,05 → entra
    [1, x - 8, z + 4, 0]
  ]
  const r = avaliarPosicao(m.track, items, 0, 40)
  assert.ok(r.ok)
  assert.deepEqual(r.pecasAfetadas, [0, 2, 3])
  assert.deepEqual(avaliarPosicao(m.track, [], 0, 40).pecasAfetadas, [])
  const copia = structuredClone(items); candidatos(m.track, items); assert.deepEqual(items, copia)
})

test('Desvio: qualquer faixa que o cruze é rejeitada (mais de duas vias)', () => {
  const t = addSiding(makeTrack(presetsFor(boards[0])[1][1], boards[0]), 0, 1)
  assert.ok(t.siding)
  const r = avaliarTodas(t, [])
  assert.equal(r.aceitos.length, 0); assert.ok(motivos(r.rejeitados).desvio >= 20)
  // sem desvio, as mesmas posições são aceitas
  assert.ok(candidatos(makeTrack(presetsFor(boards[0])[1][1], boards[0]), []).length > 20)
  // desvio só num trecho curto da reta: aceita as posições longe dele
  const longo = makeTrack(presetsFor(boards[1])[1][1], boards[1]), sd = addSiding(longo, 0, 1, [60, 60 + 18 * 4])
  assert.ok(sd?.siding)
  const rr = avaliarTodas(sd, []), longe = rr.aceitos.every(k => !(k.index === 0 && k.s - longo.straights[0].start > 0 && Math.abs(k.s - (sd.siding.start + sd.siding.end) / 2) < 12))
  assert.ok(longe && rr.aceitos.length > 0 && motivos(rr.rejeitados).desvio > 0)
})

test('Túnel: faixa que cruza o túnel é rejeitada, e as demais seguem aceitas', () => {
  const longo = makeTrack(presetsFor(boards[1])[1][1], boards[1]), t = setMountain(longo, { index: 0, tick: 40 })
  assert.ok(t?.tunnel)
  const r = avaliarTodas(t, [])
  assert.ok(motivos(r.rejeitados).tunel > 3 && r.aceitos.length > 10)
  for (const k of r.aceitos) {
    const [hx, hz] = k.rumo, du = Math.abs((t.tunnel.x - k.x) * hx + (t.tunnel.z - k.z) * hz)
    assert.ok(du > 6 + 2, `ponte a ${du} do túnel`)
  }
  const pequeno = setMountain(makeTrack(presetsFor(boards[0])[1][1], boards[0]), { index: 0, tick: 40 })
  assert.equal(candidatos(pequeno, []).length, 0)
})

test('Reta não paralela: o segundo corte diagonal é rejeitado', () => {
  const t = makeTrack([[-20, 10], [20, 10], [22, -8], [-22, -12]], boards[1])
  const r = avaliarTodas(t, [])
  assert.equal(r.aceitos.length, 0); assert.ok(motivos(r.rejeitados).diagonal > 10)
})

test('Entradas inválidas: reta inexistente, tick fora da reta ou não inteiro, passo inválido', () => {
  const t = mapas[0].track
  assert.equal(avaliarPosicao(t, [], 1, 40).motivo, 'reta') // oval: reta de comprimento zero
  assert.equal(avaliarPosicao(t, [], 0, 10).motivo, 'reta-curta')
  assert.equal(avaliarPosicao(t, [], 0, 400).motivo, 'reta-curta')
  assert.equal(avaliarPosicao(t, [], 0, 40.5).motivo, 'tick')
  assert.equal(avaliarPosicao(t, [], 0, '40').motivo, 'tick')
  assert.equal(avaliarPosicao(t, [], 0, 24).ok, true) // 6 de cada lado: limite
  assert.throws(() => candidatos(t, [], { passo: 0 }), RangeError)
  assert.throws(() => candidatos(t, [], { passo: 1.5 }), RangeError)
  assert.equal(ENCAIXE.comprimento, 12)
})

test('passo 1 lista todos os ticks; determinístico e sem alterar o circuito', () => {
  const m = mapas.find(k => k.b.id === 0 && k.nome.endsWith('Oval'))
  const fino = candidatos(m.track, [], { passo: 1 }), grosso = candidatos(m.track, [])
  assert.ok(fino.length > grosso.length * 3.5)
  assert.deepEqual(fino.filter(k => k.index === 0).map(k => k.tick).slice(0, 4), [24, 25, 26, 27])
  assert.deepEqual(candidatos(m.track, []), grosso)
  const n = m.track.path.length; candidatos(m.track, []); assert.equal(m.track.path.length, n)
})
