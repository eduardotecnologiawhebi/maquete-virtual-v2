// Serra das Pontes · simulação sem DOM. Dois trens no mesmo circuito, ponte de via única com
// reserva exclusiva (entrada, agulhas, trecho comum, saída), frenagem gradual e espera justa.
import {COMPRIMENTO as L, amostra, curvatura, inclinacao, PASSES, ESTACAO, JUNCAO} from './serra-geo.mjs'
const mod = (a, m) => ((a % m) + m) % m
export const COMPOSICAO = Object.freeze({locomotiva: 5.2, vagao: 5.63, vagoes: 3, frente: 2.59, cauda: 2.8})
export const COMPRIMENTO_TREM = COMPOSICAO.frente + COMPOSICAO.vagao * COMPOSICAO.vagoes + COMPOSICAO.cauda
export const PERFIS = Object.freeze({
  A: Object.freeze({id: 'A', nome: 'Expresso', vmax: 3.0, subida: 2.4, para: true}),
  B: Object.freeze({id: 'B', nome: 'Cargueiro', vmax: 2.8, subida: 3.0, para: false})
})
const ACEL = 0.7, FREIO = 0.8, FREIO_MAX = 1.6, LAT = 0.5, DT_MAX = 1 / 30
const FOLGA = 3, FOLGA_PARADA = 2
const lim = (v, a, b) => Math.min(b, Math.max(a, v))

// Velocidade máxima por arco: curva, rampa, e suavização por aceleração/frenagem.
const perfilCache = new Map()
function perfil(p) {
  const key = p.vmax + '/' + p.subida
  if (perfilCache.has(key)) return perfilCache.get(key)
  const n = Math.round(L / 0.5), ds = L / n, v = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const s = i * ds, c = Math.abs(curvatura(s, 3)), g = Math.max(0, inclinacao(s))
    v[i] = Math.min(p.vmax * (1 - p.subida * g), c > 1e-4 ? Math.sqrt(LAT / c) : 9)
    v[i] = Math.max(1.1, v[i])
  }
  for (let r = 0; r < 3; r++) {
    for (let i = n * 2; i > 0; i--) { const a = i % n, b = (i - 1) % n; v[b] = Math.min(v[b], Math.sqrt(v[a] ** 2 + 2 * FREIO * ds)) }
    for (let i = 1; i <= n * 2; i++) { const a = i % n, b = (i - 1) % n; v[a] = Math.min(v[a], Math.sqrt(v[b] ** 2 + 2 * ACEL * ds)) }
  }
  const f = s => { const x = mod(s, L) / ds, i = Math.floor(x) % n; return v[i] + (v[(i + 1) % n] - v[i]) * (x - Math.floor(x)) }
  perfilCache.set(key, f)
  return f
}

// Árbitro puro: pedidos [{id, t}], último vencedor de empate. Mais antigo vence; empate alterna.
export function arbitrar(pedidos, ultimo = null, eps = 0.05) {
  if (!pedidos.length) return null
  const min = Math.min(...pedidos.map(p => p.t)), cand = pedidos.filter(p => p.t - min <= eps)
  if (cand.length === 1) return cand[0].id
  return cand.find(p => p.id !== ultimo)?.id ?? cand[0].id
}

const aF = {A: 0, B: 0}
export function criarSimulacao({inicio, perfis = PERFIS, dwell = null, velocidades = {}, cauda = COMPRIMENTO_TREM, solo = null} = {}) {
  const ini = inicio ?? padrao()
  const trens = ['A', 'B'].filter(i => !solo || i === solo).map(id => ({
    id, perfil: perfis[id], s: ini[id], d: 0, v: 1.2, vUsuario: velocidades[id] ?? perfis[id].vmax, parado: false,
    proxima: 0, pedido: null, passeDono: null, esperaDesde: null, espera: 0, esperaMax: 0, voltas: 0, dwellFim: null, estacaoFeita: false,
    situacao: 'circulando', comprimento: cauda
  }))
  const t0 = dwell ?? calibrar(perfis)
  let enc = null, t = 0, pausado = false, zona = null, ultimo = null, ciclo = 0
  const ag = {sul: 'subida', norte: 'subida'}
  const reg = {travessias: [], encontros: 0, encontrosParado: 0, menorDistancia: Infinity, esperaMax: 0, saltos: 0}
  const holds = (tr) => {
    const l = PASSES.map(p => ({tipo: 'pare', passe: p, s: p.parada}))
    if (tr.perfil.para) l.push({tipo: 'estacao', s: ESTACAO.parada})
    return l
  }
  const distAdiante = (a, s) => mod(a - s, L)
  function limiteDe(tr, outros) {
    let alvo = Math.min(tr.vUsuario, perfil(tr.perfil)(tr.s + 1)), motivo = 'circulando'
    const freia = (d, m) => { const v = Math.sqrt(Math.max(0, 2 * FREIO * d)); if (v < alvo) { alvo = v; motivo = m } }
    // pontos de parada
    for (const h of holds(tr)) {
      const d = distAdiante(h.s, tr.s)
      if (d > L / 2 && d < L - 0.3) continue // já passou
      if (h.tipo === 'pare') {
        if (zona && zona.dono === tr.id && zona.passe.id === h.passe.id) continue
        if (tr.passeDono === h.passe.id) continue
        freia(Math.max(0, d - 0.2), 'aguardando')
      } else if (!tr.estacaoFeita) freia(Math.max(0, d - 0.2), 'parada')
    }
    // folga para o outro trem à frente (mesmo trilho)
    for (const outro of outros) {
      const d = distAdiante(outro.s - outro.comprimento, tr.s)
      if (d < 60 && d > 0) freia(Math.max(0, d - FOLGA - 0.5), 'seguindo')
    }
    return {alvo, motivo}
  }
  function pedidos() {
    for (const tr of trens) {
      if (tr.passeDono) continue
      for (const p of PASSES) {
        const d = distAdiante(p.parada, tr.s)
        if (d <= L / 2 && d >= 0 && d < tr.v ** 2 / (2 * FREIO) + 12) {
          if (!tr.pedido || tr.pedido.passe !== p.id) tr.pedido = {passe: p.id, t}
        }
      }
    }
    if (zona) return
    const lista = trens.filter(x => x.pedido && !x.passeDono).map(x => ({id: x.id, t: x.pedido.t, passe: x.pedido.passe}))
    // exige que o trem esteja de fato perto
    const id = arbitrar(lista, ultimo)
    if (!id) return
    const tr = trens.find(x => x.id === id), p = PASSES.find(q => q.id === tr.pedido.passe)
    zona = {dono: id, passe: p, saidaD: tr.d + distAdiante(p.saida, tr.s)}
    tr.passeDono = p.id; tr.pedido = null
    if (lista.length > 1 && lista.every(q => Math.abs(q.t - lista[0].t) <= 0.05)) ultimo = id
    ag[p.id === 1 ? 'sul' : 'norte'] = p.id === 1 ? 'subida' : 'descida'
  }
  function passo(dt) {
    t += dt
    pedidos()
    for (const tr of trens) {
      const {alvo, motivo} = limiteDe(tr, trens.filter(x => x !== tr))
      let a = alvo
      if (tr.dwellFim !== null) { a = 0 }
      const dv = a - tr.v
      tr.v = lim(tr.v + lim(dv, -FREIO_MAX * dt, ACEL * dt), 0, 9)
      const ds = tr.v * dt
      tr.s = mod(tr.s + ds, L); tr.d += ds
      // estação
      const dd = distAdiante(ESTACAO.parada, tr.s)
      if (tr.perfil.para && !tr.estacaoFeita && tr.dwellFim === null && tr.v < 0.08 && (dd < 1.5 || dd > L - 1.5)) { tr.dwellFim = t + t0; tr.estacaoFeita = true }
      if (tr.dwellFim !== null && t >= tr.dwellFim) tr.dwellFim = null
      if (tr.perfil.para && tr.estacaoFeita && distAdiante(ESTACAO.parada, tr.s) > L / 2 && distAdiante(ESTACAO.parada, tr.s) < L - 60) tr.estacaoFeita = false
      // situação e espera
      const esperando = motivo === 'aguardando' && tr.v < 0.3 || motivo === 'seguindo' && tr.v < 0.3
      tr.situacao = tr.dwellFim !== null ? 'na estação' : esperando ? 'aguardando' : motivo === 'aguardando' ? 'freando' : tr.passeDono ? 'via reservada' : tr.v < 0.05 ? 'parado' : 'circulando'
      if (esperando) { tr.esperaDesde ??= t; tr.espera = t - tr.esperaDesde; tr.esperaMax = Math.max(tr.esperaMax, tr.espera) }
      else { tr.esperaDesde = null; tr.espera = 0 }
      reg.esperaMax = Math.max(reg.esperaMax, tr.esperaMax)
      tr.voltas = Math.floor(tr.d / L)
      if (tr.passeDono) { const p = PASSES.find(q => q.id === tr.passeDono); if (distAdiante(p.parada, tr.s) < L / 2 && distAdiante(p.parada, tr.s) > 1) { /* passou do sinal */ } }
    }
    // liberação: só quando a cauda cruzou a saída
    if (zona) { const tr = trens.find(x => x.id === zona.dono); if (tr.d - tr.comprimento >= zona.saidaD) { tr.passeDono = null; zona = null } }
    // distâncias
    const p = poses(trens)
    let m = Infinity
    if (p.length > 1) for (const a of p[0]) for (const b of p[1]) m = Math.min(m, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))
    reg.menorDistancia = Math.min(reg.menorDistancia, m)
    if (p.length > 1) {
      if (!enc && m < 9) { enc = {parado: false}; reg.encontros++ }
      if (enc) { if (trens.some(x => x.v < 0.1)) enc.parado = true; if (m > 14) { if (enc.parado) reg.encontrosParado++; enc = null } }
    }
  }
  function avancar(dt) {
    if (pausado || !(dt > 0) || !isFinite(dt)) return
    dt = Math.min(dt, 1)
    while (dt > 1e-9) { const h = Math.min(DT_MAX, dt); passo(h); dt -= h }
  }
  // Quem já parte dentro de uma zona de reserva recebe a reserva (partidas inválidas são recusadas).
  for (const tr of trens) {
    const p = PASSES.find(q => mod(tr.s - q.entrada, L) < mod(q.saida - q.entrada, L))
    if (!p) continue
    if (zona) throw new RangeError('os dois trens partem dentro da zona da ponte')
    zona = {dono: tr.id, passe: p, saidaD: tr.d + distAdiante(p.saida, tr.s)}; tr.passeDono = p.id
  }
  if (trens.length > 1 && Math.min(...poses(trens)[0].map(a => Math.min(...poses(trens)[1].map(b => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))))) < 3) throw new RangeError('composições sobrepostas na partida')
  function pontos(tr) { const arr = []; for (let u = 0; u <= tr.comprimento; u += 1.2) arr.push(amostra(tr.s - u)); return arr }
  function poses(ts) { return ts.map(pontos) }
  return {
    avancar, pausar: v => { pausado = v }, get pausado() { return pausado }, get t() { return t },
    trens, registro: reg, get zona() { return zona }, agulhas: ag,
    definirVelocidade(id, v) { const tr = trens.find(x => x.id === id); tr.vUsuario = lim(+v || 0, 0, tr.perfil.vmax * 1.3) },
    sinais() { return PASSES.map(p => ({passe: p.id, aspecto: zona?.passe.id === p.id ? 'livre' : zona ? 'pare' : 'atencao'})) },
    pontos
  }
}
export function padrao() { return {A: mod(ESTACAO.parada - 33, L), B: 456} }

const cal = new Map()
function calibrar(perfis) {
  const key = Object.values(perfis).map(p => p.vmax + '/' + p.subida).join()
  if (cal.has(key)) return cal.get(key)
  const volta = id => {
    const s = criarSimulacao({inicio: {A: 10, B: 10}, perfis, dwell: 0, solo: id}), tr = s.trens[0], marcas = []
    let ult = 0
    for (let i = 0; i < 60000 && marcas.length < 3; i++) { s.avancar(1 / 30); if (tr.voltas !== ult) { ult = tr.voltas; marcas.push(s.t) } }
    return marcas[2] - marcas[1]
  }
  const r = Math.max(0, volta('B') - volta('A'))
  cal.set(key, r)
  return r
}
export {calibrar}

// Fumaça: somente no perfil efetivo Alto (o campo grass também vale em Equilibrado).
export const fumacaAtiva = (perfil, alto) => perfil === alto
