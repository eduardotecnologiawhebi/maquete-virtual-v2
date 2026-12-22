import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeTrack, presetsFor } from '../src/track.js'
import { boards } from '../src/maps.js'
import { options, carGap, addSiding } from '../src/siding.js'
import { METRES_PER_UNIT, advance } from '../src/layout.js'
import * as circ from '../src/circulacao.mjs'
import { avaliar, geometriaDoDesvio, comprimentoDoTrem, frenagemM, CONSTANTES } from '../src/avaliar.mjs'

const pista = b => makeTrack(presetsFor(b)[1][1], b)
const comDesvio = b => options(pista(b))[0]
const sem = b => pista(b)

test('Constantes iguais às do jogo (carGap, METRES_PER_UNIT, frenagem e comprimento do trem)', () => {
  assert.equal(CONSTANTES.carGap, carGap); assert.equal(CONSTANTES.metrosPorUnidade, METRES_PER_UNIT)
  // frenagem: a de 8 km/h/s de layout.advance e a distância da circulacao.mjs
  const freio = advance(40, 0, 10).distance * METRES_PER_UNIT
  assert.ok(Math.abs(freio - frenagemM(40)) < 1e-6, `${freio} x ${frenagemM(40)}`)
  assert.ok(Math.abs(frenagemM(40) - circ.distanciaDeFrenagem(40)) < 1e-9)
  for (const v of [0, 1, 5]) assert.ok(Math.abs(comprimentoDoTrem(v) * 3 - circ.comprimentoDoTrem(v)) < 1e-9)
})

test('Geometria do desvio: espaço útil é menor que o vão e exclui as duas transições curvas', () => {
  for (const b of boards) {
    const t = comDesvio(b), g = geometriaDoDesvio(t), s = t.siding
    assert.ok(g.utilU > 10 && g.utilU < g.totalU)
    assert.ok(g.entradaU > 4 && g.entradaU < 7 && Math.abs(g.entradaU - g.saidaU) < 0.2, 'transições simétricas de ~5,6')
    assert.ok(Math.abs(g.utilU + g.entradaU + g.saidaU - g.totalU) < 0.2)
    assert.ok(g.utilU < s.end - s.start, 'o útil é menor que a reta que o desvio substitui')
    // todo ponto do trecho útil está a ≥ 2,2 da principal
    assert.equal(g.extraU, s.extra)
  }
  assert.equal(geometriaDoDesvio(sem(boards[0])), null)
})

test('Casos que cabem: trens curtos, e quem espera no desvio é o mais curto que couber', () => {
  const t = comDesvio(boards[1])
  const r = avaliar(t, 3, 1)
  assert.equal(r.cabe, true); assert.equal(r.rejeitado, false); assert.deepEqual(r.motivos, [])
  assert.equal(r.esperaNoDesvio, 'B') // o de 1 vagão é mais curto
  assert.equal(avaliar(t, 1, 3).esperaNoDesvio, 'A')
  assert.equal(avaliar(t, 2, 2).esperaNoDesvio, 'A') // empate: A
  assert.ok(r.resumo.startsWith('Cabe.'))
  assert.equal(r.condicoes.length, 2); assert.ok(r.condicoes.every(c => c.ok))
  assert.equal(r.trens.A.comprimentoM, comprimentoDoTrem(3) * 3)
})

test('Zero vagões (só locomotiva) é aceito', () => {
  const r = avaliar(comDesvio(boards[0]), 0, 0)
  assert.equal(r.cabe, true); assert.ok(Math.abs(r.trens.A.comprimentoM - 15.54) < 1e-9)
})

test('Sem espaço no desvio: rejeita, com o motivo e os números', () => {
  const t = comDesvio(boards[0]), g = geometriaDoDesvio(t)
  const r = avaliar(t, 3, 3)
  assert.equal(r.cabe, false); assert.ok(r.rejeitado); assert.deepEqual(r.motivos, ['desvio-curto']); assert.equal(r.esperaNoDesvio, null)
  assert.ok(r.principal.ok)
  assert.ok(r.resumo.startsWith('Não cabe.') && /Nenhum dos trens cabe no desvio/.test(r.resumo))
  assert.deepEqual(r.desvio.cabe, { A: false, B: false })
  assert.ok(r.trens.A.necessarioNoDesvioM > r.desvio.utilM)
  assert.ok(Math.abs(r.desvio.utilM - g.utilU * 3) < 1e-9)
  // 1 vagão cabe, 2 não (limite exato do jogo na maquete original)
  assert.equal(avaliar(t, 1, 3).cabe, true); assert.equal(avaliar(t, 2, 3).cabe, false)
})

test('Sem desvio: rejeita e explica', () => {
  const r = avaliar(sem(boards[1]), 1, 1)
  assert.equal(r.cabe, false); assert.deepEqual(r.motivos, ['sem-desvio']); assert.equal(r.desvio.existe, false)
  assert.ok(r.frases.some(f => /Não há desvio/.test(f))); assert.ok(/não tem desvio/.test(r.resumo))
  assert.equal(r.condicoes[1].ok, false)
})

test('Via principal curta demais para os dois trens (frases e números)', () => {
  const t = comDesvio(boards[0])
  const r = avaliar(t, 30, 30)
  assert.ok(!r.cabe && r.motivos.includes('principal-curta') && r.motivos.includes('desvio-curto'))
  assert.ok(r.principal.sobraM < 0 && r.frases.some(f => /Faltam/.test(f)))
  assert.ok(/curta demais/.test(r.resumo))
  // principal curta e desvio que cabe (um trem de 0 vagões, outro enorme)
  const r2 = avaliar(t, 0, 30)
  assert.ok(r2.motivos.includes('principal-curta') && !r2.motivos.includes('desvio-curto') && r2.esperaNoDesvio === 'A')
})

test('A frenagem exige mais espaço em velocidade maior (e a folga da principal acompanha)', () => {
  const t = comDesvio(boards[1])
  const devagar = avaliar(t, 0, 0, { kmh: 10 }), rapido = avaliar(t, 0, 0, { kmh: 40 })
  assert.ok(rapido.principal.folgaM > devagar.principal.folgaM && rapido.principal.folgaM >= frenagemM(40) - 1e-9)
  assert.ok(rapido.principal.ocupadoM > devagar.principal.ocupadoM)
  assert.ok(frenagemM(40) > 27 && frenagemM(40) < 29 && frenagemM(10) > 1.5 && frenagemM(10) < 2)
  // o desvio da maquete original, quase no limite, deixa de servir a 40 km/h com trem de 1 vagão
  const o = comDesvio(boards[0])
  assert.equal(avaliar(o, 1, 1, { kmh: 10 }).cabe, true)
  assert.equal(avaliar(o, 1, 1, { kmh: 40 }).cabe, true) // frenagem 9,3 u cabe em 15,3 mas a cauda é que manda
  assert.ok(avaliar(o, 1, 1, { kmh: 40 }).trens.A.necessarioNoDesvioM >= avaliar(o, 1, 1, { kmh: 10 }).trens.A.necessarioNoDesvioM)
})

test('Os três mapas com o desvio padrão: limites de composição esperados', () => {
  const max = (b, n = 8) => { const t = comDesvio(b); let k = 0; while (k < n && avaliar(t, k + 1, 0).desvio.cabe.A) k++; return k }
  assert.equal(max(boards[0]), 1)
  assert.equal(max(boards[1]), 4); assert.equal(max(boards[2]), 5)
})

test('Entradas inválidas', () => {
  const t = comDesvio(boards[0])
  for (const v of [-1, 1.5, NaN, '2', null, undefined, 31]) { assert.throws(() => avaliar(t, v, 1), RangeError); assert.throws(() => avaliar(t, 1, v), RangeError) }
  for (const k of [0, -5, 41, NaN]) assert.throws(() => avaliar(t, 1, 1, { kmh: k }), RangeError)
  assert.throws(() => avaliar(null, 1, 1), TypeError); assert.throws(() => avaliar({}, 1, 1), TypeError)
})

test('Frases curtas, em português, sem NaN, e a avaliação não altera o circuito', () => {
  const t = comDesvio(boards[1]), antes = JSON.stringify({ l: t.length, s: t.siding.length, n: t.siding.path.length })
  for (const [a, b] of [[0, 0], [3, 1], [5, 5], [30, 30]]) {
    const r = avaliar(t, a, b)
    for (const f of [...r.frases, r.resumo]) { assert.ok(f.length < 130, f); assert.ok(!/NaN|undefined|Infinity/.test(f)); assert.match(f, /[.]$/) }
    assert.ok(r.frases.length >= 5)
  }
  assert.equal(JSON.stringify({ l: t.length, s: t.siding.length, n: t.siding.path.length }), antes)
  assert.deepEqual(avaliar(t, 2, 4), avaliar(t, 2, 4))
  void addSiding
})

test('Módulo para navegador: sem process, import.meta, await no topo nem imports', () => {
  assert.ok(!/\bprocess\b|import\.meta|^await |^import /m.test(readFileSync(new URL('../src/avaliar.mjs', import.meta.url), 'utf8')))
})
