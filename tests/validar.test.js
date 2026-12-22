import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeTrack } from '../src/track.js'
import { boards } from '../src/maps.js'
import { addSiding } from '../src/siding.js'
import { setMountain } from '../src/mountain.js'
import { avaliarPosicao } from '../src/encaixe.mjs'
import { validarRio, TOLERANCIA } from '../src/validar.mjs'

const P = [[22, 12], [-22, 12], [-22, -12], [22, -12]]
const t0 = makeTrack(P, boards[0]), A = { track: t0, items: [] }, RIO = { index: 0, tick: 60 }
const depois = (pontos, b = boards[0], items = []) => ({ track: makeTrack(pontos, b), items })
const v = (d, rio = RIO, a = A) => validarRio(rio, a, d)

test('Sem edição: mantido, sem nada a regravar', () => {
  const r = v(A)
  assert.deepEqual([r.acao, r.status, r.ok, r.motivo], ['manter', 'mantido', true, null]); assert.deepEqual(r.rio, RIO); assert.deepEqual(r.mudancas, [])
  assert.equal(r.candidato.tipo, 'par'); assert.equal(r.proposta, null)
})

test('Numeração das retas mudou, mas a ponte é a mesma: atualizar index/tick preservando a posição física', () => {
  const orig = avaliarPosicao(t0, [], 0, 60)
  const casos = [
    ['lista girada', [P[1], P[2], P[3], P[0]], { index: 3, tick: 60 }],
    ['lista girada 2x', [P[2], P[3], P[0], P[1]], { index: 2, tick: 60 }],
    ['ponto inserido antes (índice +1)', [[22, 0], ...P], { index: 1, tick: 60 }],
    ['reta alongada no começo (tick +8)', [[24, 12], [-22, 12], [-22, -12], [24, -12]], { index: 0, tick: 68 }]
  ]
  for (const [nome, pts, esperado] of casos) {
    const r = v(depois(pts))
    assert.equal(r.acao, 'atualizar', nome); assert.equal(r.status, 'renumerado'); assert.deepEqual(r.rio, esperado, nome)
    assert.ok(Math.hypot(r.candidato.x - orig.x, r.candidato.z - orig.z) < TOLERANCIA, `${nome}: a ponte não pode se mover`)
    assert.ok(r.mudancas.some(m => m.startsWith('Numeração atualizada')))
  }
})

test('Mexer só onde o rio não passa não altera nada', () => {
  const r = v(depois([[22, 12], [-24, 12], [-24, -12], [22, -12]]))
  assert.equal(r.acao, 'manter'); assert.deepEqual(r.rio, RIO)
})

test('Tamanho do terreno: ampliar ou reduzir mantém a posição e só informa a nova extensão da água', () => {
  const grande = depois(P, boards[1], [])
  const r = v(grande)
  assert.equal(r.acao, 'manter'); assert.ok(r.mudancas.some(m => /48 de comprimento \(era 32\)/.test(m)))
  const volta = v(A, RIO, grande)
  assert.equal(volta.acao, 'manter'); assert.ok(volta.mudancas.some(m => /32 de comprimento \(era 48\)/.test(m)))
  // mesmo circuito dilatado numa mesa maior: a ponte não está mais sobre uma reta nessa posição → remover, com a razão
  const dilatado = v(depois(P.map(p => p.map(c => c * 1.5)), boards[1]))
  assert.equal(dilatado.acao, 'remover'); assert.equal(dilatado.motivo, 'sem-reta'); assert.equal(dilatado.rio, null)
})

test('Desvio ou túnel sobre a faixa: remover com o motivo; nada é movido em silêncio', () => {
  for (const idx of [0, 2]) {
    const s = addSiding(t0, idx, 1); assert.ok(s)
    const r = v({ track: s, items: [] })
    assert.deepEqual([r.acao, r.motivo, r.rio, r.candidato, r.ok], ['remover', 'desvio', null, null, false]); assert.match(r.mensagem, /^Remover o rio: .*desvio/)
    assert.ok(r.proposta === null || r.proposta.aplicada === false)
  }
  const m = setMountain(t0, { index: 0, tick: 60 }); assert.ok(m)
  const r = v({ track: m, items: [] })
  assert.deepEqual([r.acao, r.motivo, r.rio], ['remover', 'tunel', null]); assert.match(r.mensagem, /túnel/)
})

test('Reta que deixou de existir ou ponto fora da grade: remover e só PROPOR (aplicada: false) a alternativa mais próxima', () => {
  const tri = v(depois([[22, 12], [-22, 12], [0, -12]]))
  assert.deepEqual([tri.acao, tri.motivo, tri.rio], ['remover', 'sem-reta', null])
  // canto empurrado: a reta continua, mas a ponte cairia fora da grade de 0,25
  const fora = v(depois([[24, 0], ...P]))
  assert.deepEqual([fora.acao, fora.motivo, fora.rio], ['remover', 'fora-da-grade', null]); assert.match(fora.mensagem, /deslocá-la/)
  assert.ok(fora.proposta && fora.proposta.aplicada === false && fora.proposta.deslocamento > TOLERANCIA && fora.proposta.deslocamento <= 0.125 + 1e-9)
  assert.ok(fora.proposta.candidato.ok)
  assert.ok(Number.isInteger(fora.proposta.index) && Number.isInteger(fora.proposta.tick))
  // trapézio: a outra travessia fica diagonal
  const trap = v(depois([[22, 12], [-22, 12], [-22, -12], [18, -12]]))
  assert.equal(trap.acao, 'remover'); assert.ok(['diagonal', 'fora-da-grade', 'sem-reta'].includes(trap.motivo))
})

test('Mudança só nas pontes: pede confirmação e lista o que mudou', () => {
  const r = v(depois([[22, 12], [-22, 12], [-22, -12], [22, -11]]))
  assert.deepEqual([r.acao, r.status, r.ok], ['confirmar', 'ponte-alterada', true])
  assert.ok(r.mudancas.some(m => /deixou de existir ou mudou de lugar/.test(m)) && r.mudancas.some(m => /Surgiu uma ponte/.test(m)))
  assert.deepEqual(r.rio, RIO)
})

test('Peças do cenário novo na água são reportadas para o mover.mjs', () => {
  const items = [[2, 0, 5, 0], [0, 10, 5, 0], [1, -2, 0, 0], [3, 20, 0, 0]]
  const r = v({ track: t0, items })
  assert.equal(r.acao, 'manter'); assert.deepEqual(r.pecasNaAgua, avaliarPosicao(t0, items, 0, 60).pecasAfetadas); assert.ok(r.pecasNaAgua.length >= 2 && r.pecasNaAgua.length < items.length)
})

test('Rio que já era inválido antes da edição e entradas ruins', () => {
  const ruim = v(A, { index: 0, tick: 2 })
  assert.deepEqual([ruim.acao, ruim.motivo], ['remover', 'ja-invalido']); assert.match(ruim.mensagem, /já não valia/)
  const noCurva = v(A, { index: 1, tick: 4 }); assert.equal(noCurva.acao, 'remover')
  for (const rio of [null, undefined, {}, { index: 0 }, { index: 0.5, tick: 3 }, { index: '0', tick: 60 }, { index: 0, tick: NaN }]) assert.throws(() => validarRio(rio, A, A), TypeError)
  for (const d of [null, {}, { track: {} }, { track: { straights: 1 } }]) { assert.throws(() => validarRio(RIO, A, d), TypeError); assert.throws(() => validarRio(RIO, d, A), TypeError) }
})

test('Imutabilidade, determinismo e sem DOM', () => {
  const d = depois([P[1], P[2], P[3], P[0]]), antes = JSON.stringify([A.items, d.items, d.track.straights])
  const r1 = v(d), r2 = v(d)
  assert.deepEqual(r1, r2); assert.equal(JSON.stringify([A.items, d.items, d.track.straights]), antes)
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\./m.test(readFileSync(new URL('../src/validar.mjs', import.meta.url), 'utf8')))
})
