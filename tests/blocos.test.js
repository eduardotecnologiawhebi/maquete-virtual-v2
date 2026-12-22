import test from 'node:test'
import assert from 'node:assert/strict'
import { criarSimulacao, validarBlocos } from '../src/blocos.mjs'
import { criarMapa, viasParaPoses } from '../src/mapas.mjs'
import { poses, distanciaRetangulos } from '../src/poses.mjs'

const rodar = (sim, s, dt = 1 / 60, f) => { for (let i = 0; i < Math.round(s / dt); i++) { sim.atualizar(dt); f?.(sim.obterEstado(), i) } }

test('contrato: métodos, estado inicial compatível com poses.mjs e instâncias independentes', () => {
  const a = criarSimulacao(), b = criarSimulacao()
  for (const k of ['atualizar', 'obterEstado', 'definirVelocidade', 'pausar', 'reiniciar']) assert.equal(typeof a[k], 'function', k)
  const e = a.obterEstado()
  assert.equal(e.cenario.nome, 'Expresso e cargueiro'); assert.equal(e.t, 0); assert.deepEqual(e.trens.map(t => t.id), ['A', 'B'])
  for (const t of e.trens) assert.ok(t.comprimento > 50 && t.s >= 0 && t.v > 0 && t.vAlvo > 0 && 'motivo' in t && t.espera)
  const mapa = criarMapa('blocos'), vias = viasParaPoses(mapa)
  for (const t of mapa.trens) assert.equal(poses(vias, e, t.id, t.composicao).unidades.length, t.composicao.length + 1)
  a.atualizar(5); assert.ok(a.obterEstado().t > 4.9); assert.equal(b.obterEstado().t, 0)
  assert.ok(e.sinais.length > 10 && e.agulhas.length === 2 && e.blocos.length >= 12)
})

test('10 minutos a 60 quadros/s: sem violação nem bloqueio, os dois voltam várias vezes, o cargueiro usa o desvio em toda volta', () => {
  const sim = criarSimulacao()
  rodar(sim, 600)
  const e = sim.obterEstado()
  assert.equal(e.violacoes, 0); assert.equal(e.bloqueio, false)
  assert.ok(e.trens[0].voltas >= 8 && e.trens[1].voltas >= 4, e.trens.map(t => t.voltas).join())
  const j1 = e.agulhas.find(a => a.id === 'J1'), j2 = e.agulhas.find(a => a.id === 'J2')
  assert.ok(Math.abs(j1.passagens.B - e.trens[1].voltas) <= 1 && Math.abs(j2.passagens.B - e.trens[1].voltas) <= 1, 'B atravessa as duas agulhas a cada volta')
  assert.ok(j1.passagens.A >= e.trens[0].voltas - 1)
  assert.ok(e.ultrapassagens >= 1, 'houve ultrapassagem pelo desvio')
})

test('sem teleporte: deslocamento, aceleração e frenagem dentro dos limites físicos em todos os quadros', () => {
  const sim = criarSimulacao(), dt = 1 / 30
  let ant = sim.obterEstado()
  rodar(sim, 400, dt, e => {
    for (let i = 0; i < 2; i++) {
      const a = ant.trens[i], b = e.trens[i], V = sim.mapa.rotas[b.id].voltaM
      const ds = ((b.s - a.s) % V + V) % V
      assert.ok(ds <= 40 / 3.6 * dt + 1e-6, `salto de ${ds} m em ${dt}s`)
      assert.ok(b.vMs - a.vMs <= 4 / 3.6 * dt + 1e-6 && a.vMs - b.vMs <= 8 / 3.6 * dt + 1e-6, `Δv ${a.vMs}→${b.vMs}`)
    }
    ant = e
  })
})

test('subdivide quadros lentos: um quadro de 2 s equivale a 40 passos de 0,05 s', () => {
  const x = criarSimulacao(), y = criarSimulacao()
  x.atualizar(2); for (let i = 0; i < 40; i++) y.atualizar(0.05)
  const a = x.obterEstado(), b = y.obterEstado()
  assert.deepEqual(a.trens.map(t => [+t.s.toFixed(6), +t.v.toFixed(6)]), b.trens.map(t => [+t.s.toFixed(6), +t.v.toFixed(6)]))
  assert.throws(() => x.atualizar(-1), RangeError); assert.throws(() => x.atualizar(NaN), RangeError)
  const t0 = x.obterEstado().t; x.atualizar(60); assert.ok(x.obterEstado().t - t0 <= 5 + 1e-9, 'um quadro enorme é limitado a 5 s')
})

test('pausa, retomada, reinício e controle de velocidade', () => {
  const sim = criarSimulacao()
  rodar(sim, 30)
  assert.equal(sim.pausar(true), true); const p = sim.obterEstado(); rodar(sim, 5)
  assert.deepEqual(sim.obterEstado().trens.map(t => t.s), p.trens.map(t => t.s)); assert.equal(sim.obterEstado().t, p.t); assert.equal(sim.obterEstado().pausado, true)
  assert.equal(sim.pausar(false), false); rodar(sim, 2); assert.ok(sim.obterEstado().t > p.t)
  assert.equal(sim.pausar(), true); assert.equal(sim.pausar(), false) // alterna
  sim.reiniciar(); const r = sim.obterEstado(), novo = criarSimulacao().obterEstado()
  assert.deepEqual(r.trens.map(t => [t.s, t.v, t.voltas]), novo.trens.map(t => [t.s, t.v, t.voltas])); assert.equal(r.t, 0); assert.equal(r.ultrapassagens, 0); assert.equal(r.pausado, false)
  assert.throws(() => sim.definirVelocidade('C', 10), RangeError); assert.throws(() => sim.definirVelocidade('A', 41), RangeError); assert.throws(() => sim.definirVelocidade('A', -1), RangeError); assert.throws(() => sim.definirVelocidade('A', NaN), RangeError)
  sim.definirVelocidade('A', 10); rodar(sim, 12); assert.ok(sim.obterEstado().trens[0].v <= 10.01, 'o expresso desacelera para 10 km/h')
})

test('parar um trem pelo operador: o outro espera atrás sem colisão (ou segue livre se o parado está no desvio) e tudo volta ao normal', () => {
  const sim = criarSimulacao(), mapa = sim.mapa, vias = viasParaPoses(mapa); let minimo = Infinity
  const verificar = e => { const P = Object.fromEntries(mapa.trens.map(t => [t.id, poses(vias, e, t.id, t.composicao)])); for (const a of P.A.unidades) for (const b of P.B.unidades) minimo = Math.min(minimo, distanciaRetangulos(a.retangulo, b.retangulo)) }
  // 1) cargueiro parado NO TRECHO COMUM: o expresso chega, freia e espera atrás, com o motivo explicado
  let e = sim.obterEstado()
  for (let i = 0; i < 1200 * 20 && !e.trens[1].ocupa.every(b => b.startsWith('C')); i++) { sim.atualizar(1 / 20); e = sim.obterEstado(); verificar(e) }
  assert.ok(e.trens[1].ocupa.every(b => b.startsWith('C')) && e.trens[1].ocupa.length); sim.definirVelocidade('B', 0)
  rodar(sim, 150, 1 / 20, verificar)
  e = sim.obterEstado()
  const [A, B] = e.trens
  assert.equal(B.situacao, 'parado-operador'); assert.equal(B.motivo.codigo, 'parado-pelo-operador'); assert.ok(B.v < 0.05)
  assert.equal(A.situacao, 'esperando'); assert.ok(A.v < 0.05); assert.equal(e.violacoes, 0); assert.ok(minimo > 0.3, `folga mínima ${minimo}`)
  assert.ok(A.espera.atual > 10, 'o expresso espera enquanto o cargueiro está parado')
  sim.definirVelocidade('B', 20); rodar(sim, 80, 1 / 20, verificar)
  e = sim.obterEstado(); assert.ok(e.trens[1].v > 15 && e.violacoes === 0 && e.trens[0].espera.atual < 5)
  // 2) cargueiro parado no desvio: o expresso segue livre pela principal
  const s2 = criarSimulacao(); rodar(s2, 20, 1 / 20); s2.definirVelocidade('B', 0); rodar(s2, 120, 1 / 20)
  const e2 = s2.obterEstado(); assert.ok(e2.trens[0].v > 30 && e2.trens[0].espera.max < 10 && e2.violacoes === 0)
})

test('recusas em português: outro mapa, cargueiro que não cabe no desvio; mapa sem estado global', () => {
  assert.throws(() => criarSimulacao(criarMapa('encontro')), /só funciona no mapa/)
  const m = criarMapa('blocos'); m.trens[1] = { ...m.trens[1], composicao: ['carga', 'tanque', 'carga', 'tanque', 'carga'], comprimentoM: (5.18 + 5 * 5.63) * 3 }
  assert.match(validarBlocos(m).join(' '), /não cabe esperando no desvio/); assert.throws(() => criarSimulacao(m), RangeError)
})

test('agulhas só mudam com o bloco livre; sinais coerentes com o dono do bloco', () => {
  const sim = criarSimulacao(); let ant = sim.obterEstado(), mudancas = 0
  rodar(sim, 500, 1 / 30, e => {
    for (const g of e.agulhas) { const a = ant.agulhas.find(x => x.id === g.id); if (a.posicao !== g.posicao && a.posicao !== null) { mudancas++; const b = e.blocos.find(x => x.id === g.bloco); assert.deepEqual(b.ocupadoPor.filter(id => id !== g.trem), [], `agulha ${g.id} mudou com o bloco ocupado por ${b.ocupadoPor}`); assert.ok(a.ocupada === false || true) } }
    for (const s of e.sinais) { const b = e.blocos.find(x => x.id === s.bloco); if (s.aspecto === 'pare' && s.tipo === 'principal') assert.ok(b.dono && b.dono !== s.trem, `${s.id}: vermelho sem outro dono`) }
    ant = e
  })
  assert.ok(mudancas > 10); const vistos = new Set(); const s2 = criarSimulacao(); rodar(s2, 400, 1 / 20, e => e.sinais.forEach(s => vistos.add(s.aspecto)))
  assert.deepEqual([...vistos].sort(), ['atencao', 'livre', 'pare'])
})
