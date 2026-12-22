import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as despacho from '../src/despacho.mjs'
import * as patio from '../src/patio.mjs'
import * as composicao from '../src/composicao.mjs'
import { rotasDemo } from '../src/rotas.mjs'
import { ensaiarVoltas, ensaiarParadas, ensaiarCenario, ensaiarMatriz, montarEstado, observar, pontosDoTrem, relatorio, COMPOSICOES_PADRAO, LIMITACOES, LARGURA_CORPO } from '../src/ensaio.mjs'

const api = { despacho, patio, composicao, demo: rotasDemo() }
const SEGURO = { margemParada: 15 } // margem recomendada (m); veja o PRONTO.md

test('As rotas reais entram no despacho: volta e aproximação em metros vêm das rotas, comprimento vem das composições', () => {
  const e = montarEstado(api, { config: SEGURO })
  const [N, S] = api.demo.rotas
  assert.equal(e.trens[0].volta, N.comprimentoM); assert.equal(e.trens[1].volta, S.comprimentoM)
  assert.equal(e.trens[0].aproximacao, N.aproximacaoM); assert.equal(e.trens[1].aproximacao, S.aproximacaoM)
  assert.notEqual(e.trens[0].volta, e.trens[1].volta)
  assert.ok(Math.abs(e.trens[0].comprimento - composicao.validarComposicao(COMPOSICOES_PADRAO.A).comprimentoM) < 1e-9)
  assert.ok(Math.abs(e.trens[1].comprimento - (15.54 + 5 * 16.89)) < 1e-9)
  assert.equal(e.trecho, 150); assert.equal(e.config.margemParada, 15)
  assert.throws(() => montarEstado(api, { composicaoA: ['trem'] }), RangeError)
})

test('Medição geométrica: pontos do corpo seguem a rota e detectam ocupação e sobreposição', () => {
  const [N] = api.demo.rotas
  const tr = { s: N.aproximacaoM + 30, comprimento: 60 }
  const p = pontosDoTrem(N, tr)
  assert.equal(p.length, 41)
  assert.ok(Math.abs(p[0][0] - (-25 + 10)) < 1e-6 && Math.abs(p[0][1]) < 1e-6) // frente a 10 unidades da entrada (30 m)
  assert.ok(Math.abs(p.at(-1)[0] - (-25 - 10)) < 1e-6 || p.at(-1)[1] !== 0) // cauda antes da entrada, fora do eixo (arco)
  // estado construído à mão com os dois trens dentro: a observação acusa
  const e = montarEstado(api, { config: SEGURO }), ruim = structuredClone(e)
  ruim.trens[0].s = ruim.trens[0].aproximacao + 40; ruim.trens[1].s = ruim.trens[1].aproximacao + 40
  const o = observar(api, ruim)
  assert.ok(o.dois && o.folga < 1e-6)
  assert.ok(!observar(api, e).dois)
})

test('20 voltas, margem segura (15 m): ambos completam, nunca dois no trecho, sem alertas e sem sobreposição', () => {
  const r = ensaiarVoltas(api, { voltas: 20, config: SEGURO })
  assert.equal(r.ok, true, relatorio(r)); assert.deepEqual(r.falhas, [])
  assert.ok(r.voltas.A >= 20 && r.voltas.B >= 20 && r.completou)
  assert.ok(r.passagens.A >= 19 && r.passagens.B >= 19)
  assert.ok(r.folgaMin >= 2.2, `folga mínima ${r.folgaMin} (distância entre trilhos 2,2)`)
  assert.deepEqual(r.voltaM, { A: api.demo.rotas[0].comprimentoM, B: api.demo.rotas[1].comprimentoM })
  assert.ok(r.tempoS > 1000 && r.tempoS < 3000)
  assert.ok(r.espera.A > 0) // o trem rápido espera pelo cargueiro lento
  assert.deepEqual(ensaiarVoltas(api, { voltas: 3, config: SEGURO }), ensaiarVoltas(api, { voltas: 3, config: SEGURO })) // determinístico
})

test('ACHADO: com a margem de parada padrão (6 m) os corpos se sobrepõem na junção, mesmo sem nunca haver dois no trecho', () => {
  const r = ensaiarVoltas(api, { voltas: 20 })
  assert.equal(r.ok, false)
  const tipos = r.falhas.map(f => f.tipo)
  assert.ok(tipos.includes('sobreposicao'))
  assert.ok(!tipos.includes('dois-no-trecho') && !tipos.includes('alerta') && !tipos.includes('voltas'), tipos.join()) // a reserva do despacho está correta
  const f = r.falhas.find(x => x.tipo === 'sobreposicao')
  assert.ok(f.folga < LARGURA_CORPO && f.folga > 0.3 && f.t > 0, JSON.stringify(f))
  assert.ok(r.folgaMin < 0.6)
  assert.ok(r.completou) // ainda completa as 20 voltas
})

test('Parada e retomada: os dois avançam depois de cada retomada (parando fora e dentro do trecho)', () => {
  for (const dentro of [false, true]) {
    const r = ensaiarParadas(api, { config: SEGURO, dentroDoTrecho: dentro })
    assert.equal(r.ok, true, relatorio(r))
    const parado = r.etapas[0]
    assert.equal(parado.v.A, 0); assert.equal(parado.dentroDoTrecho, dentro)
    if (dentro) { assert.equal(parado.dono, 'A'); assert.equal(parado.situacaoB, 'na-fila'); assert.equal(parado.motivoB, 'passagem-ocupada'); assert.equal(parado.v.B, 0) }
    for (const e of r.etapas.filter(x => x.percorridoM !== undefined)) assert.ok(e.percorridoM > 300, `${e.etapa}: ${e.percorridoM} m`)
    assert.equal(r.etapas.length, 5)
  }
})

test('ACHADO: as mesmas paradas com a margem padrão também registram a sobreposição, e os trens continuam avançando', () => {
  const r = ensaiarParadas(api, {})
  assert.equal(r.ok, false)
  assert.ok(r.falhas.some(f => f.tipo === 'sobreposicao'))
  assert.ok(!r.falhas.some(f => f.tipo === 'sem-progresso' || f.tipo === 'dois-no-trecho' || f.tipo === 'alerta'))
})

test('Cenários de patio.mjs sobre as rotas reais: dois passam e o do cargueiro de 30 vagões é recusado (rota sul curta)', () => {
  const por = id => patio.cenarios.find(c => c.id === id)
  for (const id of ['passageiros-rapido', 'chegada-simultanea']) {
    const r = ensaiarCenario(api, por(id), { config: SEGURO })
    assert.equal(r.ok, true, relatorio(r)); assert.ok(r.folgaMin >= 1.5)
  }
  const ruim = ensaiarCenario(api, por('cargueiro-parado-na-ponte'), { config: SEGURO })
  assert.equal(ruim.ok, false); assert.equal(ruim.falhas[0].tipo, 'inicio-recusado')
  assert.match(ruim.falhas[0].detalhe, /volta curta demais/)
  assert.ok(ruim.falhas[0].comprimentosM[1] > 500 && ruim.falhas[0].voltasM[1] < 500)
  // com o cargueiro de 15 vagões (269 m) o cenário roda (acima de ~17 vagões a rota sul de 488 m já não comporta trem + trecho + 2 margens de 15 m): o outro espera e depois passa
  const curto = structuredClone(por('cargueiro-parado-na-ponte')); curto.inicio.trens[1].comprimento = 15.54 + 15 * 16.89
  const r2 = ensaiarCenario(api, curto, { config: SEGURO })
  assert.equal(r2.ok, true, relatorio(r2)); assert.ok(r2.passagens[0] >= 1 && r2.passagens[1] >= 1)
  // margem padrão: sobreposição já no primeiro cenário
  assert.ok(ensaiarCenario(api, por('passageiros-rapido')).falhas.some(f => f.tipo === 'sobreposicao'))
})

test('Os cenários originais de patio.mjs ainda passam nas suas próprias verificações com o despacho da raiz', () => {
  for (const c of patio.cenarios) for (const v of patio.verificar(c, despacho)) assert.ok(v.ok, `${c.id}: ${v.regra} — ${v.detalhe}`)
})

test('Matriz de 36 combinações de 0 a 5 vagões: todas passam com 15 m e todas acusam a sobreposição com 6 m', () => {
  const seguro = ensaiarMatriz(api, { voltas: 3, config: SEGURO })
  assert.equal(seguro.resultados.length, 36); assert.deepEqual(seguro.falharam, [])
  assert.ok(seguro.resultados.every(r => r.folgaMin >= 2.2))
  const padrao = ensaiarMatriz(api, { voltas: 3 })
  assert.equal(padrao.falharam.length, 36)
  assert.ok(padrao.falharam.every(r => r.falhas.length === 1 && r.falhas[0] === 'sobreposicao'))
})

test('Limitações documentadas e módulo livre de globais do Node', () => {
  assert.equal(LIMITACOES.length, 5); assert.ok(LIMITACOES.every(l => l.length > 40))
  assert.ok(!/\bprocess\b|import\.meta|^await |^import /m.test(readFileSync(new URL('../src/ensaio.mjs', import.meta.url), 'utf8')))
  assert.equal(relatorio({ ok: true, caso: 'x', falhas: [] }), '✔ x')
})
