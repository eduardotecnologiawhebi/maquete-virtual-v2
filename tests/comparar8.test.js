import test from 'node:test'
import assert from 'node:assert/strict'
import { ensaiar, ensaiarPausaReinicio, ensaiarTrensLongos, ensaiarChegadaSimultanea, ensaiarOrigem, avaliar, METAS } from '../src/comparar8.mjs'

test('blocos: 20 voltas por trem, ambos em movimento > 80%, sem violações, folga física > 0,3 m, agulhas atravessadas a cada volta', () => {
  const r = ensaiar('blocos', { voltas: 20 })
  assert.deepEqual(r.falhas, []); assert.ok(r.voltas.every(v => v >= 20)); assert.ok(r.pctAmbosMovendo > 80, `${r.pctAmbosMovendo}%`)
  assert.ok(r.distanciaMinimaM > METAS.distanciaMinimaM); assert.ok(r.agulhas.J1.B >= 20 && r.agulhas.J2.B >= 20 && r.ultrapassagens >= 1)
})

test('encontro: 20 voltas, primeiro encontro em 5–12 s, encontros recorrentes, trecho único exclusivo', () => {
  const r = ensaiar('encontro', { voltas: 20 })
  assert.deepEqual(r.falhas, []); assert.ok(r.encontros.primeiroS >= 5 && r.encontros.primeiroS <= 12); assert.ok(r.encontros.total >= 15 && r.encontros.emMovimento >= 15); assert.equal(r.dobroNoUnico, 0)
  assert.ok(r.agulhas.S1.A >= 20 && r.agulhas.S1.B >= 20)
})

test('variação de velocidade e quadros lentos (até 2 s) não quebram nenhum cenário', () => {
  for (const id of ['blocos', 'encontro']) for (const modo of ['variacao', 'lentos']) { const r = ensaiar(id, { voltas: 20, modo }); assert.deepEqual(r.falhas, [], `${id}/${modo}`) }
})

test('pausa, retomada e reinício; trens longos; chegada simultânea; passagem pela origem', () => {
  assert.deepEqual(ensaiarPausaReinicio('blocos').falhas, []); assert.deepEqual(ensaiarPausaReinicio('encontro').falhas, [])
  const l = ensaiarTrensLongos(); assert.deepEqual(l.falhas, []); assert.ok(l.recusado || l.voltas.every(v => v >= 8))
  const s = ensaiarChegadaSimultanea([10, 22, 34, 40]); assert.deepEqual(s.falhas, []); assert.ok(s.comEspera > 0 && s.liberacoes > 0)
  const o = ensaiarOrigem(); assert.deepEqual(o.falhas, []); assert.ok(o.cruzamentos >= 10)
})

test('os critérios não são frouxos: o avaliador reprova violações, folga curta, espera longa e primeiro encontro fora da janela', () => {
  const ok = { id: 'encontro', modo: 'padrao', voltasAlvo: 20, voltas: [20, 20], violacoes: 0, bloqueio: false, saltos: 0, distanciaMinimaM: 2, esperaMaximaS: [1, 1], pctAmbosMovendo: 99, dobroNoUnico: 0, encontros: { primeiroS: 6 } }
  assert.deepEqual(avaliar(ok), [])
  for (const ruim of [{ violacoes: 1 }, { distanciaMinimaM: 0.1 }, { esperaMaximaS: [40, 0] }, { encontros: { primeiroS: 13 } }, { dobroNoUnico: 3 }, { voltas: [19, 20] }, { bloqueio: true }]) assert.ok(avaliar({ ...ok, ...ruim }).length >= 1, JSON.stringify(ruim))
  assert.ok(avaliar({ ...ok, id: 'blocos', pctAmbosMovendo: 79, esperaMaximaS: [1, 1] }).some(x => /ambos em movimento/.test(x)))
})
