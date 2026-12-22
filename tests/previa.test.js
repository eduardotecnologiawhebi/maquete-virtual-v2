import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { rivers } from '../src/river-examples.js'
import { separar } from '../src/rio.mjs'
import { decode } from '../src/storage.js'
import { avaliarPosicao } from '../src/encaixe.mjs'
import { gerarPrevia, ajustar, paraSVG, CONTROLES } from '../src/previa.mjs'
import { criarSolo } from '../src/terreno.mjs'
import { sobrepoe } from '../src/ocupacao.mjs'

const exemplo = n => { const s = separar(rivers[n].codigo), d = decode(s.codigo); return { d, c: avaliarPosicao(d.track, d.items, s.rio.index, s.rio.tick) } }

test('dados completos para os dois exemplos: camadas, pontes, peças e ganho de área', () => {
  for (const n of [0, 2]) {
    const { d, c } = exemplo(n), p = gerarPrevia(d.track, d.items, c, { curva: 1 })
    assert.ok(p.ok); assert.deepEqual(p.viewBox, [-d.track.board.x, -d.track.board.z, 2 * d.track.board.x, 2 * d.track.board.z])
    for (const k of ['riachoLargo', 'corredor', 'agua', 'margemEsq', 'margemDir', 'eixo']) assert.match(p.camadas[k], /^M[-\d.,L]+Z?$/, k)
    assert.equal(p.pontes.length, 2); assert.ok(p.pontes.every(q => q.comprimento === 6.6 && /rotate/.test(q.transform)))
    assert.ok(p.ganho.areaRecuperada > 0 && p.ganho.areaRioLargo > p.ganho.areaCorredor && p.ganho.percentual > 40, JSON.stringify(p.ganho))
    assert.match(p.resumo, /ponte/); assert.ok(p.pecas.atingidas.length <= p.pecas.atingidasRioLargo.length)
    assert.equal(p.ganho.pecasLiberadas, p.pecas.atingidasRioLargo.length - p.pecas.atingidas.length)
  }
})

test('ganho de área: bate com o terreno (chão sem o corredor) dentro da mesa', () => {
  const { d, c } = exemplo(0), p = gerarPrevia(d.track, d.items, c, { curva: 0, largura: 5 })
  // reta de 5 × 32 (z ±16) = 160 dentro da mesa; rio largo 12 × 32 = 384
  assert.ok(Math.abs(p.ganho.areaCorredor - 160) < 0.5 && Math.abs(p.ganho.areaRioLargo - 384) < 0.5, JSON.stringify(p.ganho))
  assert.ok(Math.abs(p.ganho.areaRecuperada - 224) < 1)
  const solo = criarSolo(p.curso); assert.ok(solo.userData.solo.areaDoCorredor > p.ganho.areaCorredor, 'o chão inteiro tem corredor maior que a mesa')
})

test('peças atingidas e destinos consistentes com a colisão e com o plano', () => {
  const { d, c } = exemplo(0), k0 = gerarPrevia(d.track, d.items, c, { curva: 2, semente: 5 })
  const itens = [...d.items, [2, -2, 0, 0], [0, -2.4, 6, 0]]
  const p = gerarPrevia(d.track, itens, c, { curva: 0 })
  assert.ok(p.pecas.atingidas.length >= 2 && p.pecas.movimentos.length === p.pecas.atingidas.length)
  for (const q of p.pecas.atingidas) assert.ok(sobrepoe(p.curso, q.x, q.z, q.w, q.h, 0))
  for (const m of p.pecas.movimentos) assert.ok(!sobrepoe(p.curso, m.para[0], m.para[1], m.w, m.h, 0.25 - 1e-9), 'destino fora do riacho')
  const svg = paraSVG(p); assert.match(svg, /<path d="M/); assert.ok((svg.match(/<line /g) || []).length === p.pecas.movimentos.length)
  assert.equal(paraSVG({ ok: false }), ''); assert.ok(k0.ok)
})

test('controles para toque: valores limitados, sem mutar, alvos de 44 px', () => {
  assert.equal(CONTROLES.alvoMinimoToque, 44); assert.deepEqual(CONTROLES.curva.opcoes.map(o => o.valor), [0, 1, 2])
  const v0 = Object.freeze({ largura: 5, curva: 1, semente: 1 })
  assert.equal(ajustar(v0, { tipo: 'largura', valor: 9 }).largura, 6); assert.equal(ajustar(v0, { tipo: 'largura', valor: 2 }).largura, 4); assert.equal(ajustar(v0, { tipo: 'largura', valor: 5.3 }).largura, 5.5)
  assert.equal(ajustar(v0, { tipo: 'curva', valor: 2 }).curva, 2); assert.equal(ajustar(v0, { tipo: 'proxima-semente' }).semente, 2); assert.equal(v0.semente, 1)
  assert.throws(() => ajustar(v0, { tipo: 'curva', valor: 5 }), RangeError); assert.throws(() => ajustar(v0, { tipo: 'x' }), TypeError)
  // cada ajuste gera uma prévia válida
  const { d, c } = exemplo(2); let v = {}
  for (const a of [{ tipo: 'largura', valor: 4 }, { tipo: 'curva', valor: 2 }, { tipo: 'proxima-semente' }, { tipo: 'largura', valor: 6 }]) { v = ajustar(v, a); assert.ok(gerarPrevia(d.track, d.items, c, v).ok) }
})

test('recusa de curso vira {ok:false}; entradas inválidas lançam; sem DOM', () => {
  const { d, c } = exemplo(0)
  assert.equal(gerarPrevia(d.track, d.items, { ...c, pontes: [c.pontes[0]] }, {}).ok, false)
  assert.throws(() => gerarPrevia(null, [], c), TypeError); assert.throws(() => gerarPrevia(d.track, d.items, c, { largura: 9 }), RangeError)
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\./m.test(readFileSync(new URL('../src/previa.mjs', import.meta.url), 'utf8')))
})
