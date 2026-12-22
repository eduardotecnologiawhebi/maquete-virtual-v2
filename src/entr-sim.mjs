// Grande Entroncamento · circulação de quatro trens com bloqueio por trechos. Sem DOM e sem three.
import { TRECHOS, PATIO } from './entr-geo.mjs'
export const KMH = 10.8
export const VAO = 5.63, FRENTE = 2.75
const lim = (v, a, b) => Math.min(b, Math.max(a, v))
// Rota de cada trem: uma volta de trechos. Quando há alternativa, o painel escolhe a via da Central.
export const TRENS = Object.freeze([
  Object.freeze({ id: 'A', nome: 'Expresso', cor: '#ffd02e', volta: ['OO', 'ON', 'OL', ['O2', 'O1']], v: 46, max: 60, vagoes: ['ftb', 'passageiros', 'passageiros', 'passageiros', 'passageiros'], motor: 3, paradas: { ON: 33, O2: 71, O1: 71 }, inicio: [3, 60] }),
  Object.freeze({ id: 'B', nome: 'Cargueiro', cor: '#ff8a5c', volta: [['I1', 'I2'], 'IL', 'IN', 'IP', 'IO'], v: 30, max: 45, vagoes: ['+0', 'conteiner', 'graneleiro', 'cegonha', 'fechado', 'tanque'], motor: 2, paradas: {}, inicio: [2, 50] }),
  Object.freeze({ id: 'C', nome: 'Serrano', cor: '#7fd6a0', volta: [['I2', 'I1'], 'IL', 'S1', 'S2', 'S3', 'S4', 'IO'], v: 27, max: 34, vagoes: ['carvao', 'toras', 'carvao', 'fechado'], motor: 1, paradas: { I2: 70, I1: 70, S3: 47 }, inicio: [0, 66] }),
  Object.freeze({ id: 'D', nome: 'Manobra', cor: '#8fc2ff', patio: true, v: 9, max: 14, vagoes: ['tanque', 'conteiner', 'fechado'], motor: 4 })
])
const FOLGA = 9.5 // o trecho só é liberado quando a cauda passa do marco do desvio
const ACEL = .42, FREIO = .5
export const trecho = id => TRECHOS[id]
const comprimentoTrem = t => t.vagoes.length * VAO + 2 * FRENTE
export function criarEntroncamento({ sorteio = Math.random } = {}) {
  const dono = {}, central = { A: 'O2', B: 'I1', C: 'I2' }
  let pausado = false, tempo = 0
  const trens = TRENS.map((p, i) => ({
    i, id: p.id, perfil: p, comprimento: comprimentoTrem(p), v: 0, vAlvo: p.v / KMH, parado: false, espera: 0, situacao: 'saindo', voltas: 0, d: 0,
    k: p.inicio?.[0] ?? 0, s: p.inicio?.[1] ?? 0, fila: [], feita: false, prox: null, via: 1, sentido: 1
  }))
  const nome = (t, k) => { const e = t.perfil.volta[k % t.perfil.volta.length]; return Array.isArray(e) ? central[t.id] : e }
  // fila: trechos ocupados, do mais novo (cabeça) para trás, com o arco já fixado ao entrar
  for (const t of trens) if (!t.perfil.patio) {
    const n = t.perfil.volta.length; let k = t.k, falta = t.comprimento - t.s
    t.fila = [nome(t, k)]
    while (falta > 0) { k = (k - 1 + n) % n; const id = nome(t, k); t.fila.push(id); falta -= TRECHOS[id].comprimento }
    for (const id of t.fila) dono[id] = t.id
  } else { t.s = t.comprimento + 1.5; t.sentido = 1 }
  // posição ao longo do trem: u unidades atrás da cabeça → trecho e arco
  function onde(t, u) {
    if (t.perfil.patio) return [PATIO[t.via], Math.max(0, t.s - u)]
    let s = t.s - u, j = 0
    while (s < 0 && j < t.fila.length - 1) { j++; s += TRECHOS[t.fila[j]].comprimento }
    return [TRECHOS[t.fila[j]], Math.max(0, s), t.fila[j]]
  }
  const livre = (t, id) => !dono[id] || dono[id] === t.id
  function andar(t, alvo, dt) {
    const a = alvo > t.v ? ACEL : FREIO
    t.v = alvo > t.v ? Math.min(alvo, t.v + a * dt) : Math.max(alvo, t.v - a * 1.15 * dt)
    return t.v * dt
  }
  const ate = d => Math.sqrt(Math.max(0, 2 * FREIO * d)) // maior velocidade que ainda para em d
  function passoVia(t, dt) {
    const atual = t.fila[0], T = TRECHOS[atual], n = t.perfil.volta.length, seguinte = nome(t, t.k + 1)
    if (t.espera > 0) { t.espera -= dt; t.v = 0; t.situacao = t.espera > 0 ? 'embarque' : 'partindo'; return }
    let alvo = t.parado ? 0 : t.vAlvo, motivo = t.parado ? 'parado' : 'circulando'
    // parada de estação
    const p = t.perfil.paradas[atual]
    if (p !== undefined && !t.feita) {
      const d = p - t.s
      if (d < .12) { t.feita = true; t.espera = 6 + sorteio() * 3; t.v = 0; return }
      const m = Math.max(.12, ate(d)); if (m < alvo) { alvo = m; motivo = 'chegando' }
    }
    // trecho seguinte: reserva quando se aproxima; sem reserva, para antes do ponto de conflito
    const fim = T.comprimento - (T.foul ?? 1.2), resta = fim - t.s
    if (t.prox !== seguinte && t.prox && dono[t.prox] === t.id && !t.fila.includes(t.prox)) { delete dono[t.prox]; t.prox = null }
    if (!t.prox && !t.parado && resta < t.v * t.v / (2 * FREIO) + 9 && livre(t, seguinte)) { dono[seguinte] = t.id; t.prox = seguinte }
    if (!t.prox) { const m = resta > .05 ? ate(resta - .05) : 0; if (m < alvo) { alvo = m; motivo = resta < 25 ? 'aguarda via' : motivo } }
    const ds = andar(t, alvo, dt)
    t.situacao = t.v < .02 && motivo === 'circulando' ? 'partindo' : motivo
    t.s += ds; t.d += ds
    if (t.s >= T.comprimento && t.prox) {
      t.s -= T.comprimento; t.k = (t.k + 1) % n; if (t.k === 0) t.voltas++
      t.fila.unshift(t.prox); t.prox = null; t.feita = false
    }
    // libera o que ficou para trás
    for (;;) {
      const ult = t.fila.length - 1; if (ult < 1) break
      let dentro = t.s; for (let j = 1; j < ult; j++) dentro += TRECHOS[t.fila[j]].comprimento
      if (dentro < t.comprimento + FOLGA) break
      const id = t.fila.pop(); if (!t.fila.includes(id)) delete dono[id]
    }
  }
  function passoPatio(t, dt) {
    const T = PATIO[t.via]
    if (t.espera > 0) { t.espera -= dt; t.v = 0; t.situacao = 'manobrando'; return }
    const fim = t.sentido > 0 ? T.comprimento - 1.6 : t.comprimento + 1.2, d = Math.abs(fim - t.s)
    if (d < .06) {
      t.v = 0; t.espera = 3 + sorteio() * 3; t.sentido *= -1
      if (t.sentido > 0) { const l = [1, 2].filter(k => k !== t.via); t.via = l[Math.floor(sorteio() * l.length)] ?? 1; t.voltas++ }
      return
    }
    const ds = Math.min(d, andar(t, t.parado ? 0 : Math.min(t.vAlvo, Math.max(.1, ate(d))), dt))
    t.s += ds * t.sentido; t.d += ds; t.situacao = t.parado ? 'parado' : t.sentido > 0 ? 'empurrando' : 'puxando'
  }
  return {
    trens, dono, central, onde,
    get pausado() { return pausado }, pausar(v) { pausado = !!v }, get tempo() { return tempo },
    velocidade(id, kmh) { const t = trens.find(q => q.id === id); t.vAlvo = lim(kmh, 4, t.perfil.max) / KMH },
    parar(id, v) { const t = trens.find(q => q.id === id); t.parado = v ?? !t.parado },
    // troca a via da Central; vale para a próxima passagem
    escolher(id, via) { const op = trens.find(q => q.id === id).perfil.volta?.find(Array.isArray); if (op?.includes(via)) central[id] = via },
    avancar(dt) {
      if (pausado) return
      for (let r = Math.min(dt, 1); r > 1e-6;) { const h = Math.min(.05, r); r -= h; tempo += h; for (const t of trens) t.perfil.patio ? passoPatio(t, h) : passoVia(t, h) }
    }
  }
}
