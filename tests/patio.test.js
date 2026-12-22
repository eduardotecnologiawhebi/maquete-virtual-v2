import test from 'node:test'
import assert from 'node:assert/strict'
import * as despacho from '../src/despacho.mjs'
import { cenarios, cenarioPorId, executar, verificar, relatorio, dentroDoTrecho } from '../src/patio.mjs'

test('Exporta os três cenários pedidos, com nome, descrição, estado inicial e resultados esperados', () => {
  assert.deepEqual(cenarios.map(c => c.id), ['passageiros-rapido', 'cargueiro-parado-na-ponte', 'chegada-simultanea'])
  assert.equal(new Set(cenarios.map(c => c.id)).size, 3)
  for (const c of cenarios) {
    assert.ok(c.nome.length > 5 && c.descricao.length > 80, c.id)
    assert.ok(c.inicio.trens.length === 2 && c.inicio.trecho > 0 && c.duracao > 0 && c.esperado && Array.isArray(c.comandos))
    assert.doesNotThrow(() => despacho.criarEstado(structuredClone(c.inicio)), c.id) // o início de cada um é seguro
  }
  assert.equal(cenarioPorId('chegada-simultanea').id, 'chegada-simultanea')
  const [a, b] = cenarios[0].inicio.trens
  assert.ok(a.vAlvo > b.vAlvo && a.comprimento < b.comprimento) // passageiros mais rápido e mais curto
  assert.ok(cenarios[1].inicio.trens[1].comprimento > 400) // cargueiro longo
  assert.ok(cenarios[1].inicio.trens[1].s > 250 && cenarios[1].inicio.trens[1].s - cenarios[1].inicio.trens[1].comprimento < 400)
  const [x, y] = cenarios[2].inicio.trens
  assert.equal(x.s, y.s); assert.equal(x.comprimento, y.comprimento)
})

for (const c of cenarios) {
  test(`Cenário ${c.id}: todas as verificações de espera e liberação passam com o despacho`, () => {
    const r = verificar(c, despacho)
    assert.ok(r.length >= 9)
    for (const v of r) assert.ok(v.ok, `${v.regra}: ${v.detalhe}`)
    assert.match(relatorio(c, r), /✔/)
  })
}

test('Os cenários não alteram os dados originais e são reprodutíveis (mesmo resultado, dt diferente na mesma ordem)', () => {
  const copia = structuredClone(cenarios)
  const a = executar(cenarios[0], despacho), b = executar(cenarios[0], despacho)
  assert.deepEqual(cenarios, copia)
  assert.deepEqual(a.medidas.reservas, b.medidas.reservas)
  assert.deepEqual(a.estado, b.estado)
  const fino = executar(cenarios[2], despacho, { dt: 0.1 })
  assert.deepEqual(fino.medidas.reservas.slice(0, 6), ['A', 'B', 'A', 'B', 'A', 'B'])
  assert.equal(fino.violacoes.length, 0)
})

test('Cenário da ponte: a cauda longa segura a via até sair; o expresso nunca passa de 244 m enquanto espera', () => {
  const r = executar(cenarioPorId('cargueiro-parado-na-ponte'), despacho)
  const lib = r.medidas.liberacoes.find(l => l.trem === 'B')
  assert.ok(lib.t > 150 + 20, 'a cauda de mais de 500 m demora para sair mesmo depois do comando')
  assert.ok(r.log.some(e => e.tipo === 'comando' && e.trem === 'B'))
  assert.ok(r.medidas.sMaxEsperando.A <= 244 + 1e-6)
  assert.equal(r.medidas.reservasT[0].trem, 'A')
  assert.ok(Math.abs(r.medidas.reservasT[0].t - lib.t) < 0.6)
})

test('As verificações detectam um despacho defeituoso (não passam em branco)', () => {
  // despacho que solta a reserva cedo demais: finge que o trecho acabou 400 m antes (cauda ainda dentro)
  const ruim = {
    ...despacho,
    criarEstado: i => despacho.criarEstado({ ...i, trecho: i.trecho }),
    passo: (e, dt) => { const n = despacho.passo(e, dt); n.eventos = n.eventos.map(x => x.tipo === 'liberou' ? { ...x } : x); return n }
  }
  // 1) fura a fila: sempre reserva o B primeiro
  const fura = { ...ruim, passo: (e, dt) => { const n = despacho.passo(e, dt); n.eventos = n.eventos.map(x => x.tipo === 'reservou' ? { ...x, trem: 'B' } : x); return n } }
  assert.ok(verificar(cenarioPorId('chegada-simultanea'), fura).some(v => !v.ok))
  // 2) trens que nunca esperam: ignora a reserva (cada um sempre vai em frente)
  const semEspera = { ...ruim, passo: (e, dt) => { const n = despacho.passo(e, dt); for (const t of n.trens) { t.espera = 0; t.esperaMax = 0; t.motivo = null } return n } }
  assert.ok(verificar(cenarioPorId('passageiros-rapido'), semEspera).some(v => !v.ok))
  // 3) dois dentro ao mesmo tempo: empurra o B para dentro do trecho
  const invade = { ...ruim, passo: (e, dt) => { const n = despacho.passo(e, dt); const b = n.trens[1]; if (n.t > 5) { b.s = b.aproximacao + 20 } return n } }
  const v = verificar(cenarioPorId('passageiros-rapido'), invade)
  assert.ok(v.some(x => !x.ok))
})

test('dentroDoTrecho segue a mesma definição do despacho (frente passou da boca e cauda ainda não saiu)', () => {
  const e = despacho.exemplo(), tr = structuredClone(e.trens[0])
  tr.s = tr.aproximacao - 1; assert.equal(dentroDoTrecho(e, tr), false)
  tr.s = tr.aproximacao + 10; assert.equal(dentroDoTrecho(e, tr), true)
  tr.s = tr.aproximacao + e.trecho + tr.comprimento + 1; assert.equal(dentroDoTrecho(e, tr), false)
  tr.s = tr.aproximacao + e.trecho + 5; assert.equal(dentroDoTrecho(e, tr), true) // frente passou do fim, cauda ainda dentro
})
