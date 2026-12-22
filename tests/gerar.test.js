import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decode } from '../src/storage.js'
import { exemplos } from '../src/exemplos.mjs'
import { conflict, footprint } from '../src/layout.js'
import { avaliarPosicao, avaliarTodas } from '../src/encaixe.mjs'
import { faixa, pecasAtingidas } from '../src/faixa.mjs'
import { planejar } from '../src/mover.mjs'
import { separar, restaurar } from '../src/rio.mjs'
import { criarVias, medir, LARGURA_CORPO } from '../src/vias.mjs'
import { passo } from '../src/despacho.mjs'
import { construir, tentarCombinar, decorar, PARES, COMPOSICAO } from '../src/gerar.mjs'

const c = construir()
const semConflitos = (track, items) => items.map((it, i) => conflict(it, items.filter((_, j) => j !== i), -1, track)).filter(Boolean)
const igual = (d, e) => {
  assert.equal(d.track.board.id, e.track.board.id); assert.deepEqual(d.track.points, e.track.points); assert.deepEqual(d.items, e.items)
  assert.deepEqual(d.types, e.types); assert.equal(d.cars, e.cars); assert.deepEqual(!!d.track.siding, !!e.track.siding)
  if (e.track.siding) assert.deepEqual([d.track.siding.index, d.track.siding.side, d.track.siding.range], [e.track.siding.index, e.track.siding.side, e.track.siding.range])
}

test('Os três códigos decodificam, cabem no limite e voltam idênticos', () => {
  for (const e of [c.vale, c.patio, c.combinado]) {
    assert.ok(e.codigo.length <= 1414); igual(decode(e.codigo), e.estado)
    assert.ok(e.estado.items.length >= 50 && new Set(e.estado.items.map(i => i[0])).size >= 6, 'decorado, com a estação e várias peças')
    assert.ok(e.estado.items.some(i => i[0] === 6))
  }
  assert.deepEqual(decode(c.vale.codigo).types, COMPOSICAO)
  for (const e of [c.vale, c.patio, c.combinado]) assert.ok(!exemplos.some(x => x.codigo === e.codigo), 'não repete exemplos da raiz')
})

test('Cenário 1 (rio): ponte dupla viável, nada sobre a água e nenhum conflito na mesa', () => {
  const d = decode(c.vale.codigo), r = avaliarPosicao(d.track, d.items, c.vale.rio.index, c.vale.rio.tick)
  assert.ok(r.ok && r.tipo === 'par'); assert.deepEqual(r.pecasAfetadas, [])
  assert.deepEqual(pecasAtingidas(faixa(r), d.items, footprint, 0.5), [])
  assert.deepEqual(semConflitos(d.track, d.items), [])
  const p = planejar(d.track, d.items, r); assert.ok(p.ok && p.semMudanca)
  // as outras posições: a maioria reacomoda as peças; nas demais a mesa decorada não tem espaço e `planejar` diz isso (sem lançar)
  const todos = avaliarTodas(d.track, d.items).aceitos; assert.ok(todos.length >= 10)
  const planos = todos.map(k => planejar(d.track, d.items, k)), sem = planos.filter(q => !q.ok)
  assert.ok(planos.filter(q => q.ok).length >= 10, `reacomodáveis: ${planos.filter(q => q.ok).length}/${todos.length}`)
  for (const q of sem) assert.match(q.motivo, /Não há espaço livre/)
  // v9: o código com a ponte volta ao mesmo código e restaura a mesma ponte
  const s = separar(c.vale.codigoComRio); assert.equal(s.codigo, c.vale.codigo); assert.deepEqual(s.rio, c.vale.rio)
  assert.equal(restaurar(decode(s.codigo), s.rio, avaliarPosicao).tick, r.tick)
})

test('Cenário 2 (pátio): desvio para dois trens de 3 vagões, vias aceitas e 3 voltas sem aproximação perigosa', () => {
  const d = decode(c.patio.codigo)
  assert.ok(d.track.siding && (d.track.siding.range[1] - d.track.siding.range[0]) / 4 === 36)
  assert.deepEqual(semConflitos(d.track, d.items), [])
  const v = criarVias(d.track, PARES.patio.A, PARES.patio.B); assert.ok(v.ok, v.mensagens?.join(' '))
  assert.deepEqual(v.trens.map(t => t.composicao), [PARES.patio.A, PARES.patio.B]); assert.equal(v.margemParadaM, 17.8)
  let e = v.estado, folga = Infinity
  for (let i = 0; i < 1200 / 0.25 && e.trens.some(t => t.voltas < 3); i++) { e = passo(e, 0.25); const m = medir(v, e); folga = Math.min(folga, m.folga); assert.ok(!m.dois) }
  assert.ok(e.trens.every(t => t.voltas >= 3) && folga > LARGURA_CORPO, `folga ${folga}`)
})

test('Combinação dos dois recursos: viável no Ampliado (rio nas retas curtas), com rio, desvio, trens e cenário', () => {
  const d = decode(c.combinado.codigo), r = avaliarPosicao(d.track, d.items, c.combinado.rio.index, c.combinado.rio.tick)
  assert.ok(d.track.siding && r.ok && r.tipo === 'par' && r.pontes.every(p => p.index === 1 || p.index === 3))
  assert.deepEqual(r.pecasAfetadas, []); assert.deepEqual(semConflitos(d.track, d.items), [])
  assert.ok(planejar(d.track, d.items, r).ok); assert.ok(criarVias(d.track, PARES.patio.A, PARES.patio.B).ok)
  // a faixa não toca o desvio
  const f = faixa(r)
  for (const [x, z] of d.track.siding.path) assert.ok(!f.sobrepoe(x, z, 0, 0, 0.3), 'desvio fora da água')
})

test('Inviabilidades documentadas: Original nem cabe, Ampliado só com o rio nas retas curtas, Grande sempre', () => {
  const t = tentarCombinar(), por = (m, r) => t.find(l => l.mapa === m && l.reta.startsWith(r))
  assert.equal(t.length, 6)
  for (const r of ['longas', 'curtas']) { const l = por('Original', r); assert.equal(l.ok, false); assert.match(l.motivo, /dois trens de 3 vagões não cabem/) }
  assert.match(por('Original', 'longas').motivo, /desvio/); assert.match(por('Original', 'curtas').motivo, /reta-curta/)
  assert.deepEqual([por('Ampliado', 'longas').ok, por('Ampliado', 'curtas').ok], [false, true]); assert.match(por('Ampliado', 'longas').motivo, /\(desvio\)/)
  assert.ok(por('Grande', 'longas').ok && por('Grande', 'curtas').ok)
  for (const l of t) assert.equal(l.ok, l.motivo === null)
})

test('Reprodução: determinístico, igual ao CODIGOS.md, e decorar respeita a faixa', () => {
  const c2 = construir()
  for (const k of ['vale', 'patio', 'combinado']) { assert.equal(c2[k].codigo, c[k].codigo); assert.equal(c2[k].codigoComRio, c[k].codigoComRio) }
  const md = readFileSync(new URL('./CODIGOS.md', import.meta.url), 'utf8')
  for (const k of ['vale', 'patio', 'combinado']) { assert.ok(md.includes(c[k].codigo)); if (c[k].codigoComRio) assert.ok(md.includes(c[k].codigoComRio)) }
  assert.match(md, /node cli\.mjs/)
  const d = decode(c.vale.codigo), f = faixa(avaliarPosicao(d.track, [], 0, 60))
  const itens = decorar(d.track, { semente: 3, quantas: 30, tipos: [0, 1], faixas: [f] })
  assert.equal(pecasAtingidas(f, itens, footprint, 0.6).length, 0); assert.ok(itens.length >= 20)
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\./m.test(readFileSync(new URL('../src/gerar.mjs', import.meta.url), 'utf8')))
})
