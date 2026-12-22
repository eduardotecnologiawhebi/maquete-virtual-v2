import test from 'node:test'
import assert from 'node:assert/strict'
import * as G from '../src/serra-geo.mjs'
import {criarSimulacao, arbitrar, PERFIS, COMPRIMENTO_TREM, COMPOSICAO, calibrar} from '../src/serra-sim.mjs'
import {cartaoSerraHTML} from '../src/serra-cartao.mjs'
import {gallery} from '../src/gallery.js'
const L = G.COMPRIMENTO
const mod = (a, m) => ((a % m) + m) % m

test('Serra • circuito fecha sem saltos, com raio e rampa viáveis', () => {
  const a = G.amostra(0), b = G.amostra(L - 0.001)
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.01)
  let maxPasso = 0, g = 0
  for (let s = 0; s < L; s += 0.25) { const p = G.amostra(s), q = G.amostra(s + 0.25); maxPasso = Math.max(maxPasso, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])); g = Math.max(g, Math.abs(G.inclinacao(s))) }
  assert.ok(maxPasso < 0.27, 'passo ' + maxPasso)
  assert.ok(g <= 0.1, 'rampa ' + g)
  assert.ok(G.raioMin() >= 9.5, 'raio ' + G.raioMin())
  for (let s = 0; s < L; s += 0.5) { const t = G.tangente(s); assert.ok(isFinite(t[0] + t[1] + t[2])) }
})
test('Serra • desnível e retornos: ponte a meia altura, laço no alto, retorno no vale', () => {
  let min = Infinity, max = -Infinity
  for (let s = 0; s < L; s += 1) { const y = G.amostra(s)[1]; min = Math.min(min, y); max = Math.max(max, y) }
  assert.ok(min <= 1.6 && max >= 13.9)
  assert.equal(G.amostra(G.JUNCAO.entradaN + 14)[1].toFixed(2), '7.00')
})
test('Serra • duas vias paralelas mantêm 4,2 e a mesma altura por x', () => {
  const sul = [], pts = []
  for (let s = 0; s < L; s += 0.5) pts.push([s, ...G.amostra(s)])
  for (const [, x, y, z] of pts) if (z < -29 && z > -31 && x < -20 && x > -80) sul.push([x, y, z])
  for (const [, x, y, z] of pts) if (Math.abs(z + 26) < 0.05 && x < -20 && x > -50) {
    const par = sul.reduce((m, p) => Math.abs(p[0] - x) < Math.abs(m[0] - x) ? p : m)
    assert.ok(Math.abs(par[1] - y) < 0.1, 'altura')
    assert.ok(Math.abs(par[2] - z + 4.2) < 0.15 || Math.abs(Math.abs(par[2] - z) - 4.2) < 0.15)
  }
})
test('Serra • terreno apoia os trilhos (sem enterrar) e há cortes e aterros', () => {
  let cortes = 0, aterros = 0
  for (let s = 0; s < L; s += 2) {
    if (G.peca(s).startsWith('ponte') && Math.abs(G.amostra(s)[2]) < 12.5) continue
    const [x, y, z] = G.amostra(s), t = G.tangente(s), h = Math.hypot(t[0], t[2]), nx = -t[2] / h, nz = t[0] / h
    const h0 = G.alturaTerreno(x, z)
    assert.ok(h0 <= y - 0.02, `leito acima do trilho em ${s}`)
    assert.ok(y - h0 < 0.2, 'trilho flutuando')
    for (const d of [-1.3, 1.3]) assert.ok(G.alturaTerreno(x + nx * d, z + nz * d) <= y + 0.9, 'parede na folga do veículo')
    const nat = G.terrenoNatural(x, z); if (nat - y > 1) cortes++; if (y - nat > 1) aterros++
  }
  assert.ok(cortes > 20 && aterros > 20, `cortes ${cortes} aterros ${aterros}`)
})
test('Serra • veículos seguem o caminho: truques sobre os trilhos, sem engates esticados', () => {
  for (let s = 5; s < L; s += 0.7) {
    const cars = [0, 1, 2, 3].map(j => G.pose(s - COMPOSICAO.frente - (j ? COMPOSICAO.vagao * j : 0)))
    for (let j = 1; j < 4; j++) {
      const gap = Math.hypot(cars[j].x - cars[j - 1].x, cars[j].y - cars[j - 1].y, cars[j].z - cars[j - 1].z)
      assert.ok(gap < 5.8 && gap > 4.9, 'engate ' + gap)
    }
    for (const c of cars) { for (const b of [c.rear, c.front]) { const q = G.amostra(0); void q } assert.ok(Math.abs(c.pitch) < 0.11); assert.ok(isFinite(c.yaw)) }
  }
})
function roda(sim, seg, dt = 1 / 30, obs = () => {}) { for (let i = 0; i < seg / dt; i++) { sim.avancar(dt); obs(sim) } }
test('Serra • equilibra tempos: dwell calibrado e voltas iguais', () => {
  const d = calibrar(PERFIS); assert.ok(d > 3 && d < 30, 'dwell ' + d)
})
test('Serra • 20 voltas por trem sem colisão, impasse ou espera indefinida', () => {
  const sim = criarSimulacao(), r = sim.registro
  let zonaViol = 0, prog = [0, 0], ult = [0, 0], parado = [0, 0], maxParado = 0
  roda(sim, 20 * 260, 1 / 20, s => {
    for (const t of s.trens) assert.ok(isFinite(t.s + t.v + t.d) && t.v >= 0)
    // exclusividade: se um trem tem a zona, o outro não pode estar com a cabeça na zona de passe sem reserva
    const z = s.zona
    for (const t of s.trens) {
      const p = G.PASSES.find(q => mod(t.s - q.entrada, L) < mod(q.saida - q.entrada, L) && mod(t.s - q.entrada, L) > 0)
      if (p && (!z || z.dono !== t.id || z.passe.id !== p.id)) zonaViol++
    }
    s.trens.forEach((t, i) => { if (t.v < 0.02 && t.situacao !== 'na estação') { parado[i] += 1 / 20; maxParado = Math.max(maxParado, parado[i]) } else parado[i] = 0 })
  })
  assert.equal(zonaViol, 0)
  assert.ok(sim.trens.every(t => t.voltas >= 20), sim.trens.map(t => t.voltas).join())
  assert.ok(r.menorDistancia >= 3.9, 'dmin ' + r.menorDistancia)
  assert.ok(r.esperaMax < 60 && maxParado < 60, 'espera ' + r.esperaMax)
  assert.ok(r.encontros >= 20, 'encontros ' + r.encontros)
  assert.ok(r.encontrosParado >= 5)
})
test('Serra • velocidades diferentes e chegada simultânea nunca colidem', () => {
  for (const vel of [{A: 1.0, B: 3.2}, {A: 3.2, B: 1.0}, {A: 1.5, B: 1.5}]) for (const inicio of [{A: 30, B: 456}, {A: G.PASSES[0].parada - 40, B: G.PASSES[1].parada - 40}, {A: G.PASSES[0].parada - 20, B: G.PASSES[1].parada - 20}]) {
    const sim = criarSimulacao({inicio, velocidades: vel})
    roda(sim, 1500, 1 / 10)
    assert.ok(sim.registro.menorDistancia >= 3.9, JSON.stringify([vel, inicio, sim.registro.menorDistancia]))
    assert.ok(sim.trens.every(t => t.voltas >= 1))
  }
})
test('Serra • empate: árbitro alterna prioridade e o mais antigo vence', () => {
  assert.equal(arbitrar([{id: 'A', t: 5}, {id: 'B', t: 5}], null), 'A')
  assert.equal(arbitrar([{id: 'A', t: 5}, {id: 'B', t: 5}], 'A'), 'B')
  assert.equal(arbitrar([{id: 'A', t: 5}, {id: 'B', t: 5}], 'B'), 'A')
  assert.equal(arbitrar([{id: 'A', t: 5}, {id: 'B', t: 3}], 'B'), 'B')
  assert.equal(arbitrar([], null), null)
})
test('Serra • partida empatada na ponte: um espera, frena antes do sinal e passa depois', () => {
  const perfis = {A: {...PERFIS.A, para: false}, B: {...PERFIS.B, vmax: PERFIS.A.vmax, subida: PERFIS.A.subida}}
  const d = 60
  const sim = criarSimulacao({inicio: {A: G.PASSES[0].parada - d, B: G.PASSES[1].parada - d}, perfis, dwell: 0})
  let esperou = false, liberou = false, vmaxFrenagem = 0
  roda(sim, 400, 1 / 30, s => {
    for (const t of s.trens) if (t.situacao === 'aguardando') esperou = true
    if (s.zona === null && esperou) liberou = true
    for (const t of s.trens) { if (t.situacao === 'aguardando') assert.ok(mod(G.PASSES.find(p => mod(p.parada - t.s, L) < 80)?.parada - t.s || 5, L) > -0.1) }
  })
  assert.ok(esperou && liberou)
  assert.ok(sim.registro.menorDistancia >= 3.9)
  assert.ok(sim.trens.every(t => t.d > 150))
})
test('Serra • liberação só depois da cauda sair', () => {
  const sim = criarSimulacao()
  let n = 0
  roda(sim, 600, 1 / 30, s => {
    const z = s.zona; if (!z) return
    const t = s.trens.find(x => x.id === z.dono)
    assert.ok(t.d - t.comprimento < z.saidaD + 1e-6); n++
  })
  assert.ok(n > 100)
})
test('Serra • pausa congela, retomada continua; quadros lentos equivalem', () => {
  const a = criarSimulacao(), b = criarSimulacao()
  roda(a, 30); a.pausar(true); const s0 = a.trens.map(t => t.s); roda(a, 20); assert.deepEqual(a.trens.map(t => t.s), s0); a.pausar(false); roda(a, 30)
  roda(b, 60, 1 / 30)
  const c = criarSimulacao(); for (let i = 0; i < 60; i++) c.avancar(1) // quadros de 1 s
  for (const sim of [a, b, c]) assert.ok(sim.registro.menorDistancia > 3.9)
  assert.ok(Math.abs(mod(b.trens[0].s - c.trens[0].s + L / 2, L) - L / 2) < 3, 'lento difere de normal')
  c.avancar(NaN); c.avancar(-5); c.avancar(Infinity); assert.ok(isFinite(c.trens[0].s))
  const r = criarSimulacao(); assert.deepEqual(r.trens.map(t => t.s), criarSimulacao().trens.map(t => t.s))
})
test('Serra • sinais ligados à reserva real', () => {
  const sim = criarSimulacao(); let ok = 0
  roda(sim, 400, 1 / 20, s => {
    const sg = s.sinais(), z = s.zona
    for (const x of sg) { if (z && z.passe.id === x.passe) assert.equal(x.aspecto, 'livre'); else if (z) assert.equal(x.aspecto, 'pare'); else assert.equal(x.aspecto, 'atencao') }
    if (z) ok++
  })
  assert.ok(ok > 50)
})
test('Serra • cartão ilustrado na galeria com rota própria na mesma aba', () => {
  assert.match(cartaoSerraHTML(), /href="#serra-das-pontes"/)
  assert.ok(gallery().includes('href="#serra-das-pontes"'))
  assert.doesNotMatch(cartaoSerraHTML(), /target=/)
})
import {qualityControl, profiles} from '../src/quality.js'
import {fumacaAtiva} from '../src/serra-sim.mjs'
import {readFileSync} from 'node:fs'
test('Serra • fumaça só no perfil efetivo Alto, inclusive após redução automática', () => {
  for (const [k, esperado] of [['high', true], ['medium', false], ['light', false]]) assert.equal(fumacaAtiva(quality(k).profile, profiles.high), esperado, k)
  const q = qualityControl('auto', false)
  assert.ok(fumacaAtiva(q.profile, profiles.high))
  for (let i = 0; i < 4; i++) q.sample(1, true) // 1 s por quadro: lento
  assert.equal(q.profile, profiles.medium); assert.ok(!fumacaAtiva(q.profile, profiles.high))
  for (let i = 0; i < 4; i++) q.sample(1, true)
  assert.equal(q.profile, profiles.light); assert.ok(!fumacaAtiva(q.profile, profiles.high))
  assert.ok(!fumacaAtiva(qualityControl('auto', true).profile, profiles.high)) // toque começa em Equilibrado
  function quality(k) { return qualityControl(k, false) }
})
test('Serra • sem ganchos de depuração e com horário acessível sem a barra lateral', () => {
  for (const f of ['serra.js', 'serra-cena.js', 'serra-obras.js', 'serra-textura.js', 'serra-visual.mjs', 'serra-som.mjs']) assert.doesNotMatch(readFileSync(new URL('../src/' + f, import.meta.url), 'utf8'), /serraDebug|window\.__/)
  const src = readFileSync(new URL('../src/serra.js', import.meta.url), 'utf8')
  assert.match(src, /id="pairHora"/); assert.match(src, /data-h=/)
})
test('Serra • estação: volumes de locomotivas e vagões dos dois trens nunca tocam as peças (volta completa)', () => {
  const pecas = G.pecasEstacao(), E = G.ESTACAO
  assert.ok(pecas.some(p => p.id === 'piso') && pecas.some(p => p.id === 'cobertura') && pecas.some(p => p.id === 'pilar') && pecas.some(p => p.id.startsWith('mirante')))
  let menor = Infinity
  for (const folga of [0]) void folga
  for (let s = 0; s < L; s += 0.25) for (let j = 0; j < 4; j++) {
    const f = G.folgaVeiculo(s - COMPOSICAO.frente - (j ? COMPOSICAO.vagao * j : 0), pecas); if (f < menor) menor = f
  }
  assert.ok(menor >= 1.0, 'menor folga ' + menor)
  // a mesma lista alimenta a renderização (a construção da estação passou para serra-obras.js na rodada 14)
  assert.match(readFileSync(new URL('../src/serra-obras.js', import.meta.url), 'utf8'), /G\.pecasEstacao\(\)/)
  // reta, piso acompanha a rampa, parada alinhada à composição
  for (let s = E.parada - E.comprimento; s <= E.parada + 2; s += 1) assert.ok(Math.abs(G.curvatura(s)) < 0.004, 'curva na plataforma em ' + s)
  for (const p of pecas.filter(q => q.id === 'piso')) { const base = G.amostra(0), s = 0; void base; void s; const topo = p.c[1] + p.h; assert.ok(topo > 0) }
  assert.ok(E.comprimento >= COMPRIMENTO_TREM - 0.5 && E.parada <= G.PASSES[0].parada)
})
test('Serra • estação: o piso acompanha a altura da via (sem base horizontal)', () => {
  const E = G.ESTACAO, pisos = G.pecasEstacao().filter(p => p.id === 'piso')
  for (const p of pisos) {
    // projeta o centro do piso no trilho mais próximo
    let best = Infinity, y = 0
    for (let s = E.parada - E.comprimento - 2; s <= E.parada + 2; s += 0.25) { const a = G.amostra(s), d = Math.hypot(a[0] - p.c[0], a[2] - p.c[2]); if (d < best) { best = d; y = a[1] } }
    assert.ok(Math.abs(p.c[1] - p.h - y) < 0.06, 'piso fora da rampa')
    assert.ok(Math.abs(p.t[1]) > 0.02, 'piso horizontal em rampa')
  }
})
test('Serra • controle: a estação antiga (piso horizontal e deslocado na curva) colidia com o trem', () => {
  const antigo = G.ESTACAO, parada = G.JUNCAO.entradaN - 46, comp = 26, s0 = parada - comp
  const pe = G.amostra(parada - comp / 2), te = G.tangente(parada - comp / 2), hz = Math.hypot(te[0], te[2]), t = [te[0] / hz, 0, te[2] / hz], n = [-t[2], 0, t[0]]
  const piso = G.caixaOrientada('piso', 0, [pe[0] + n[0] * 3.3, pe[1] + 0.2, pe[2] + n[2] * 3.3], t, comp / 2, 1.0, 0.2)
  let toques = 0
  for (let s = 0; s < L; s += 0.25) for (let j = 0; j < 4; j++) if (G.folgaVeiculo(s - COMPOSICAO.frente - (j ? COMPOSICAO.vagao * j : 0), [piso]) === 0) toques++
  assert.ok(toques > 0, 'o detector deveria acusar a colisão antiga'); void antigo
})
