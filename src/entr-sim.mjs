// Grande Entroncamento · circulação com bloqueio por trechos, manobra no pátio e girador. Sem DOM e sem three.
import { TRECHOS, PATIO, PUXADOR, CONFLITO, GIRADOR, ponto } from './entr-geo.mjs'
export const KMH = 10.8
export const VAO = 5.63, FRENTE = 2.75
const lim = (v, a, b) => Math.min(b, Math.max(a, v)), PI = Math.PI
const giro = a => Math.atan2(Math.sin(a), Math.cos(a))
// ordens: o que a pessoa pode mandar cada trem fazer. A primeira é o padrão.
export const TRENS = Object.freeze([
  { id: 'A', nome: 'Expresso', cor: '#ffd02e', v: 46, max: 60, motor: 3, vagoes: ['ftb', 'passageiros', 'passageiros', 'passageiros', 'passageiros'], paradas: { ON: 33, O2: 71, O1: 71 }, inicio: ['O2', 60], ordens: [['O2', 'Via 2 da Central'], ['O1', 'Via 1 da Central']] },
  { id: 'B', nome: 'Cargueiro', cor: '#ff8a5c', v: 30, max: 45, motor: 2, vagoes: ['+0', 'conteiner', 'graneleiro', 'cegonha', 'fechado', 'tanque'], paradas: {}, inicio: ['IN', 50], ordens: [['vale', 'Linha do vale'], ['serra', 'Subir a serra']] },
  { id: 'C', nome: 'Serrano', cor: '#7fd6a0', v: 27, max: 40, motor: 1, vagoes: ['carvao', 'toras', 'carvao', 'fechado'], paradas: { I2: 73, I1: 73, S3: 47 }, inicio: ['I2', 69], ordens: [['serra', 'Subir a serra'], ['vale', 'Linha do vale']] },
  { id: 'D', nome: 'Manobra', cor: '#8fc2ff', v: 28, max: 40, motor: 4, vagoes: ['tanque', 'conteiner', 'fechado'], paradas: {}, ordens: [['auto', 'Automático'], ['patio', 'Ficar no pátio'], ['linha', 'Sair para a linha']] },
  { id: 'E', nome: 'Rotunda', cor: '#d9a6ff', v: 30, max: 50, motor: 0, vagoes: [], paradas: {}, ordens: [['auto', 'Automático'], ['deposito', 'Ficar na rotunda'], ['linha', 'Sair para a linha']] }
].map(Object.freeze))
// Locomotivas da rotunda: [motor, vaga inicial, nome, cores]
export const ROTUNDA = Object.freeze([[0, 0, 'SD40', {}], [1, 1, 'U28 azul', { c1: 0x1f5fa8, c2: 0xf2c327 }], [4, 3, 'SW12 vermelha', { c1: 0x8c1f1f, c2: 0xe9e2d0 }], [2, 4, 'C39', {}]].map(Object.freeze))
export const RAIO_VAGA = GIRADOR.saida + 6.1
const FOLGA = 9.5 // o trecho só é liberado quando a cauda passa do marco do desvio
const ACEL = .42, FREIO = .5, GIRO = .2 // u/s², u/s², rad/s
const NO_GIRADOR = 7 // unidades do trecho DS e DN que ficam sobre o girador
const comprimentoTrem = t => t.vagoes.length * VAO + 2 * FRENTE
const ANTES = { O1: 'OJ', O2: 'OJ', OJ: 'OL', OL: 'OM', OM: 'ON', ON: 'OP', OP: 'OO', OO: 'O2', I1: 'IO', I2: 'IO', IO: 'IP', IP: 'IN', IN: 'IL', IL: 'I1' }
export function criarEntroncamento({ sorteio = Math.random } = {}) {
  const dono = {}
  let pausado = false, tempo = 0
  const trens = TRENS.map((p, i) => ({ i, id: p.id, perfil: p, comprimento: comprimentoTrem(p), v: 0, vAlvo: p.v / KMH, parado: false, espera: 0, situacao: 'saindo', voltas: 0, d: 0, s: 0, fila: [], feita: false, prox: null, ordem: p.ordens[0][0], estado: 'linha', ciclos: 0, sentido: 1, via: 1, a: 0 }))
  const [A, B, C, D, E] = trens
  const central = { A: 'O2', B: 'I1', C: 'I2', D: 'O1', E: 'I1' }
  for (const t of [A, B, C]) {
    let [id, s] = t.perfil.inicio; t.s = s; t.fila = [id]; let falta = t.comprimento - s
    while (falta > 0) { id = ANTES[id]; t.fila.push(id); falta -= TRECHOS[id].comprimento }
    for (const k of t.fila) dono[k] = t.id
  }
  // D começa no pátio: `a` é a posição da frente (locomotiva, ao sul) contada do fim do puxador
  D.estado = 'patio'; D.a = PUXADOR + 14; dono.P1 = dono.P2 = 'D'
  // depósito
  const dep = { ang: GIRADOR.sai, fase: 'livre', t: 6, r: RAIO_VAGA, locos: ROTUNDA.map(([motor, vaga]) => ({ motor, vaga })), quem: 1, ativa: null }
  E.estado = 'vaga'
  const naLinha = t => t.estado === 'linha'
  const livre = (t, id) => { const c = CONFLITO[id]; return (!dono[id] || dono[id] === t.id) && (!c || !dono[c] || dono[c] === t.id) }
  const vazia = () => [0, 1, 2, 3, 4].find(v => !dep.locos.some((l, i) => i !== dep.ativa && l.vaga === v))
  const via = (t, par) => { const p = par.includes(central[t.id]) ? central[t.id] : par[0], o = par.find(x => x !== p); return livre(t, p) || !livre(t, o) ? p : o }
  const volta = t => t.ordem === 'patio' || t.ordem === 'deposito' || t.ordem === 'auto' && t.voltas >= 1
  function seguinte(t) {
    const a = t.fila[0]
    switch (a) {
      case 'OJ': return via(t, ['O1', 'O2'])
      case 'O1': case 'O2': return 'OO'
      case 'OO': return 'OP'
      case 'OP': return 'ON'
      case 'ON': return 'OM'
      case 'OM': return t === D && volta(t) ? 'YN' : 'OL'
      case 'OL': case 'YS': return 'OJ'
      case 'YN': return 'P1'
      case 'P1': case 'P2': return 'YS'
      case 'IO': return t === E && volta(t) ? 'DN' : via(t, ['I1', 'I2'])
      case 'I1': case 'I2': case 'DS': return 'IL'
      case 'IL': return t.ordem === 'serra' ? 'S1' : 'IN'
      case 'IN': return 'IP'
      case 'S1': return 'S2'
      case 'S2': return 'S3'
      case 'S3': return 'S4'
      case 'IP': case 'S4': return 'IO'
    }
    return null
  }
  const podeEntrar = (t, id) => livre(t, id) && (id !== 'DN' || dep.fase === 'livre' || dep.fase === 'espera')
  function andar(t, alvo, dt) { t.v = alvo > t.v ? Math.min(alvo, t.v + ACEL * dt) : Math.max(alvo, t.v - FREIO * 1.15 * dt); return t.v * dt }
  const ate = d => Math.sqrt(Math.max(0, 2 * FREIO * d)) // maior velocidade que ainda para em d
  function passoVia(t, dt) {
    const atual = t.fila[0], T = TRECHOS[atual]
    if (t.espera > 0) { t.espera -= dt; t.v = 0; t.situacao = t.espera > 0 ? 'embarque' : 'partindo'; return }
    let alvo = t.parado ? 0 : t.vAlvo, motivo = t.parado ? 'parado' : 'circulando'
    if (atual === 'YN' || atual === 'P1' || atual === 'P2') alvo = Math.min(alvo, 1.6)
    if (atual === 'DN' || atual === 'DS' && t.s < 16) alvo = Math.min(alvo, 1.1)
    const p = t.perfil.paradas[atual]
    if (p !== undefined && !t.feita) {
      const d = p - t.s
      if (d < .12) { t.feita = true; t.espera = 6 + sorteio() * 3; t.v = 0; return }
      const m = Math.max(.12, ate(d)); if (m < alvo) { alvo = m; motivo = 'chegando' }
    }
    // D chegando ao pátio: para na via e volta a manobrar
    if (t === D && atual === 'P1' && t.chega) {
      const d = 31 - t.s; if (d < .1) { t.v = 0; t.chega = false; t.estado = 'patio'; t.via = 1; t.a = TRECHOS.P1.comprimento - t.s + PUXADOR; t.fila = []; t.prox = null; t.sentido = 1; t.ciclos = 0; t.voltas = 0; t.espera = 4; for (const k in dono) if (dono[k] === 'D' && k !== 'P1' && k !== 'P2') delete dono[k]; dono.P1 = dono.P2 = 'D'; return }
      const m = Math.max(.1, ate(d)); if (m < alvo) { alvo = m; motivo = 'chegando' }
    }
    // E voltando: espera o girador alinhar e para no centro dele
    if (atual === 'DN') {
      const centro = T.comprimento - 3 + FRENTE, borda = T.comprimento - NO_GIRADOR - .5
      if (dep.fase === 'recebe' && Math.abs(giro(dep.ang - GIRADOR.entra)) < .002) {
        const d = centro - t.s; if (d < .02) { t.v = 0; t.estado = 'vaga'; t.fila = []; delete dono.DN; t.voltas = 0; dep.quem = dep.ativa; dep.ativa = null; dep.locos[dep.quem].vaga = vazia(); dep.fase = 'viraVaga'; dep.r = 0; return }
        const m = Math.max(.08, ate(d)); if (m < alvo) alvo = m; motivo = 'recolhendo'
      } else { const d = borda - t.s, m = d > .05 ? ate(d - .05) : 0; if (m < alvo) { alvo = m; motivo = 'aguarda girador' } if (dep.fase === 'livre' || dep.fase === 'espera') dep.fase = 'recebe' }
      const ds = andar(t, alvo, dt); t.s += ds; t.d += ds; t.situacao = motivo; soltar(t); return
    }
    // trecho seguinte: reserva quando se aproxima; sem reserva, para antes do ponto de conflito
    const fim = T.comprimento - (T.foul ?? 1.2), resta = fim - t.s
    if (!t.prox && !t.parado && resta < t.v * t.v / (2 * FREIO) + 9) { const n = seguinte(t); if (n && podeEntrar(t, n)) { dono[n] = t.id; t.prox = n; if (n === 'YN') { dono.P1 = dono.P2 = 'D'; t.chega = true } } }
    if (!t.prox) { const m = resta > .05 ? ate(resta - .05) : 0; if (m < alvo) { alvo = m; motivo = resta < 25 ? 'aguarda via' : motivo } }
    const ds = andar(t, alvo, dt)
    t.situacao = t.v < .02 && motivo === 'circulando' ? 'partindo' : motivo
    t.s += ds; t.d += ds
    if (t.s >= T.comprimento && t.prox) {
      t.s -= T.comprimento; if (t.prox === 'OO' || t.prox === 'IO') t.voltas++
      t.fila.unshift(t.prox); t.prox = null; t.feita = false
    }
    soltar(t)
  }
  function soltar(t) { // libera o que ficou para trás
    for (;;) {
      const ult = t.fila.length - 1; if (ult < 1) break
      let dentro = t.s; for (let j = 1; j < ult; j++) dentro += TRECHOS[t.fila[j]].comprimento
      if (dentro < t.comprimento + FOLGA) break
      const id = t.fila.pop(); if (!t.fila.includes(id) && id !== t.prox) { delete dono[id]; if (id === 'P1' || id === 'P2') { delete dono.P1; delete dono.P2 } }
    }
  }
  function passoPatio(t, dt) {
    if (t.espera > 0) { t.espera -= dt; t.v = 0; t.situacao = 'engatando'; return }
    const T = PATIO[t.via], fundo = T.comprimento - (t.via === 1 ? 2 : 1.6) - t.comprimento, sai = t.ordem === 'linha' || t.ordem === 'auto' && t.ciclos >= 3
    const fim = t.sentido > 0 ? fundo : sai ? PUXADOR + 1.4 : 1.2, d = Math.abs(fim - t.a), alvo = t.parado ? 0 : Math.min(t.vAlvo, 1.3)
    if (sai && t.sentido < 0 && t.a > PUXADOR + 1.3 && t.a < PUXADOR + 14 && !t.parado) { // já está inteiro na via: vira trem de linha
      t.estado = 'linha'; const id = 'P' + t.via; t.fila = [id]; t.s = TRECHOS[id].comprimento - (t.a - PUXADOR); t.prox = null; t.voltas = 0; t.feita = false; return
    }
    if (sai && t.sentido > 0 && t.a > PUXADOR + 2 && !t.parado) { t.situacao = 'saindo do pátio'; if (t.v > .03) { t.a += andar(t, 0, dt); return } t.sentido = -1; t.espera = 1; return }
    if (d < .06) { t.v = 0; t.espera = 3 + sorteio() * 3; t.sentido *= -1; if (t.sentido > 0) { t.via = t.via === 1 ? 2 : 1; t.ciclos++ } return }
    const ds = Math.min(d, andar(t, Math.min(alvo, Math.max(.1, ate(d))), dt)); t.a += ds * t.sentido; t.d += ds
    t.situacao = t.parado ? 'parado' : t.sentido > 0 ? 'empurrando' : 'puxando'
  }
  // Girador: tira a locomotiva da vaga, alinha com a saída, recebe quem volta e guarda de ré
  function passoDeposito(dt) {
    const vira = alvo => { const e = giro(alvo - dep.ang), p = Math.sign(e) * Math.min(Math.abs(e), dt * GIRO); dep.ang = giro(dep.ang + p); return Math.abs(e) < .0015 }
    const l = dep.locos[dep.quem], frente = v => GIRADOR.vagas[v] + PI // a frente aponta para o centro do girador
    const desliza = (alvo) => { const d = Math.abs(alvo - dep.r), v = Math.min(.95, Math.sqrt(Math.max(.003, d * .7))); dep.v = Math.min((dep.v ?? 0) + dt * .35, v); dep.r += Math.sign(alvo - dep.r) * Math.min(d, dep.v * dt); return d < .006 }
    if (dep.fase === 'livre' || dep.fase === 'espera') {
      if (dep.ativa !== null || E.parado) return
      if (E.ordem === 'deposito') { dep.fase = 'livre'; dep.t = 4; return }
      if (dep.fase === 'livre') { dep.fase = 'espera'; dep.t = E.ordem === 'linha' ? .5 : dep.t }
      if ((dep.t -= dt) <= 0) { dep.fase = 'busca'; dep.v = 0 }
    } else if (dep.fase === 'busca') { if (vira(frente(l.vaga))) { dep.fase = 'sai'; dep.r = RAIO_VAGA; dep.v = 0 } }
    else if (dep.fase === 'sai') { if (desliza(0)) { dep.fase = 'viraSaida'; dep.t = .8 } }
    else if (dep.fase === 'viraSaida') { dep.r = 0; if ((dep.t -= dt) < 0 && vira(GIRADOR.sai) && livre(E, 'DS')) { dono.DS = 'E'; dep.ativa = dep.quem; dep.fase = 'libera'; E.estado = 'linha'; E.fila = ['DS']; E.s = 3 + FRENTE; E.v = 0; E.prox = null; E.voltas = 0; E.feita = false } }
    else if (dep.fase === 'libera') { if (E.fila.at(-1) !== 'DS' || E.fila.length === 1 && E.s - E.comprimento > NO_GIRADOR + .3) dep.fase = 'livre', dep.t = 14 }
    else if (dep.fase === 'recebe') vira(GIRADOR.entra)
    else if (dep.fase === 'viraVaga') { dep.r = 0; if (vira(frente(l.vaga))) { dep.fase = 'guarda'; dep.v = 0 } }
    else if (dep.fase === 'guarda') { if (desliza(RAIO_VAGA)) { dep.fase = 'livre'; dep.t = 16; if (E.ordem === 'auto') dep.quem = (dep.quem + 1) % dep.locos.length } }
  }
  const nosTexto = { livre: 'na rotunda', espera: 'na rotunda', busca: 'girador a caminho', sai: 'entrando no girador', viraSaida: 'alinhando a saída', viraVaga: 'virando para a vaga', guarda: 'entrando na vaga', recebe: 'na rotunda', libera: 'saindo' }
  // Lugar de uma locomotiva da rotunda que não está na linha: [centro x, z, rumo da frente]
  function lugar(i) { const l = dep.locos[i], move = i === dep.quem && ['sai', 'viraSaida', 'viraVaga', 'guarda'].includes(dep.fase), a = GIRADOR.vagas[l.vaga]; if (move && (dep.fase === 'viraSaida' || dep.fase === 'viraVaga')) return [GIRADOR.x, GIRADOR.z, dep.ang]; const r = move ? dep.r : RAIO_VAGA; return [GIRADOR.x + Math.cos(a) * r, GIRADOR.z + Math.sin(a) * r, a + PI] }
  // u unidades atrás da frente do trem → [trecho, arco, id]
  function onde(t, u) {
    if (t.estado === 'patio') return [PATIO[t.via], Math.max(0, t.a + u), 'patio']
    if (t.estado === 'vaga') return [TRECHOS.DS, 3 + FRENTE - u, 'vaga']
    let s = t.s - u, j = 0
    while (s < 0 && j < t.fila.length - 1) { j++; s += TRECHOS[t.fila[j]].comprimento }
    return [TRECHOS[t.fila[j]], Math.max(0, s), t.fila[j]]
  }
  function pos(t, u) {
    if (t.estado === 'vaga') { const [x, z, a] = lugar(dep.quem); return [x + Math.cos(a) * (FRENTE - u), 0, z + Math.sin(a) * (FRENTE - u)] }
    const [T, s] = onde(t, u); return ponto(T, s)
  }
  return {
    trens, dono, central, dep, onde, pos, lugar,
    get pausado() { return pausado }, pausar(v) { pausado = !!v }, get tempo() { return tempo },
    get motorE() { return dep.locos[dep.quem].motor },
    velocidade(id, kmh) { const t = trens.find(q => q.id === id); t.vAlvo = lim(kmh, 6, t.perfil.max) / KMH },
    parar(id, v) { const t = trens.find(q => q.id === id); t.parado = v ?? !t.parado },
    escolher(id, v) { if (/^[OI][12]$/.test(v)) { central[id] = v; if (id === 'A') A.ordem = v } }, // via da Central, vale para a próxima passagem
    ordenar(id, o) { const t = trens.find(q => q.id === id); if (!t.perfil.ordens.some(([k]) => k === o)) return; t.ordem = o; if (id === 'A') central.A = o; if (t.estado === 'patio' && o === 'linha') t.ciclos = 9; if (id === 'E' && t.estado === 'vaga' && o === 'linha') dep.t = Math.min(dep.t, .5) },
    // qual locomotiva da rotunda recebe as ordens (só quando nenhuma está em movimento)
    trocarLocomotiva(i) { if (E.estado !== 'vaga' || !['livre', 'espera'].includes(dep.fase) || !dep.locos[i]) return false; dep.quem = i; return true },
    get podeTrocar() { return E.estado === 'vaga' && ['livre', 'espera'].includes(dep.fase) },
    local(t) { return t.estado === 'patio' ? 'Pátio' : t.estado === 'vaga' ? 'Depósito' : TRECHOS[t.fila[0]].nome },
    avancar(dt) {
      if (pausado) return
      for (let r = Math.min(dt, 1); r > 1e-6;) {
        const h = Math.min(.05, r); r -= h; tempo += h
        for (const t of trens) if (naLinha(t)) passoVia(t, h); else if (t.estado === 'patio') passoPatio(t, h); else { t.v = dep.fase === 'sai' || dep.fase === 'guarda' ? dep.v ?? 0 : 0; t.situacao = t.parado ? 'parado' : nosTexto[dep.fase] }
        passoDeposito(h)
      }
    }
  }
}
