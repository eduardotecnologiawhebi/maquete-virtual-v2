import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { exemplos } from '../src/exemplos.mjs'
import { boards } from '../src/maps.js'
import { ensaiarMatriz, estadoDoExemplo, variantesDeMapa, reconstruir, simularVoltas, reproduzir, COMPOSICOES, PARES, LIMITACOES } from '../src/matriz.mjs'
import { criarVias, LARGURA_CORPO } from '../src/vias.mjs'

let relatorio
const matriz = () => (relatorio ||= ensaiarMatriz()) // 20 voltas, três exemplos, todos os mapas, todos os pares

test('Matriz completa: nenhuma falha, 20 voltas em cada caso aceito, folga física sempre acima do limite', { timeout: 900000 }, () => {
  const r = matriz()
  assert.deepEqual(r.falhas.map(f => `${f.id} ${f.etapa} ${f.exemplo} ${f.mapa}: ${f.detalhe}\n   ${f.receita.comando || JSON.stringify(f.receita)}`), [], 'falhas com receita para reproduzir')
  const sims = r.casos.filter(c => c.medida)
  assert.ok(sims.length >= 10, `simulações: ${sims.length}`)
  for (const c of sims) {
    assert.ok(c.medida.voltas.every(v => v >= 20), `${c.id}: ${c.medida.voltas}`)
    assert.ok(c.medida.folga > LARGURA_CORPO, `${c.id}: folga ${c.medida.folga}`)
    assert.equal(c.medida.juntosNoTrechoComum, 0)
    assert.ok(Number.isFinite(c.medida.porCategoria.juncao), `${c.id}: a junção precisa ter sido medida`)
  }
  assert.ok(r.resumo.folgaMinima > LARGURA_CORPO && r.resumo.voltasSimuladas >= 20 * 2 * sims.length)
  assert.ok(sims.some(c => c.medida.porCategoria.curva < Infinity), 'curvas medidas')
  // as três etapas de integração aparecem em todos os exemplos
  for (const nome of exemplos.map(e => e.nome)) for (const etapa of ['mapa', 'codigo', 'rio']) assert.ok(r.casos.some(c => c.exemplo === nome && c.etapa === etapa), `${nome}/${etapa}`)
  assert.ok(r.casos.some(c => c.etapa === 'validacao' && c.ok)); assert.equal(r.resumo.falhas, 0)
})

test('Composições mistas: código v8 de ida e volta em todos os mapas, mais a locomotiva sozinha no trânsito', () => {
  const r = matriz(), codigos = r.casos.filter(c => c.etapa === 'codigo')
  assert.ok(codigos.length >= 3 * 5 && codigos.every(c => c.ok && /^v8 · \d+ caracteres$/.test(c.detalhe)), codigos.filter(c => !c.ok).map(c => c.detalhe).join('; '))
  assert.ok(r.casos.some(c => c.etapa === 'transito' && c.composicao && c.composicao.some(k => k.length === 0)))
  assert.ok(r.casos.some(c => c.etapa === 'transito' && c.composicao && c.composicao.every(k => new Set(k).size > 1 || k.length <= 1)))
})

test('Mapas ampliados e reduzidos: reduz só quando cabe (e diz por que não), nunca força', () => {
  const r = matriz()
  const pulados = r.casos.filter(c => c.etapa === 'mapa' && c.pulado)
  assert.ok(pulados.length >= 3 && pulados.every(c => /^não cabe no mapa (Original|Ampliado): /.test(c.pulado)))
  const mapas = new Set(r.casos.filter(c => c.etapa === 'mapa' && !c.pulado).map(c => `${c.exemplo}|${c.mapa}`))
  assert.ok(mapas.has('Estação do interior|Original') && mapas.has('Estação do interior|Grande') && mapas.has('Pátio de cargas|Grande'))
  // o pátio é ampliado → maior mapa tem a mesma ponte, com a água maior
  for (const c of r.casos.filter(c => c.etapa === 'validacao')) assert.match(c.detalhe, /^manter\/mantido/)
})

test('variantesDeMapa e reconstruir: copias independentes, desvio preservado ao ampliar', () => {
  const a = estadoDoExemplo(1), b = estadoDoExemplo(1); a.items.pop(); assert.notEqual(a.items.length, b.items.length)
  const v = variantesDeMapa(b), grande = v.find(x => x.mapa === 'Grande')
  assert.equal(grande.estado.track.board.name, 'Grande'); assert.equal(grande.estado.items.length, b.items.length); assert.notEqual(grande.estado.items, b.items)
  assert.deepEqual(grande.estado.track.siding.range, b.track.siding.range); assert.equal(grande.estado.track.siding.index, b.track.siding.index)
  assert.match(v.find(x => x.mapa === 'Original').pulado, /não cabe no mapa Original/)
  assert.equal(reconstruir(b.track, boards[0]), null)
  assert.throws(() => estadoDoExemplo(9), RangeError); assert.throws(() => ensaiarMatriz({ voltas: 0 }), RangeError)
})

test('O ensaio enxerga a sobreposição: a margem padrão do despacho (6 m) toca os corpos na junção', () => {
  const p = estadoDoExemplo(1).track
  const inseguro = criarVias(p, 3, 3, { config: { margemParada: 6 } }) // `config` sobrepõe a margem segura, de propósito
  assert.ok(inseguro.ok)
  const s = simularVoltas(inseguro, { voltas: 6 })
  assert.ok(s.folga <= LARGURA_CORPO, `folga ${s.folga}`); assert.equal(s.onde.categoria, 'juncao')
  const seguro = simularVoltas(criarVias(p, 3, 3), { voltas: 6 })
  assert.ok(seguro.folga > LARGURA_CORPO)
})

test('Receitas: reproduzir(receita) devolve o mesmo resultado que a matriz', () => {
  const caso = matriz().casos.filter(c => c.medida).at(-1)
  assert.match(caso.receita.comando, /reproduzir\(\{.*"composicaoA".*\}\)/)
  const r = reproduzir({ ...caso.receita, comando: undefined })
  assert.equal(r.vias, true); assert.ok(Math.abs(r.folga - caso.medida.folga) < 1e-9); assert.deepEqual(r.voltas, caso.medida.voltas)
  const recusado = matriz().casos.find(c => c.etapa === 'transito' && c.pulado && /recusado/.test(c.pulado))
  assert.ok(recusado); assert.equal(reproduzir({ ...recusado.receita, comando: undefined }).vias, false)
})

test('Pares e limitações documentados; sem DOM', () => {
  assert.ok(PARES.length >= 5 && PARES.every(([a, b]) => COMPOSICOES[a] && COMPOSICOES[b])); assert.ok(LIMITACOES.length >= 3)
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\./m.test(readFileSync(new URL('../src/matriz.mjs', import.meta.url), 'utf8')))
})
