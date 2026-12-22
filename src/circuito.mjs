// Simulação por blocos de um circuito com ramos de comprimento diferente (Duas estações · volta curta ou longa).
// Sem DOM, sem three, sem relógio. Unidades: metros e segundos (km/h só nas entradas e no estado exposto).
//
// MODELO (veja nucleo.mjs, que continua valendo para os outros mapas)
//   • O circuito é um CICLO de itens: trechos comuns (uma só peça) e RAMOS (várias peças possíveis: principal, desvio, doca, curto, longo).
//   • Cada trem guarda um PLANO: a lista das peças que já percorreu (o histórico, enquanto a cauda estiver nelas) e das que reservou à
//     frente, cada uma com a sua distância real percorrida (odômetro em metros, sem módulo, sem esticar nem comprimir). A posição de
//     cada truque de cada unidade é amostrada por esse odômetro, então o trem anda por rotas de comprimentos diferentes sem salto.
//   • A escolha de um ramo é tomada quando o trem RESERVA o bloco de entrada dele e fica travada até o último vagão sair (o plano só
//     cresce para a frente; nunca se reescreve a peça em que há rodas). A ordem do usuário (pedido) permanece até nova alteração.
//   • Blocos são físicos e podem aparecer em várias peças (o bloco de entrada de uma junção começa no fim do trecho anterior e continua
//     no início de qualquer opção do ramo: uma única zona de conflito). O dono é único; o trem só libera o bloco quando a cauda sai.
//   • Alturas diferentes não conflitam: os blocos do viaduto são só do viaduto e a linha baixa tem os seus.
import { comprimentoM, MAX_VAGOES } from './composicao.mjs'
export const FISICA = Object.freeze({ acelKmhS: 4, freioKmhS: 8, passoMax: 0.05, maxKmh: 40, planejamento: 0.75, horizonteExtraM: 20, dtMaximo: 5, limiteBloqueioS: 90, paradaS: 8 })
const KMH = 1 / 3.6, EPS = 1e-9
const mod = (a, n) => ((a % n) + n) % n
const HISTORICO = 60
const FOLGA_HISTORICO_M = 60

export function criarCircuito(mapa, opcoes = {}) {
  const F = { ...FISICA, ...opcoes.fisica }
  const ACEL = F.acelKmhS * KMH, FREIO = F.freioKmhS * KMH, PLAN = F.planejamento * FREIO
  const { margemParadaM: MARGEM, folgaCaudaM: FC } = mapa.limites
  const ciclo = mapa.topo.ciclo, N = ciclo.length, LREF = mapa.topo.voltaM, REF0 = ciclo[0].ref0M
  const ids = mapa.trens.map(t => t.id), info = Object.fromEntries(mapa.trens.map(t => [t.id, t]))
  const dFreio = v => v * v / (2 * PLAN)
  const patios = mapa.patios, escolha = mapa.escolha // escolha: { trajeto:{A,B}, doca }
  const ramos = ciclo.map((it, k) => ({ it, k })).filter(x => x.it.tipo === 'ramo')
  const porK = new Map(ciclo.map((it, k) => [k, it]))
  const pecaDe = (it, opcao) => it.tipo === 'comum' ? it.peca : it.opcoes[opcao]
  const entradaDoRamo = Object.fromEntries(ramos.map(({ it }) => [it.id, it.entrada]))
  let pedidosVagoes = new Map(), automatico = true, sim

  const comp = id => info[id].comprimentoM
  const corpo = (id, T) => [T.p - comp(id) - FC, T.p]
  const cruza = (a0, a1, b0, b1) => a0 < b1 - EPS && b0 < a1 - EPS
  function blocosDe(T, [c0, c1]) {
    const out = new Set()
    for (const e of T.plano) {
      if (e.p1 < c0 - EPS || e.p0 > c1 + EPS) continue
      for (const b of e.peca.blocos) if (cruza(e.p0 + b.a, e.p0 + b.b, c0, c1)) out.add(b.id)
    }
    return out
  }
  const ocupados = (id, T) => blocosDe(T, corpo(id, T))
  const ultimo = T => T.plano.at(-1)
  const proximoItem = T => (ultimo(T).k + 1) % N
  const refDaPosicao = (T, p = T.p) => {
    const e = T.plano.find(x => p >= x.p0 - EPS && p <= x.p1 + EPS) ?? ultimo(T)
    const f = Math.min(1, Math.max(0, (p - e.p0) / e.peca.comprimentoM))
    return e.peca.ref0M + (e.peca.ref1M - e.peca.ref0M) * f
  }

  // ---------------------------------------------------------------- escolhas
  function opcaoPedida(id, it) {
    if (it.ramo === 2) return escolha.trajeto[id]
    const pt = patios[it.ramo]
    if (id === 'B' && it.ramo === 0 && escolha.doca) return 'doca'
    if (id === 'A') return pt.pedido.A ? 'desvio' : 'principal'
    if (pt.modo === 'auto') return opcaoAutomatica(it)
    return pt.modo
  }
  // O cargueiro abre passagem ao expresso quando este o alcançaria em até 18 s depois de ele sair do pátio.
  function opcaoAutomatica(it) {
    const A = sim.trens.A, B = sim.trens.B
    if (!automatico) return 'principal'
    const ativaA = A.plano.find(e => e.k === ciclo.indexOf(it) && e.p1 > A.p - comp('A') - FC)?.opcao ?? (patios[it.ramo].pedido.A ? 'desvio' : 'principal')
    if (ativaA !== 'principal') return 'principal'
    const d = mod(refDaPosicao(B) - refDaPosicao(A), LREF)
    const fim = mod(patios[it.ramo].fim - 30 - refDaPosicao(B), LREF)
    const tempoA = (fim + d) * 3.6 / Math.max(1, A.vAlvo), tempoB = fim * 3.6 / Math.max(1, B.vAlvo)
    return A.vAlvo > B.vAlvo && d <= 245 && tempoA <= tempoB + 18 ? 'desvio' : 'principal'
  }
  function anexar(T, id, k, opcao, lap) {
    const it = porK.get(k), peca = pecaDe(it, opcao), p0 = T.plano.length ? ultimo(T).p1 : 0
    const e = { k, lap, opcao, peca, item: it, p0, p1: p0 + peca.comprimentoM }
    T.plano.push(e)
    return e
  }
  function decidir(T, id, k) {
    const it = porK.get(k), opcao = opcaoPedida(id, it)
    const e = anexar(T, id, k, opcao, ultimo(T).lap + (k === 0 ? 1 : 0))
    T.confirmado[it.id] = opcao
    if (it.ramo === 2) T.confirmadoTrajeto = opcao
    if (it.ramo === 0) T.confirmadoDoca = opcao === 'doca'
    if (it.ramo < 2) patios[it.ramo].ativa[id] = opcao !== 'principal'
    prepararParada(T, id, e)
    evento('decisao', id, { ramo: it.id, opcao })
    return e
  }
  function prepararParada(T, id, e) {
    T.parada = null
    const it = e.item
    if (it.tipo !== 'ramo' || it.ramo > 1) return
    if (id === 'B' && e.opcao === 'doca') T.parada = { e, tipo: 'doca', rotulo: 'Doca', atendida: false }
    else if (id === 'A' && e.opcao === 'desvio' && patios[it.ramo].pedido.parar) { T.parada = { e, tipo: 'estacao', rotulo: patios[it.ramo].nome, atendida: false }; patios[it.ramo].ativa.parar = true; patios[it.ramo].atendida = false }
    else if (id === 'A') patios[it.ramo].ativa.parar = false
  }
  const alvoParada = (T, id) => T.parada ? T.parada.e.p0 + T.parada.e.peca.comprimentoM / 2 + comp(id) / 2 : Infinity

  // ---------------------------------------------------------------- estado inicial
  function opcaoInicial(id, it) {
    if (it.tipo !== 'ramo') return null
    if (id === 'B' && it.ramo === 0) return escolha.doca ? 'doca' : patios[0].modo === 'auto' ? (automatico && !patios[0].pedido.A ? 'desvio' : 'principal') : patios[0].modo
    if (id === 'A' && it.ramo < 2) return patios[it.ramo].pedido.A ? 'desvio' : 'principal'
    if (it.ramo === 2) return escolha.trajeto[id]
    return 'principal'
  }
  function inicial() {
    const trens = {}
    for (const t of mapa.trens) {
      const id = t.id, r0 = mod(t.s0 - REF0, LREF) + REF0
      let k = ciclo.findIndex(it => r0 >= it.ref0M - EPS && r0 < it.ref1M - EPS)
      if (k < 0) k = N - 1
      const it = ciclo[k], op = opcaoInicial(id, it), pc = pecaDe(it, op)
      const d = (r0 - it.ref0M) / (it.ref1M - it.ref0M) * pc.comprimentoM
      const T = { id, p: d, v: Math.min(t.vInicialKmh, F.maxKmh) * KMH, vAlvo: Math.min(t.vAlvoKmh, F.maxKmh), voltas: 0, prevOcc: new Set(), reservados: new Set(), esperaAtual: 0, esperaMax: 0, esperaTotal: 0, esperas: 0, situacao: 'andando', motivo: null, limite: Infinity, bloqueio: null, plano: [], confirmado: {}, parada: null, pausaS: 0, pausaRotulo: null, passagens: {}, confirmadoTrajeto: escolha.trajeto[id], confirmadoDoca: false }
      T.plano.push({ k, lap: 0, opcao: op, peca: pc, item: it, p0: 0, p1: pc.comprimentoM })
      if (it.tipo === 'ramo') { T.confirmado[it.id] = op; prepararParada(T, id, T.plano[0]) }
      // histórico: peças anteriores com as opções padrão, até cobrir o corpo inteiro
      let kk = k, p1 = 0, lap = 0
      while (-p1 < comp(id) + FC + 40 + d) {
        kk = (kk + N - 1) % N; if (kk === N - 1) lap--
        const itx = ciclo[kk], opx = itx.tipo === 'ramo' ? (itx.ramo === 2 ? escolha.trajeto[id] : 'principal') : null, pcx = pecaDe(itx, opx)
        T.plano.unshift({ k: kk, lap, opcao: opx, peca: pcx, item: itx, p0: p1 - pcx.comprimentoM, p1 })
        p1 -= pcx.comprimentoM
      }
      trens[id] = T
    }
    const dono = Object.fromEntries(mapa.blocos.map(b => [b.id, null]))
    const agulhas = Object.fromEntries(mapa.agulhas.map(a => [a.id, { posicao: null, trem: null, ocupada: false, passagens: Object.fromEntries(ids.map(i => [i, 0])) }]))
    return { t: 0, pausado: false, trens, dono, agulhas, eventos: [], historico: [], violacoes: 0, emParalelo: 0, parados: 0, bloqueio: false }
  }
  function validarInicio(e) {
    for (const id of ids) {
      const T = e.trens[id]
      for (const b of ocupados(id, T)) { if (e.dono[b] && e.dono[b] !== id) throw new RangeError(`início inseguro: ${e.dono[b]} e ${id} ocupam ${b}`); e.dono[b] = id }
      T.prevOcc = ocupados(id, T)
    }
  }
  const evento = (tipo, trem, extra = {}) => { const ev = { t: +sim.t.toFixed(3), tipo, trem, ...extra }; sim.eventos.push(ev); sim.historico.push(ev); if (sim.historico.length > HISTORICO) sim.historico.shift() }

  // ---------------------------------------------------------------- reserva
  function estender(T, id, alcance) {
    // anexa trechos comuns enquanto o plano não cobre o alcance; um ramo só é anexado ao reservar o bloco de entrada
    for (let g = 0; g < 12 && ultimo(T).p1 - T.p < alcance; g++) {
      const k = proximoItem(T), it = porK.get(k)
      if (it.tipo === 'ramo') break
      anexar(T, id, k, null, ultimo(T).lap + (k === 0 ? 1 : 0))
    }
  }
  function candidatos(T) {
    const lista = [], visto = new Set()
    for (const e of T.plano) {
      if (e.p1 <= T.p) continue
      for (const b of e.peca.blocos) {
        const ini = e.p0 + b.a
        if (ini <= T.p + EPS || visto.has(b.id)) continue
        visto.add(b.id); lista.push({ id: b.id, de: ini - T.p })
      }
    }
    return lista.sort((x, y) => x.de - y.de)
  }
  function liberar(id) {
    const T = sim.trens[id], occ = ocupados(id, T)
    for (const b of occ) { if (sim.dono[b] && sim.dono[b] !== id) { sim.violacoes++; evento('violacao', id, { bloco: b, com: sim.dono[b] }) } else sim.dono[b] = id }
    for (const b of T.prevOcc) if (!occ.has(b)) { if (sim.dono[b] === id) sim.dono[b] = null; T.reservados.delete(b); evento('saiu', id, { bloco: b }) }
    for (const b of occ) if (!T.prevOcc.has(b)) { T.reservados.delete(b); evento('entrou', id, { bloco: b }); for (const ag of mapa.agulhas.filter(a => a.bloco === b)) sim.agulhas[ag.id].passagens[id]++ }
    T.prevOcc = occ
    // poda do histórico: só fica o que a cauda ainda pode tocar
    const corte = T.p - Math.max(comp(id), comprimentoM(MAX_VAGOES)) - FC - FOLGA_HISTORICO_M // vale o maior trem possível: aumentar a composição não pode pedir histórico já podado
    while (T.plano.length > 2 && T.plano[0].p1 < corte) T.plano.shift()
  }
  const lap0 = id => sim.trens[id].plano.find(e => e.k === 0)
  // Antes de conceder a saída do desvio ou da doca, consulte a via
  // principal. Uma autorização já concedida permanece até a cauda sair.
  function preferenciaNaSaida(T, bloco, distancia) {
    if (bloco !== 'S0' && bloco !== 'S1') return null
    const i = Number(bloco[1])
    const ramo = T.plano.find(e => e.item.ramo === i && e.p1 > T.p)
    if (!ramo || ramo.opcao === 'principal') return null
    const outro = T.id === 'A' ? 'B' : 'A', O = sim.trens[outro]
    const via = O.plano.find(e => e.k === ramo.k && e.p1 > O.p)
    if (via) return via.opcao === 'principal' ? outro : null
    // Preserve a janela de ultrapassagem quando o trem da principal
    // ainda se aproxima da entrada. Não bloqueie por uma volta inteira.
    if (proximoItem(O) !== ramo.k || !O.vAlvo || opcaoPedida(outro, ramo.item) !== 'principal') return null
    const falta = ultimo(O).p1 - O.p + ramo.item.opcoes.principal.comprimentoM - 30
    const chegada = falta / (O.vAlvo * KMH)
    return chegada <= 40 && chegada <= distancia / Math.max(T.vAlvo * KMH, .5) + 32 ? outro : null
  }
  function reservar(id) {
    const T = sim.trens[id], occ = T.prevOcc
    const horizonte = dFreio(Math.max(T.v, T.vAlvo * KMH)) + MARGEM + F.horizonteExtraM
    T.limite = Infinity; T.bloqueio = null
    estender(T, id, Math.max(horizonte + 80, 650))
    for (let volta = 0; volta < 8; volta++) {
      let recomecar = false
      for (const { id: bid, de } of candidatos(T)) {
        // Durante o embarque, reserve apenas até a plataforma, inclusive
        // quando a locomotiva estiver perto da saída com oito vagões.
        if (de > horizonte || (id === 'A' && de > limiteParada(id, T))) break
        if (occ.has(bid)) continue
        const d = sim.dono[bid] || preferenciaNaSaida(T, bid, de)
        if (d === id) continue
        if (d) { T.limite = Math.max(0, de - MARGEM); T.bloqueio = { bloco: bid, por: d, de }; break }
        if (T.vAlvo <= 0) break
        sim.dono[bid] = id; T.reservados.add(bid); evento('reservou', id, { bloco: bid })
        const k = proximoItem(T), it = porK.get(k)
        if (it.tipo === 'ramo' && bid === it.entrada && ultimo(T).k !== k) { decidir(T, id, k); estender(T, id, horizonte + 80); recomecar = true; break }
      }
      if (!recomecar) break
    }
  }
  function prioridade(id) {
    const T = sim.trens[id], c = candidatos(T)
    return [-T.esperaAtual, c.length ? c[0].de : Infinity, T.passagensTotal || 0, ids.indexOf(id)]
  }

  // ---------------------------------------------------------------- passo
  function limiteParada(id, T) {
    if (T.pausaS > 0) return 0
    if (T.parada && !T.parada.atendida) return Math.max(0, alvoParada(T, id) - T.p)
    return Infinity
  }
  function preparar(dt) {
    for (const id of ids) {
      const T = sim.trens[id]
      if (T.pausaS > 0) { T.pausaS = T.pausaS <= dt + 1e-8 ? 0 : T.pausaS - dt; if (T.pausaS === 0) { evento('parada-fim', id, { local: T.pausaRotulo }); T.pausaRotulo = null } }
    }
    for (const id of ids) {
      const T = sim.trens[id]
      if (T.parada && !T.parada.atendida && T.pausaS <= 0) {
        const falta = alvoParada(T, id) - T.p
        if (falta < -1) T.parada = null
        else if (falta < 0.01) { T.parada.atendida = true; T.pausaS = F.paradaS; T.pausaRotulo = T.parada.rotulo; if (T.parada.tipo === 'estacao') patios[T.parada.e.item.ramo].atendida = true; evento('parada-inicio', id, { local: T.parada.rotulo, segundos: F.paradaS }) }
      }
    }
  }
  function passo(dt) {
    preparar(dt)
    sim.eventos.length = 0
    const ordem = ids.slice().sort((a, b) => { const x = prioridade(a), y = prioridade(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0 })
    for (const id of ids) liberar(id)
    for (const id of ordem) reservar(id)
    for (const id of ids) {
      const T = sim.trens[id], alvoMs = Math.min(T.vAlvo, F.maxKmh) * KMH
      const parada = limiteParada(id, T)
      const teto = Math.sqrt(2 * PLAN * Math.max(0, Math.min(T.limite, parada)))
      const alvo = Math.min(alvoMs, teto), antes = T.v
      if (T.v < alvo) T.v = Math.min(alvo, T.v + ACEL * dt)
      else if (T.v > alvo) T.v = Math.max(alvo, T.v - FREIO * dt)
      let ds = Math.min(T.v * dt, parada)
      if (ds === parada) T.v = 0
      if (T.bloqueio && ds > T.bloqueio.de - 0.2) { ds = Math.max(0, T.bloqueio.de - 0.2); T.v = Math.min(T.v, ds / dt) }
      const e0 = T.plano.find(e => T.p >= e.p0 && T.p < e.p1)
      T.p += ds
      const e1 = T.plano.find(e => T.p >= e.p0 && T.p < e.p1)
      if (e1 && e1 !== e0 && e1.k === 0 && e0) { T.voltas++; evento('volta', id, { voltas: T.voltas }) }
      const limitado = T.bloqueio && teto < alvoMs - 1e-6, operador = T.vAlvo <= 0
      const esperando = !operador && T.v < 0.25 && !!T.bloqueio
      if (esperando) { if (T.esperaAtual === 0) { T.esperas++; evento('espera-inicio', id, { bloco: T.bloqueio.bloco, por: T.bloqueio.por }) } T.esperaAtual += dt; T.esperaTotal += dt; T.esperaMax = Math.max(T.esperaMax, T.esperaAtual) }
      else if (T.esperaAtual > 0) { evento('espera-fim', id, { duracao: +T.esperaAtual.toFixed(2) }); T.esperaAtual = 0 }
      T.situacao = operador && T.v < 0.05 ? 'parado-operador' : esperando ? 'esperando' : (T.v < antes - 1e-9 || (limitado && T.v > alvo + 1e-6)) ? 'freando' : T.v > antes + 1e-9 ? 'acelerando' : 'andando'
      T.motivo = operador && T.v < 0.3 ? { codigo: 'parado-pelo-operador', texto: `${info[id].nome}: parado pelo operador.`, por: null, bloco: null }
        : limitado && T.bloqueio ? { codigo: 'bloco-ocupado', texto: `${info[id].nome} reduz: o bloco ${nomeBloco(T.bloqueio.bloco)} está com o trem ${T.bloqueio.por}.`, por: T.bloqueio.por, bloco: T.bloqueio.bloco } : null
    }
    const ocup = Object.fromEntries(ids.map(id => [id, ocupados(id, sim.trens[id])]))
    for (const b of mapa.blocos) { const q = ids.filter(id => ocup[id].has(b.id)); if (q.length > 1) { sim.violacoes++; evento('violacao', q[0], { bloco: b.id, com: q[1] }) } }
    sim.emParalelo += ocup.A.has('P03') && ocup.B.has('D03') ? dt : 0
    for (const a of mapa.agulhas) {
      const g = sim.agulhas[a.id], dono = sim.dono[a.bloco], ocupada = ids.some(id => ocup[id].has(a.bloco))
      if (dono) {
        const e = sim.trens[dono].plano.filter(x => x.item.ramo === a.ramo).at(-1)
        const alvo = e?.opcao ?? null
        if (alvo && g.posicao !== alvo && (!ocupada || g.posicao === null || g.trem === dono)) { g.posicao = alvo; g.trem = dono; evento('agulha', dono, { agulha: a.id, posicao: g.posicao }) }
      } else if (g.posicao === null) { g.posicao = a.padrao; g.trem = ids[0] }
      g.ocupada = ocupada
    }
    const querAndar = ids.filter(id => sim.trens[id].vAlvo > 0 && !sim.trens[id].pausaS)
    sim.parados = querAndar.length && querAndar.every(id => sim.trens[id].v < 0.05) ? sim.parados + dt : 0
    if (sim.parados > F.limiteBloqueioS && !sim.bloqueio) { sim.bloqueio = true; evento('bloqueio-mutuo', querAndar[0]) }
    sim.t += dt
  }
  const nomeBloco = id => mapa.blocos.find(b => b.id === id)?.nome?.toLowerCase() ?? id

  // ---------------------------------------------------------------- sinais, estado
  function aspectos() {
    const out = []
    for (const s of mapa.sinais) {
      const dono = sim.dono[s.bloco]
      let appr = null, melhor = Infinity
      for (const id of ids) {
        const T = sim.trens[id]
        if (T.prevOcc.has(s.bloco)) continue
        const c = candidatos(T).find(x => x.id === s.bloco)
        // trem ainda sem o ramo no plano: a distância até o fim do plano (entrada do ramo) vale para as entradas
        const de = c?.de ?? (entradaDoRamo[porKramo(s.bloco)] === s.bloco ? ultimo(T).p1 - 3 - T.p : Infinity)
        if (de < melhor && de < 600) { melhor = de; appr = id }
      }
      let aspecto = 'livre'
      if (appr) { if ((dono && dono !== appr) || sim.trens[appr].bloqueio?.bloco === s.bloco) aspecto = 'pare'; else if (sim.trens[appr].bloqueio) aspecto = 'atencao' }
      else if (dono) aspecto = 'pare'
      out.push({ id: s.id, bloco: s.bloco, rota: s.rota, tipo: s.tipo, aspecto, trem: appr, x: s.x, z: s.z, y: s.y ?? 0, rotacaoY: s.rotacaoY })
    }
    return out
  }
  const porKramo = bid => ramos.find(({ it }) => it.entrada === bid || it.saida === bid)?.it.id
  function trajetoDe(T) {
    return {
      amostra(o) {
        const pl = T.plano
        let i = pl.length - 1
        while (i > 0 && pl[i].p0 > o) i--
        const e = pl[i]
        return e.peca.amostra(Math.min(Math.max(o - e.p0, 0), e.peca.comprimentoM))
      },
      referencia: o => refDaPosicao(T, o)
    }
  }
  function frenteEm(T) {
    const bs = blocosDe(T, [T.p - 0.01, T.p])
    return [...bs][0] ?? null
  }
  function snapshot() {
    return {
      t: +sim.t.toFixed(4), pausado: sim.pausado,
      trens: ids.map(id => {
        const T = sim.trens[id], ref = refDaPosicao(T), e = T.plano.find(x => T.p >= x.p0 && T.p <= x.p1) ?? ultimo(T)
        const ob = {
          id, nome: info[id].nome, comprimento: comp(id), s: mod(ref, LREF), odometro: T.p, v: T.v / KMH, vMs: T.v, vAlvo: T.vAlvo, voltas: T.voltas, situacao: T.situacao,
          motivo: T.motivo ? { ...T.motivo } : null, espera: { atual: +T.esperaAtual.toFixed(3), max: +T.esperaMax.toFixed(3), total: +T.esperaTotal.toFixed(3), vezes: T.esperas },
          ocupa: [...T.prevOcc], reservados: [...T.reservados], frenteEm: frenteEm(T), trajeto: trajetoDe(T),
          peca: e.peca.id, ramo: e.item.tipo === 'ramo' ? e.item.id : null, opcao: e.opcao,
          escolhas: { ...T.confirmado }
        }
        if (T.pausaS > 0) { const q = { local: T.pausaRotulo, segundos: Math.ceil(T.pausaS - 1e-9), total: F.paradaS, restante: T.pausaS }; ob.parada = q; ob.embarque = { estacao: q.local, segundos: q.segundos }; if (T.parada?.tipo === 'doca') ob.doca = q }
        return ob
      }),
      blocos: mapa.blocos.map(b => ({ id: b.id, nome: b.nome, dono: sim.dono[b.id], ocupadoPor: ids.filter(id => sim.trens[id].prevOcc.has(b.id)) })),
      agulhas: mapa.agulhas.map(a => ({ id: a.id, bloco: a.bloco, x: a.x, z: a.z, rotacaoY: a.rotacaoY, posicao: sim.agulhas[a.id].posicao, trem: sim.agulhas[a.id].trem, ocupada: !!sim.agulhas[a.id].ocupada, passagens: { ...sim.agulhas[a.id].passagens } })),
      sinais: aspectos(), eventos: sim.eventos.slice(), historico: sim.historico.slice(), violacoes: sim.violacoes, bloqueio: sim.bloqueio, emParaleloS: +sim.emParalelo.toFixed(3)
    }
  }
  const leitura = () => ({ t: sim.t, trens: Object.fromEntries(ids.map(id => [id, { s: sim.trens[id].p, vMs: sim.trens[id].v, vAlvo: sim.trens[id].vAlvo, ocupa: sim.trens[id].prevOcc }])) })

  function partida() {
    for (const pt of patios) { pt.ativa = { A: false, B: false, parar: false }; pt.atendida = false }
  }
  function reiniciar() {
    partida()
    sim = inicial()
    const b = sim.trens.B.plano.find(e => e.item.ramo === 0 && e.p0 <= sim.trens.B.p && sim.trens.B.p <= e.p1)
    if (b) patios[0].ativa.B = b.opcao !== 'principal'
    validarInicio(sim)
    for (const id of ids) liberar(id)
    for (const id of ids) reservar(id)
    for (const id of ids) { const T = sim.trens[id]; if (T.limite !== Infinity) T.v = Math.min(T.v, Math.sqrt(2 * PLAN * Math.max(0, T.limite))) }
    sim.eventos.length = 0
    return snapshot()
  }
  reiniciar()

  // ---------------------------------------------------------------- composições
  const modelos = Object.fromEntries(mapa.trens.map(t => [t.id, t.composicao.slice()]))
  function ajustarComposicao(id, tipos, metros) {
    const t = info[id], anterior = t.comprimentoM, T = sim.trens[id]
    if (metros > anterior && ids.some(outro => {
      if (outro === id) return false
      const O = sim.trens[outro]
      // distância ao outro trem pelo plano de referência da volta
      return mod(refDaPosicao(T) - refDaPosicao(O), LREF) < metros + FC + MARGEM + dFreio(O.v)
    })) return false
    t.comprimentoM = metros
    if (metros > anterior && [...ocupados(id, T)].some(b => sim.dono[b] && sim.dono[b] !== id)) { t.comprimentoM = anterior; return false }
    t.composicao.splice(0, t.composicao.length, ...tipos)
    liberar(id)
    return true
  }
  function aplicarVagoes() {
    for (const [id, n] of pedidosVagoes) {
      if (!ajustarComposicao(id, modelos[id].slice(0, n), comprimentoM(n))) continue
      pedidosVagoes.delete(id)
    }
  }

  const api = {
    ids, fisica: F, mapa,
    atualizar(dt, aoPasso) {
      if (!Number.isFinite(dt) || dt < 0) throw new RangeError('dt deve ser um número ≥ 0')
      if (pedidosVagoes.size) aplicarVagoes()
      if (sim.pausado || dt === 0) { sim.eventos.length = 0; return }
      let resto = Math.min(dt, F.dtMaximo); const todos = []
      while (resto > EPS) { const h = Math.min(F.passoMax, resto); passo(h); todos.push(...sim.eventos); resto -= h; if (aoPasso) { const ev = sim.eventos.slice(); aoPasso(h, leitura()); sim.eventos.length = 0; sim.eventos.push(...ev) } }
      sim.eventos.length = 0; sim.eventos.push(...todos)
    },
    lerTrens: leitura, obterEstado: snapshot,
    definirVelocidade(id, kmh) {
      if (!ids.includes(id)) throw new RangeError(`trem desconhecido: ${String(id)}`)
      if (!Number.isFinite(kmh) || kmh < 0 || kmh > F.maxKmh) throw new RangeError(`a velocidade deve estar entre 0 e ${F.maxKmh} km/h`)
      sim.trens[id].vAlvo = kmh
    },
    pausar(v) { sim.pausado = v === undefined ? !sim.pausado : !!v; return sim.pausado },
    reiniciar() {
      return reiniciarComVagoes()
    },
    ajustarComposicao,
    definirVagoes(id, n) {
      if (!ids.includes(id) || !Number.isInteger(n) || n < 1 || n > MAX_VAGOES) throw RangeError('Composição inválida')
      pedidosVagoes.set(id, n); aplicarVagoes()
      return !pedidosVagoes.has(id)
    },
    pendenteVagoes: id => pedidosVagoes.get(id),
    get automatico() { return automatico }, automatizar(v) { automatico = !!v },
    configurar(i, campo, valor) {
      const p = patios[i]
      if (!p || !['A', 'B', 'parar'].includes(campo)) throw new RangeError('Opção inválida')
      if (campo === 'B') { if (!['auto', 'principal', 'desvio'].includes(valor)) throw new RangeError('Via inválida'); p.modo = valor; p.pedido.B = valor === 'desvio' }
      else p.pedido[campo] = !!valor
      if (campo === 'parar' && valor) p.pedido.A = true
      if (campo === 'A' && !valor) p.pedido.parar = false
    },
    configurarTrajeto(id, valor) {
      if (!ids.includes(id) || !['curto', 'longo'].includes(valor)) throw new RangeError('Trajeto inválido')
      escolha.trajeto[id] = valor
    },
    configurarDoca(valor) { escolha.doca = !!valor },
    // O que vale agora (confirmado na última decisão de cada trem) e o que aguarda a próxima passagem.
    escolhas() {
      const T = sim.trens
      const trajeto = Object.fromEntries(ids.map(id => [id, { pedido: escolha.trajeto[id], confirmado: T[id].confirmadoTrajeto, pendente: escolha.trajeto[id] !== T[id].confirmadoTrajeto ? escolha.trajeto[id] : null }]))
      const doca = { pedido: escolha.doca, confirmado: T.B.confirmadoDoca, pendente: escolha.doca !== T.B.confirmadoDoca ? escolha.doca : null }
      return { trajeto, doca }
    },
    _interno: () => sim
  }
  function reiniciarComVagoes() {
    for (const [id, n] of pedidosVagoes) { const t = info[id]; t.composicao.splice(0, t.composicao.length, ...modelos[id].slice(0, n)); t.comprimentoM = comprimentoM(n) }
    pedidosVagoes.clear()
    return reiniciar()
  }
  return api
}
