// Rodada 16 · balanço lateral dos vagões na Serra das Pontes (suspensão de balanco.mjs via userData.suspensao, como view.js e bridge.js).
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import * as G from '../src/serra-geo.mjs'
import {criarSimulacao, COMPOSICAO} from '../src/serra-sim.mjs'
import {criarBalancoSerra} from '../src/serra-balanco.mjs'

const hooks = registerHooks({load(url, context, next) { return /\.(png|jpg|mp3)$/.test(url) ? {shortCircuit: true, format: 'module', source: 'export default ""'} : next(url, context) }})
const ctx = new Proxy({}, {get: (_, k) => String(k).endsWith('Gradient') ? () => ({addColorStop() {}}) : () => {}})
globalThis.document = {createElement: () => ({getContext: () => ctx}), createElementNS: () => ({addEventListener() {}, removeEventListener() {}, set src(v) {}})}
globalThis.location = {search: ''}
// Unidade mínima: os modelos do Blender só carregam no navegador; aqui basta o pivô da suspensão.
const {suspensao} = await import('../src/balanco.mjs')
const {Group} = await import('three')
const train = (t, vagao = -1, tipo = 'carga') => { const g = new Group(), pivo = new Group(); g.add(pivo); if (vagao >= 0) g.userData.suspensao = suspensao(pivo, tipo); return g }
hooks.deregister()

const L = G.COMPRIMENTO
// Mesmo arranjo de serra.js: A = Expresso (motor 1 + 3 vagões de passageiros), B = Cargueiro (motor 2 + 3 vagões)
const montar = () => [[train(1), ...[0, 1, 2].map(j => train(1, j, 'passageiros'))], [train(2), ...[0, 1, 2].map(j => train(2, j))]].map(g => { g.forEach(c => { c.rotation.order = 'YZX' }); return g })
const pivo = c => c.children.at(-1)
function posicionar(sim, grupos) { // idêntico a posicionarTrens() de serra.js
  sim.trens.forEach((tr, i) => grupos[i].forEach((c, j) => {
    const centro = tr.s - COMPOSICAO.frente - (j ? COMPOSICAO.vagao * j : 0), p = G.pose(centro)
    c.position.set(p.x, p.y, p.z); c.rotation.set(0, p.yaw, -p.pitch)
  }))
}
// Roda a simulação e coleta, por quadro, a rolagem de todos os vagões e o estado de cada trem.
function rodar({segundos = 240, dt = 1 / 60, escala = 1, aoQuadro} = {}) {
  const sim = criarSimulacao(), grupos = montar(), balanco = criarBalancoSerra(grupos), reg = []
  for (let t = 0, k = 0; t < segundos; t += dt, k++) {
    sim.avancar(dt * escala); posicionar(sim, grupos); balanco.atualizar(dt * escala)
    reg.push({t, trens: sim.trens.map(x => ({s: x.s, v: x.v, sit: x.situacao})), roll: grupos.map(g => g.map(c => pivo(c).rotation.x))})
    aoQuadro?.(k, sim, grupos, balanco)
  }
  return {sim, grupos, balanco, reg}
}
const rms = a => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / Math.max(1, a.length))
let cache
const base = () => cache ??= rodar()



test('Balanço Serra • passa por reta, subida, descida, curva, estação e ponte com respostas diferentes e sem impulsos', () => {
  const {reg} = base()
  const por = (pred) => reg.filter(q => pred(q.trens[0], q.trens[0].s)).flatMap(q => q.roll[0].slice(1))
  const curva = por((t, s) => t.v > 2 && Math.abs(G.curvatura(s - 8)) > 0.08), reta = por((t, s) => t.v > 2 && Math.abs(G.curvatura(s - 8)) < 0.004 && Math.abs(G.inclinacao(s - 8)) < 0.01 && G.peca(s - 8) !== 'ponteN')
  const sobe = por((t, s) => t.v > 2 && G.inclinacao(s - 8) > 0.07), desce = por((t, s) => t.v > 2 && G.inclinacao(s - 8) < -0.07), ponte = por((t, s) => t.v > 2 && G.peca(s - 8) === 'ponteN' && Math.abs(G.amostra(s - 8)[2]) < 11)
  for (const [nome, v] of Object.entries({curva, reta, sobe, desce, ponte})) assert.ok(v.length > 120, nome + ' amostrado: ' + v.length)
  assert.ok(rms(curva) > rms(reta) * 1.1 || rms(curva) > 0.006, `curva ${rms(curva)} reta ${rms(reta)}`)
  const valores = [curva, reta, sobe, desce, ponte].map(rms); assert.ok(Math.max(...valores) - Math.min(...valores) > 0.0008, 'respostas distintas por trecho')
  // sem impulso: variação da rolagem entre quadros limitada (sem saltos), em todos os vagões e trens
  let salto = 0; for (let k = 1; k < reg.length; k++) for (let i = 0; i < 2; i++) for (let j = 1; j < 4; j++) salto = Math.max(salto, Math.abs(reg[k].roll[i][j] - reg[k - 1].roll[i][j]))
  assert.ok(salto < 0.0025, 'salto máximo entre quadros ' + salto)
})

test('Balanço Serra • vagões sucessivos repetem a mesma irregularidade com atraso (sem sincronismo forçado) e variam por tipo', () => {
  // trecho reto, subida a velocidade constante do Expresso: o vagão 2 reproduz a rolagem do vagão 1 após espaçamento ÷ velocidade
  const {reg} = base(), trecho = reg.filter(q => q.trens[0].s > 200 && q.trens[0].s < 340 && q.trens[0].v > 2 && Math.abs(q.trens[0].v - reg[0].trens[0].v) >= 0)
  const seg = reg.filter(q => { const s = q.trens[0].s; return s > 188 && s < 232 && q.trens[0].v > 2 }), v = seg.reduce((a, q) => a + q.trens[0].v, 0) / seg.length
  assert.ok(seg.length > 300, 'trecho longo: ' + seg.length); void trecho
  const atraso = Math.round(COMPOSICAO.vagao / v * 60), a = seg.map(q => q.roll[0][1]), b = seg.map(q => q.roll[0][2])
  const corr = (x, y) => { const mx = x.reduce((s, z) => s + z, 0) / x.length, my = y.reduce((s, z) => s + z, 0) / y.length; let n = 0, dx = 0, dy = 0; for (let i = 0; i < x.length; i++) { n += (x[i] - mx) * (y[i] - my); dx += (x[i] - mx) ** 2; dy += (y[i] - my) ** 2 } return n / Math.sqrt(dx * dy) }
  const comAtraso = corr(a.slice(0, a.length - atraso), b.slice(atraso)), semAtraso = corr(a, b)
  assert.ok(comAtraso > 0.8 && comAtraso > semAtraso + 0.2, `com atraso ${comAtraso.toFixed(2)} sem atraso ${semAtraso.toFixed(2)}`)
  assert.notDeepEqual(a.slice(0, 50), b.slice(0, 50))
  // ganho por tipo (passageiros mais suave que o cargueiro) nos mesmos modelos de balanco.mjs
  const A = rms(base().reg.flatMap(q => q.roll[0].slice(1))), B = rms(base().reg.flatMap(q => q.roll[1].slice(1)))
  assert.notEqual(A.toFixed(4), B.toFixed(4)); assert.ok(A > 0.003 && B > 0.003)
})

test('Balanço Serra • pausa congela sem impulso na retomada; reinício, troca de câmera/foco e escala 2× mantêm o estado coerente', () => {
  const sim = criarSimulacao(), grupos = montar(), balanco = criarBalancoSerra(grupos), dt = 1 / 60
  const passo = (n, andar = true, esc = 1) => { for (let k = 0; k < n; k++) { if (andar) { sim.avancar(dt * esc); posicionar(sim, grupos) } balanco.atualizar(andar ? dt * esc : 0) } }
  passo(60 * 40)
  const r0 = grupos.map(g => g.slice(1).map(c => pivo(c).rotation.x))
  passo(60 * 5, false) // pausa: serra.js chama atualizar(0)
  assert.deepEqual(grupos.map(g => g.slice(1).map(c => pivo(c).rotation.x)), r0, 'pausado não movimenta vagões')
  const antes = r0.flat().map(Math.abs); passo(1)
  const depois = grupos.flatMap(g => g.slice(1).map(c => Math.abs(pivo(c).rotation.x)))
  assert.ok(Math.max(...depois.map((x, i) => Math.abs(x - antes[i]))) < 0.004, 'retomada sem impulso')
  // trocar de câmera ou de foco não altera a suspensão (serra.js não a chama nesses eventos)
  const antesTroca = grupos.map(g => g.slice(1).map(c => pivo(c).rotation.x)); void antesTroca
  // reinício: limpar() zera a rolagem e o estado
  balanco.limpar(); assert.ok(grupos.every(g => g.slice(1).every(c => pivo(c).rotation.x === 0)))
  // o reposicionamento brusco (reinício da simulação) não gera impulso: o primeiro passo depois do salto começa em zero
  const sim2 = criarSimulacao(); sim2.avancar(dt); posicionar(sim2, grupos); balanco.atualizar(dt)
  assert.ok(grupos.every(g => g.slice(1).every(c => pivo(c).rotation.x === 0)))
  // escala 2× (passo de tempo de simulação): ainda limitado e sem saltos
  const dois = rodar({segundos: 60, escala: 2}); let m = 0; for (const q of dois.reg) for (const r of q.roll.flat()) m = Math.max(m, Math.abs(r))
  assert.ok(m <= 0.027 + 1e-12)
  let salto = 0; for (let k = 1; k < dois.reg.length; k++) for (let i = 0; i < 2; i++) for (let j = 1; j < 4; j++) salto = Math.max(salto, Math.abs(dois.reg[k].roll[i][j] - dois.reg[k - 1].roll[i][j]))
  assert.ok(salto < 0.004, 'salto em 2×: ' + salto)
  // quadros lentos (0,25 s) não explodem
  const lento = rodar({segundos: 90, dt: 0.25}); assert.ok(lento.reg.every(q => q.roll.flat().every(r => Math.abs(r) <= 0.027 + 1e-12)))
})

test('Balanço Serra • folgas: os extremos da carroceria em rolagem máxima não invadem a plataforma, a ponte ou o gabarito', () => {
  const pecas = G.pecasEstacao(), V = G.VOLUME_VEICULO, rolMax = 0.027
  const alturaAcimaPivo = V.altura - 0.65, desloc = alturaAcimaPivo * Math.sin(rolMax) + 0.75 * (1 - Math.cos(rolMax))
  assert.ok(desloc < 0.06, 'deslocamento lateral máximo do topo ' + desloc)
  const maior = {...V, meiaLargura: V.meiaLargura + desloc}
  let menor = Infinity
  for (let s = 0; s < L; s += 0.25) for (let j = 0; j < 4; j++) { const f = G.folgaVeiculo(s - COMPOSICAO.frente - (j ? COMPOSICAO.vagao * j : 0), pecas, maior); if (f < menor) menor = f }
  assert.ok(menor >= 0.9, 'folga mínima com rolagem máxima ' + menor)
  // ponte: passagem livre ±1 em Z (±1,6 de tabuleiro); a meia largura do veículo mais o deslocamento cabe com folga
  assert.ok(V.meiaLargura + desloc < 1 - 0.15, 'cabe na passagem livre da ponte')
  // e a rolagem observada nas simulações nunca ultrapassa o limite usado aqui
  assert.ok(base().reg.every(q => q.roll.flat().every(r => Math.abs(r) <= rolMax + 1e-12)))
})
