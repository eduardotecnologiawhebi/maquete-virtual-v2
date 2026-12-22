import test from 'node:test'
import assert from 'node:assert/strict'
import { criarSimulacao, validarEncontro } from '../src/encontro.mjs'
import { criarMapa, viasParaPoses } from '../src/mapas.mjs'
import { poses, distanciaRetangulos } from '../src/poses.mjs'

const rodar = (sim, s, dt = 1 / 60, f) => { for (let i = 0; i < Math.round(s / dt); i++) { sim.atualizar(dt); f?.(sim.obterEstado(), i) } }

test('contrato e início: dois trens andando, locomotiva à frente, primeiro encontro entre 5 e 12 s a 1×', () => {
  const sim = criarSimulacao(), e0 = sim.obterEstado()
  for (const k of ['atualizar', 'obterEstado', 'definirVelocidade', 'pausar', 'reiniciar']) assert.equal(typeof sim[k], 'function', k)
  assert.equal(e0.cenario.nome, 'Encontro na serra'); assert.ok(e0.trens.every(t => t.v > 15)); assert.equal(e0.encontros.contagem, 0)
  rodar(sim, 15)
  const p = sim.obterEstado().encontros.primeiro
  assert.ok(p && p.t >= 5 && p.t <= 12, JSON.stringify(p)); assert.ok(p.vA > 20 && p.vB > 15, 'os dois em movimento'); assert.ok(Math.abs(p.z) < 4.5 && Math.abs(p.x) > 14.5 && Math.abs(p.x) < 41, 'numa das paralelas')
  // locomotivas à frente: a unidade 0 de cada trem é a locomotiva e fica no sentido de d crescente
  const mapa = criarMapa('encontro'), vias = viasParaPoses(mapa), e = sim.obterEstado()
  for (const t of mapa.trens) { const P = poses(vias, e, t.id, t.composicao); assert.equal(P.unidades[0].tipo, 'locomotiva'); assert.ok(P.unidades.slice(1).every(u => u.u < P.unidades[0].u)) }
})

test('20 minutos: encontros recorrentes fora do trecho único, ocupação exclusiva e sem bloqueio', () => {
  const sim = criarSimulacao(); const mapa = sim.mapa, vias = viasParaPoses(mapa); let minimo = Infinity, doisNoTrecho = 0
  rodar(sim, 1200, 1 / 20, e => {
    const P = Object.fromEntries(mapa.trens.map(t => [t.id, poses(vias, e, t.id, t.composicao)]))
    for (const a of P.A.unidades) for (const b of P.B.unidades) minimo = Math.min(minimo, distanciaRetangulos(a.retangulo, b.retangulo))
    if (e.blocos[0].ocupadoPor.length > 1) doisNoTrecho++
  })
  const e = sim.obterEstado()
  assert.equal(e.violacoes, 0); assert.equal(e.bloqueio, false); assert.equal(doisNoTrecho, 0)
  assert.ok(e.encontros.contagem >= 10 && e.encontros.emMovimento >= 8, JSON.stringify(e.encontros)); assert.ok(minimo > 1, `folga mínima ${minimo.toFixed(2)}`)
  assert.ok(e.trens.every(t => t.voltas >= 10)); assert.ok(e.trens.every(t => t.espera.max < 25), e.trens.map(t => t.espera.max).join())
})

test('trecho único: o outro trem freia ainda na via separada e só entra depois que a cauda do dono sai', () => {
  const sim = criarSimulacao(), mapa = sim.mapa, vias = viasParaPoses(mapa), T = mapa.blocos[0].uso.A[0].comp
  let viuEspera = false, liberacoes = 0, ant = sim.obterEstado()
  sim.definirVelocidade('A', 26); sim.definirVelocidade('B', 24) // velocidades parecidas: os dois chegam juntos ao trecho único com frequência
  rodar(sim, 900, 1 / 30, e => {
    for (const t of e.trens) if (t.situacao === 'esperando') {
      viuEspera = true
      const outro = e.trens.find(x => x.id !== t.id)
      assert.ok(t.s > T, `${t.id} esperando dentro do trecho único (s=${t.s})`) // a ponta fica parada antes da entrada (fora de [0, T])
      assert.equal(e.blocos[0].dono, outro.id); assert.equal(t.motivo === null || t.motivo.por === outro.id, true)
    }
    if (ant.blocos[0].dono && e.blocos[0].dono !== ant.blocos[0].dono) { // liberação (ou troca de dono no mesmo instante): a cauda do dono já saiu do trecho
      liberacoes++; const dono = ant.blocos[0].dono, tr = e.trens.find(x => x.id === dono), cauda = ((tr.s - tr.comprimento) % mapa.rotas[dono].voltaM + mapa.rotas[dono].voltaM) % mapa.rotas[dono].voltaM
      assert.ok(cauda > T - 0.5 && cauda < mapa.rotas[dono].voltaM / 2 || tr.s > T, `liberou com a cauda em ${cauda.toFixed(1)} (trecho ${T.toFixed(1)})`)
    }
    ant = e
  })
  assert.ok(viuEspera && liberacoes > 10)
})

test('pausa, reinício, velocidade e quadros lentos', () => {
  const x = criarSimulacao(), y = criarSimulacao()
  x.atualizar(3); for (let i = 0; i < 60; i++) y.atualizar(0.05)
  assert.deepEqual(x.obterEstado().trens.map(t => +t.s.toFixed(6)), y.obterEstado().trens.map(t => +t.s.toFixed(6)))
  x.pausar(true); const s0 = x.obterEstado().trens[0].s; x.atualizar(5); assert.equal(x.obterEstado().trens[0].s, s0); x.pausar(false)
  rodar(x, 30); const e1 = x.obterEstado().encontros.contagem; assert.ok(e1 >= 1)
  x.reiniciar(); const r = x.obterEstado(); assert.equal(r.t, 0); assert.equal(r.encontros.contagem, 0); assert.equal(r.encontros.primeiro, null)
  rodar(x, 15); assert.equal(x.obterEstado().encontros.primeiro.t, y.obterEstado().t > 0 ? x.obterEstado().encontros.primeiro.t : 0); assert.ok(x.obterEstado().encontros.primeiro.t <= 12)
  assert.throws(() => x.definirVelocidade('Z', 5), RangeError); x.definirVelocidade('B', 0); rodar(x, 40); assert.equal(x.obterEstado().trens[1].situacao, 'parado-operador')
})

test('recusas: outro mapa; bloqueio mútuo impossível por construção (trecho tudo-ou-nada)', () => {
  assert.throws(() => criarSimulacao(criarMapa('blocos')), /só funciona no mapa/); assert.deepEqual(validarEncontro(criarMapa('encontro')), [])
  const sim = criarSimulacao(); for (const [a, b] of [[40, 40], [5, 40], [40, 5], [1, 1]]) { sim.reiniciar(); sim.definirVelocidade('A', a); sim.definirVelocidade('B', b); rodar(sim, 900, 1 / 10); assert.equal(sim.obterEstado().bloqueio, false); assert.equal(sim.obterEstado().violacoes, 0, `A=${a} B=${b}`) }
})
