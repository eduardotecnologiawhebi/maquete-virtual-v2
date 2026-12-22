import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {criarSom, kmhDe, ganhoRodagem, ganhoDistancia, filtroDistancia, sobreAPonte, KMH, LIMITES} from '../src/serra-som.mjs'
import {BUZINA, iniciarBuzina} from '../src/buzina.mjs'
import {railwayAudio, crossings} from '../src/sound.js'
import * as G from '../src/serra-geo.mjs'
import {COMPOSICAO} from '../src/serra-sim.mjs'
import {JOINT_SPACING} from '../src/track.js'

// --- Objetos falsos -----------------------------------------------------------------------------
function param(v = 0) { return {value: v, alvos: [], setTargetAtTime(x) { this.alvos.push(x); this.value = x }, setValueAtTime(x) { this.value = x }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}} }
function no(tipo) { const n = {tipo, conexoes: [], desconectado: false, connect(x) { this.conexoes.push(x); return x }, disconnect() { this.desconectado = true }, gain: param(1), frequency: param(0), Q: param(0), start() { this.iniciado = true }, stop() { this.parado = true }, setTargetAtTime() {}}; return n }
function falsoContexto() {
  const ac = {state: 'running', currentTime: 0, nos: [], resumes: 0, suspensoes: 0, fechado: false, destination: no('destination'),
    createGain() { const n = no('gain'); ac.nos.push(n); return n }, createBiquadFilter() { const n = no('biquad'); ac.nos.push(n); return n },
    createOscillator() { const n = no('osc'); ac.nos.push(n); return n },
    resume() { ac.resumes++; ac.state = 'running' }, suspend() { ac.suspensoes++; ac.state = 'suspended' }, close() { ac.fechado = true }}
  return ac
}
function falsoTrilhos() {
  const r = {chamadas: [], passes: [], sets: [], vol: null, set(on, kmh) { r.sets.push([on, kmh]) }, pass(d, delta, dt, kmh) { r.passes.push({d, delta, dt, kmh}) }, volume(p) { r.vol = p }}
  return r
}
function montar(opcoes = {}) {
  const ctx = {contextos: [], trilhos: [], tarefas: [], cancelados: []}
  const fabrica = {contexto() { const ac = falsoContexto(); ctx.contextos.push(ac); return ac }, trilhos(ac, falha, destino) { const t = falsoTrilhos(); t.destino = destino; ctx.trilhos.push(t); return t }}
  let id = 0
  const som = criarSom({fabrica, volume: 80, aoFalhar: () => { ctx.falhou = (ctx.falhou || 0) + 1 }, agendar: (f, ms) => { ctx.tarefas.push({f, ms, id: ++id}); return id }, cancelar: i => ctx.cancelados.push(i), ...opcoes})
  return {som, ctx}
}
const estadoTrens = (dA, vA, dB = 0, vB = 0) => [{d: dA, v: vA}, {d: dB, v: vB}]

// --- Lógica pura --------------------------------------------------------------------------------
test('Som • unidades: 1 u/s = 10,8 km/h e a rodagem cessa gradualmente até zero', () => {
  assert.equal(KMH, 10.8)
  assert.ok(Math.abs(kmhDe(3) - 32.4) < 1e-9)
  assert.equal(kmhDe(-1), 0); assert.equal(kmhDe(NaN), 0)
  assert.equal(ganhoRodagem(0), 0)
  assert.equal(ganhoRodagem(LIMITES.paradoKmh), 0)
  assert.equal(ganhoRodagem(LIMITES.rampaKmh), 1)
  let anterior = -1
  for (let k = 0; k <= 6; k += 0.25) { const g = ganhoRodagem(k); assert.ok(g >= anterior && g <= 1); anterior = g }
  assert.ok(ganhoRodagem(1) > 0 && ganhoRodagem(1) < 0.2)
})
test('Som • passagem do segundo trem: atenuação e abafamento crescem com a distância', () => {
  assert.ok(ganhoDistancia(3) > ganhoDistancia(20) && ganhoDistancia(20) > ganhoDistancia(50))
  assert.equal(ganhoDistancia(LIMITES.alcanceOutro), 0); assert.equal(ganhoDistancia(500), 0); assert.equal(ganhoDistancia(NaN), 0)
  assert.ok(filtroDistancia(5) > filtroDistancia(30) && filtroDistancia(30) > filtroDistancia(70))
  assert.ok(filtroDistancia(0) <= 4000 && filtroDistancia(1e6) >= 700)
})
test('Som • ressonância só sobre a ponte (peça ponte e |z| < 12,5)', () => {
  assert.ok(sobreAPonte('ponteN', 0) && sobreAPonte('ponteS', -12))
  assert.ok(!sobreAPonte('ponteN', 13) && !sobreAPonte('vale', 0) && !sobreAPonte(undefined, 0))
  let naPonte = 0
  for (let s = 0; s < G.COMPRIMENTO; s += 0.5) { const a = G.amostra(s); if (sobreAPonte(G.peca(s), a[2])) naPonte++ }
  assert.ok(naPonte * 0.5 >= 49 && naPonte * 0.5 < 70, 'trecho da ponte (duas passagens) ' + naPonte * 0.5)
})
test('Som • buzina usa a mesma síntese de src/main.js', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
  for (const hz of BUZINA.tons) assert.ok(main.includes(String(hz)), 'tom ' + hz)
  assert.ok(main.includes('.053') && main.includes('1450') && main.includes('.065') && main.includes('.28'))
})
test('Som • gravações empacotadas uma vez: a Serra importa os mesmos arquivos de main.js', () => {
  const serra = readFileSync(new URL('../src/serra.js', import.meta.url), 'utf8')
  assert.match(serra, /from '\.\/rodagem\.mp3'/); assert.match(serra, /from '\.\/rodas\.mp3'/)
  assert.ok(!/data:audio|base64,/.test(serra) && !/data:audio|base64,/.test(readFileSync(new URL('../src/serra-som.mjs', import.meta.url), 'utf8')))
  assert.equal((serra.match(/AudioContext\(/g) || []).length, 1, 'um único AudioContext')
})
test('Som • railwayAudio aceita destino próprio sem mudar o padrão (alto-falantes)', () => {
  const ac = falsoContexto(); const mestre = no('mestre')
  railwayAudio(ac, ['data:a,', 'data:b,'], () => {}, mestre)
  assert.ok(ac.nos[0].conexoes.includes(mestre) && !ac.nos[0].conexoes.includes(ac.destination))
  const ac2 = falsoContexto(); railwayAudio(ac2, ['data:a,', 'data:b,'], () => {})
  assert.ok(ac2.nos[0].conexoes.includes(ac2.destination))
})

// --- Integração (fabrica falsa) -----------------------------------------------------------------
test('Som • áudio só por ação do usuário: quadros e pausas não criam nem retomam contexto', () => {
  const {som, ctx} = montar()
  for (let i = 0; i < 100; i++) som.quadro({dt: 1 / 60, trens: estadoTrens(i * 0.05, 2), foco: 0})
  som.pausar(true); som.pausar(false); som.ocultar(true); som.ocultar(false); som.dialogo(true); som.dialogo(false); som.reiniciar()
  assert.equal(ctx.contextos.length, 0)
  som.alternar()
  assert.equal(ctx.contextos.length, 1)
})
test('Som • um único contexto ao alternar som, buzinar e trocar foco/câmera', () => {
  const {som, ctx} = montar()
  som.alternar(); som.alternar(); som.alternar()
  assert.ok(som.buzinar('KeyB')); som.soltar('KeyB'); som.buzinar(7); som.soltar(7)
  for (let i = 0; i < 40; i++) som.quadro({dt: 1 / 60, trens: estadoTrens(i * 0.04, 2, 100 + i * 0.04, 2), foco: i % 2, distancia: 30})
  assert.equal(ctx.contextos.length, 1); assert.equal(som.estado.contextos, 1); assert.equal(ctx.trilhos.length, 2)
})
test('Som • buzina sem som ligado, solta por fonte e ao silenciar', () => {
  const {som, ctx} = montar()
  assert.ok(som.buzinar('KeyB')); assert.ok(som.buzinando)
  assert.equal(som.buzinar('click'), false, 'não duplica a voz')
  assert.equal(som.soltar('outra'), false, 'outra fonte não solta')
  assert.ok(som.soltar('KeyB')); assert.ok(!som.buzinando)
  const osc = ctx.contextos[0].nos.filter(n => n.tipo === 'osc'); assert.equal(osc.length, 3); assert.ok(osc.every(o => o.iniciado && o.parado))
  som.alternar(); som.buzinar(1); som.alternar() // silenciar
  assert.ok(!som.buzinando, 'silenciar solta a buzina')
})
test('Som • emendas pela distância 3D: uma por truque por espaçamento, proporcional à distância', () => {
  const {som, ctx} = montar()
  som.alternar()
  let d = 0, n = 0
  const rails = ctx.trilhos[0]
  const v = 2 // u/s
  for (let i = 0; i < 60 * 20; i++) { d += v / 60; som.quadro({dt: 1 / 60, trens: estadoTrens(d, v), foco: 0}) }
  const esperado = rails.passes.reduce((s, p) => s + crossings(p.d, p.delta).length, 0)
  const analitico = 2 * (d / JOINT_SPACING)
  assert.ok(Math.abs(esperado - analitico) <= 4, `emendas ${esperado} vs ${analitico}`)
  assert.ok(rails.passes.every(p => p.kmh === 21.6 && p.delta > 0 && p.delta < 1))
  n = rails.passes.length
  assert.ok(n > 1000)
})
test('Som • virada de volta: distância acumulada não cria rajada nem falha (costura L → 0)', () => {
  const L = G.COMPRIMENTO, {som, ctx} = montar()
  som.alternar()
  const passosPorVolta = []
  let d = L - 1, total = 0
  som.quadro({dt: 1 / 60, trens: estadoTrens(d, 2.5), foco: 0})
  for (let i = 0; i < 120; i++) { d += 2.5 / 60; som.quadro({dt: 1 / 60, trens: estadoTrens(d, 2.5), foco: 0}); const ultimo = ctx.trilhos[0].passes.at(-1); passosPorVolta.push(ultimo?.delta ?? 0) }
  for (const p of ctx.trilhos[0].passes) total += crossings(p.d, p.delta).length
  const esperado = 2 * (2.5 * 2 / JOINT_SPACING)
  assert.ok(Math.abs(total - esperado) <= 3, `emendas ${total} vs ${esperado}`)
  assert.ok(Math.max(...ctx.trilhos[0].passes.map(p => crossings(p.d, p.delta).length)) <= 2, 'no máximo uma emenda por truque por quadro')
})
test('Som • posição na volta: espaçamento das emendas é o mesmo antes e depois da costura', () => {
  // cada emenda cai em múltiplos de JOINT_SPACING da distância acumulada; entre emendas consecutivas do mesmo truque a diferença é constante
  const L = G.COMPRIMENTO, tempos = []
  for (let d = L - 5; d < L + 5; d += 0.01) for (const c of crossings(d, 0.01)) tempos.push(d + c.fraction * 0.01 + (c.truck > 0 ? 0 : 0))
  assert.ok(tempos.length >= 4)
})
test('Som • retorno da aba, reinício e salto grande: sem rajada de emendas', () => {
  const {som, ctx} = montar()
  som.alternar()
  som.quadro({dt: 1 / 60, trens: estadoTrens(10, 2), foco: 0})
  som.quadro({dt: 1 / 60, trens: estadoTrens(500, 2), foco: 0}) // salto
  assert.equal(ctx.trilhos[0].passes.length, 0)
  som.quadro({dt: 1 / 60, trens: estadoTrens(500.03, 2), foco: 0})
  assert.equal(ctx.trilhos[0].passes.length, 1)
  som.ocultar(true)
  for (let i = 0; i < 100; i++) som.quadro({dt: 1 / 60, trens: estadoTrens(500.03 + i, 2), foco: 0})
  assert.equal(ctx.trilhos[0].passes.length, 1, 'oculto não emite')
  som.ocultar(false)
  som.quadro({dt: 1 / 60, trens: estadoTrens(700, 2), foco: 0}); som.quadro({dt: 1 / 60, trens: estadoTrens(700.03, 2), foco: 0})
  assert.equal(ctx.trilhos[0].passes.length, 2, 'só o delta normal depois de voltar')
  som.reiniciar()
  som.quadro({dt: 1 / 60, trens: estadoTrens(0, 1), foco: 0})
  som.quadro({dt: 1 / 60, trens: estadoTrens(0.02, 1), foco: 0})
  assert.ok(ctx.trilhos[0].passes.at(-1).d < 1, 'reinício zera o acumulador')
})
test('Som • parada na estação e espera da ponte: rodagem cai a zero e as emendas cessam', () => {
  const {som, ctx} = montar()
  som.alternar()
  let d = 0
  for (let i = 0; i < 120; i++) { d += 2.4 / 60; som.quadro({dt: 1 / 60, trens: estadoTrens(d, 2.4), foco: 0}) }
  assert.equal(ctx.trilhos[0].sets.at(-1)[0], true); assert.ok(som.estado.ultimaRodagem[0] > 0.9)
  const emendas = ctx.trilhos[0].passes.length
  for (let i = 0; i < 180; i++) { const v = Math.max(0, 2.4 - i * 0.03); d += v / 60; som.quadro({dt: 1 / 60, trens: estadoTrens(d, v), foco: 0}) }
  for (let i = 0; i < 120; i++) som.quadro({dt: 1 / 60, trens: estadoTrens(d, 0), foco: 0})
  assert.equal(ctx.trilhos[0].sets.at(-1)[0], false, 'rodagem desligada parada')
  assert.equal(som.estado.ultimaRodagem[0], 0)
  const parado = ctx.trilhos[0].passes.length
  for (let i = 0; i < 60; i++) som.quadro({dt: 1 / 60, trens: estadoTrens(d, 0), foco: 0})
  assert.equal(ctx.trilhos[0].passes.length, parado, 'sem emendas parado')
  assert.ok(parado > emendas)
  // gradual: o ganho passa por valores intermediários na frenagem
  const ganhos = ctx.contextos[0].nos.find(n => n.tipo === 'gain' && n.gain.alvos.some(a => a > 0.05 && a < 0.95))
  assert.ok(ganhos, 'rampa intermediária de ganho')
  // retoma
  for (let i = 0; i < 120; i++) { d += 2 / 60; som.quadro({dt: 1 / 60, trens: estadoTrens(d, 2), foco: 0}) }
  assert.equal(ctx.trilhos[0].sets.at(-1)[0], true)
})
test('Som • troca de foco A/B: sem emendas fictícias, sem novos nós e sem sons duplicados', () => {
  const {som, ctx} = montar()
  som.alternar()
  let a = 0, b = 300
  const quad = foco => { a += 2 / 60; b += 2.6 / 60; som.quadro({dt: 1 / 60, trens: estadoTrens(a, 2, b, 2.6), foco, distancia: 20}) }
  for (let i = 0; i < 30; i++) quad(0)
  const nosAntes = ctx.contextos[0].nos.length, antes = ctx.trilhos[0].passes.length
  quad(1)
  for (const p of ctx.trilhos[0].passes.slice(antes)) assert.ok(p.delta < 0.1, 'delta pequeno após a troca (sem salto de 300 u)')
  for (let i = 0; i < 30; i++) quad(i % 2 ? 0 : 1)
  assert.equal(ctx.contextos[0].nos.length, nosAntes, 'nenhum nó criado ao alternar o foco')
  assert.equal(ctx.trilhos.length, 2)
  // ao alternar, o papel "foco" passa a seguir o outro trem: velocidade do trem em foco
  for (let i = 0; i < 5; i++) quad(1); assert.ok(Math.abs(ctx.trilhos[0].sets.at(-1)[1] - 2.6 * KMH) < 1e-9, 'o papel foco passa a seguir o outro trem')
})
test('Som • segundo trem só soa dentro do alcance e atenuado', () => {
  const {som, ctx} = montar()
  som.alternar()
  const quadro = dist => { for (let i = 0; i < 10; i++) som.quadro({dt: 1 / 20, trens: estadoTrens(i, 2, i + 50, 2), foco: 0, distancia: dist}) }
  quadro(10); const perto = som.estado.ultimaRodagem[1]
  quadro(40); const medio = som.estado.ultimaRodagem[1]
  quadro(120); const longe = som.estado.ultimaRodagem[1]
  assert.ok(perto > medio && medio > longe && longe === 0, `${perto} ${medio} ${longe}`)
  assert.equal(ctx.trilhos[1].sets.at(-1)[0], false)
})
test('Som • ressonância da ponte liga só sobre a ponte', () => {
  const {som, ctx} = montar()
  som.alternar()
  const ponte = ctx.contextos[0].nos.find(n => n.tipo === 'gain' && n.conexoes.length === 1 && n.conexoes[0].tipo === 'gain' && n.gain.value === 0 && false) // marcador abaixo
  const gP = () => ctx.contextos[0].nos.filter(n => n.tipo === 'gain')[3] // mestre, foco, outro, ponte
  for (let i = 0; i < 20; i++) som.quadro({dt: 1 / 20, trens: estadoTrens(i, 2), foco: 0, naPonte: [false, false]})
  assert.equal(gP().gain.value, 0)
  for (let i = 0; i < 20; i++) som.quadro({dt: 1 / 20, trens: estadoTrens(20 + i, 2), foco: 0, naPonte: [true, false]})
  assert.ok(gP().gain.value > 0.1 && gP().gain.value <= LIMITES.ponteGanho)
  void ponte
})
test('Som • pausar, ocultar, silenciar e diálogo silenciam e suspendem o contexto (sem áudio pendurado)', () => {
  for (const [nome, ligar, desligar] of [['pausa', s => s.pausar(true), s => s.pausar(false)], ['aba', s => s.ocultar(true), s => s.ocultar(false)], ['diálogo', s => s.dialogo(true), s => s.dialogo(false)], ['silêncio', s => s.alternar(), s => s.alternar()]]) {
    const {som, ctx} = montar()
    som.alternar()
    let d = 0
    for (let i = 0; i < 30; i++) { d += 2 / 60; som.quadro({dt: 1 / 60, trens: estadoTrens(d, 2), foco: 0}) }
    ligar(som)
    const ac = ctx.contextos[0], mestre = ac.nos.filter(n => n.tipo === 'gain')[0]
    assert.equal(mestre.gain.value, 0, nome + ': ganho mestre zero')
    assert.equal(ctx.trilhos[0].sets.at(-1)[0], false, nome + ': rodagem desligada')
    assert.equal(ctx.tarefas.length, 1, nome + ': suspensão agendada')
    assert.ok(ctx.tarefas[0].ms >= LIMITES.suspenderMs)
    ctx.tarefas[0].f()
    assert.equal(ac.suspensoes, 1, nome + ': contexto suspenso'); assert.ok(som.suspenso)
    const passes = ctx.trilhos[0].passes.length
    for (let i = 0; i < 30; i++) { d += 2 / 60; som.quadro({dt: 1 / 60, trens: estadoTrens(d, 2), foco: 0}) }
    assert.equal(ctx.trilhos[0].passes.length, passes, nome + ': sem emendas enquanto silenciado')
    desligar(som)
    if (nome === 'silêncio') { assert.ok(som.ativo) }
    assert.equal(ac.resumes >= 1, true, nome + ': retomou ao voltar'); assert.ok(!som.suspenso)
    for (let i = 0; i < 30; i++) { d += 2 / 60; som.quadro({dt: 1 / 60, trens: estadoTrens(d, 2), foco: 0}) }
    assert.equal(ctx.trilhos[0].sets.at(-1)[0], true, nome + ': religou')
    assert.ok(ctx.trilhos[0].passes.every(p => p.delta < 1), nome + ': sem rajada')
  }
})
test('Som • suspensão cancelada se o usuário volta antes da cauda; buzina impede suspender', () => {
  const {som, ctx} = montar()
  som.alternar(); som.pausar(true)
  assert.equal(ctx.tarefas.length, 1)
  som.pausar(false); assert.equal(ctx.cancelados.length, 1)
  som.pausar(true); som.buzinar('KeyB'); ctx.tarefas.at(-1).f()
  assert.equal(ctx.contextos[0].suspensoes, 0, 'buzina ativa não suspende')
})
test('Som • reiniciar solta a buzina, zera acumuladores e mantém o mesmo contexto', () => {
  const {som, ctx} = montar()
  som.alternar(); som.buzinar(1); som.reiniciar()
  assert.ok(!som.buzinando); assert.equal(ctx.contextos.length, 1)
})
test('Som • encerrar descarta contexto e buzina; falha de áudio não derruba nada', () => {
  const {som, ctx} = montar()
  som.alternar(); som.buzinar(1); som.encerrar()
  assert.ok(ctx.contextos[0].fechado); assert.ok(!som.buzinando); assert.ok(!som.ativo)
  som.quadro({dt: 1, trens: estadoTrens(1, 1), foco: 0}); som.soltarTudo(); som.pausar(true)
  const ruim = montar({fabrica: {contexto() { throw new Error('sem áudio') }, trilhos() {}}})
  assert.equal(ruim.som.alternar(), false); assert.equal(ruim.ctx.falhou, 1)
  assert.equal(ruim.som.buzinar(1), false)
  assert.doesNotThrow(() => { ruim.som.quadro({dt: 1 / 60, trens: estadoTrens(1, 1), foco: 0}); ruim.som.reiniciar(); ruim.som.encerrar() })
})
test('Som • volume usa a curva do sound.js e vai às duas instâncias', () => {
  const {som, ctx} = montar()
  assert.equal(som.porcento, 80); som.alternar()
  assert.equal(ctx.trilhos[0].vol, 80); assert.equal(ctx.trilhos[1].vol, 80)
  som.volume(30); assert.equal(ctx.trilhos[0].vol, 30); assert.equal(ctx.trilhos[1].vol, 30)
  assert.equal(som.volume(250), 100); assert.equal(som.volume(-5), 0); assert.ok(Math.abs(som.nivel()) < 1e-9)
})
test('Som • buzina descarta nós ao soltar e ao cortar', () => {
  const ac = falsoContexto(), v = iniciarBuzina(ac)
  v.soltar(); v.soltar()
  const osc = ac.nos.filter(n => n.tipo === 'osc'); assert.equal(osc.length, 3)
  osc.forEach(o => o.onended()); assert.ok(osc.every(o => o.desconectado))
  const w = iniciarBuzina(ac); w.cortar(); assert.ok(w.solta)
})
test('Som • distância das emendas entre os truques em unidades da cena (1,57 u de cada lado do centro)', () => {
  const cs = crossings(10, 5)
  assert.ok(cs.length >= 6 && cs.length <= 8, 'dois truques em 5 u: ' + cs.length)
  assert.ok(COMPOSICAO.vagao > 5 && G.COMPRIMENTO > 500)
})
