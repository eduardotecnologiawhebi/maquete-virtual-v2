// Núcleo comum dos dois cenários: simulação por BLOCOS com reserva exclusiva, frenagem progressiva e sem teleporte.
// Sem DOM, sem three, sem relógio, sem armazenamento. Funciona em Node. Unidades: metros, segundos; km/h só nas entradas e no estado exposto.
//
// MODELO
//   • Cada trem anda numa volta fechada de `voltaM` metros. `s` é a posição da FRENTE (ponta da locomotiva) na volta, em [0, voltaM).
//     O corpo ocupa [s − comprimento − folgaCauda, s]. O bloco só é liberado quando a ÚLTIMA unidade saiu dele (mais a folga).
//   • Um bloco (mapa.blocos) tem intervalos circulares por trem; pode ser compartilhado. Cada bloco tem no máximo um DONO por vez.
//   • Reserva: o trem reserva, na ordem, os blocos que ainda não ocupa, dentro do horizonte (distância de frenagem + margem + 20 m).
//     A reserva é contígua a partir do bloco ocupado: o trem nunca “segura um e espera outro” fora da ordem, então não há bloqueio mútuo
//     entre trens que seguem no mesmo sentido; num trecho único em sentidos opostos o trecho é UM bloco só (tudo ou nada).
//   • O primeiro bloco da frente que pertence a outro limita a autorização: o trem freia para parar `margemParadaM` antes da entrada, com
//     desaceleração de planejamento = 75 % do freio máximo (frenagem progressiva, começa longe). Nada de parada brusca nem teleporte.
//   • Desempate de reservas simultâneas: quem espera há mais tempo; depois quem está mais perto; depois quem passou menos; depois o id.
//   • Trem parado pelo operador (velocidade 0) segura os blocos que ocupa e não faz novas reservas.
// ESTADO (obterEstado) — compatível com poses.mjs (trens[].id, comprimento, s) e com despacho.mjs (v e vAlvo em km/h)
//   { t, pausado, trens:[{ id, nome, comprimento, s, v (km/h), vMs, vAlvo (km/h), voltas, situacao, motivo, espera:{atual,max,total,vezes},
//       ocupa:[blocos], reservados:[blocos] }], blocos:[{ id, dono, ocupadoPor:[ids] }],
//     agulhas:[{ id, bloco, posicao, trem, ocupada, passagens:{A,B} }], sinais:[{ id, bloco, rota, tipo, aspecto, trem }],
//     eventos:[…do último atualizar], historico:[…últimos 60], violacoes:n }
// SITUAÇÕES: 'andando' | 'acelerando' | 'freando' | 'esperando' | 'parado-operador'
// MOTIVO (null ou { codigo:'bloco-ocupado'|'parado-pelo-operador', texto, por, bloco })
export const FISICA = Object.freeze({ acelKmhS: 4, freioKmhS: 8, passoMax: 0.05, maxKmh: 40, planejamento: 0.75, horizonteExtraM: 20, dtMaximo: 5, limiteBloqueioS: 90 })
const KMH = 1 / 3.6, EPS = 1e-9
const mod = (a, n) => ((a % n) + n) % n
const HISTORICO = 60

export function criarNucleo(mapa, opcoes = {}) {
  const F = { ...FISICA, ...opcoes.fisica }
  const ACEL = F.acelKmhS * KMH, FREIO = F.freioKmhS * KMH, PLAN = F.planejamento * FREIO
  const { margemParadaM: MARGEM, folgaCaudaM: FC } = mapa.limites
  const ids = mapa.trens.map(t => t.id), info = Object.fromEntries(mapa.trens.map(t => [t.id, t]))
  const V = Object.fromEntries(ids.map(id => [id, mapa.rotas[id].voltaM]))
  const blocos = mapa.blocos, porId = Object.fromEntries(blocos.map(b => [b.id, b]))
  const usados = Object.fromEntries(ids.map(id => [id, blocos.filter(b => b.uso[id]?.length)]))
  const ordemRota = Object.fromEntries(ids.map(id => [id, usados[id].slice().sort((a, b) => mod(a.uso[id][0].inicio, V[id]) - mod(b.uso[id][0].inicio, V[id]))]))
  const dFreio = v => v * v / (2 * PLAN)
  const ignorar = new Set(opcoes.sinaisSemAvanco ? ['avanco'] : [])

  let sim
  const sobrepoe = (a, b, n) => mod(b.inicio - a.inicio, n) < a.comp - EPS || mod(a.inicio - b.inicio, n) < b.comp - EPS
  const corpo = (id, T) => ({ inicio: mod(T.s - info[id].comprimentoM - FC, V[id]), comp: info[id].comprimentoM + FC })
  const ocupa = (id, T, b) => (!b.ativo || b.ativo(id)) && b.uso[id].some(iv => sobrepoe(corpo(id, T), iv, V[id]))
  const entrada = (id, T, b) => b.ativo && !b.ativo(id) ? Infinity : Math.min(...b.uso[id].map(iv => mod(iv.inicio - T.s, V[id])))
  const ocupados = (id, T) => usados[id].filter(b => ocupa(id, T, b)).map(b => b.id)

  function inicial() {
    const trens = {}
    for (const t of mapa.trens) trens[t.id] = { s: mod(t.s0, V[t.id]), v: Math.min(t.vInicialKmh, F.maxKmh) * KMH, vAlvo: Math.min(t.vAlvoKmh, F.maxKmh), voltas: 0, prevOcc: new Set(), reservados: new Set(), esperaAtual: 0, esperaMax: 0, esperaTotal: 0, esperas: 0, situacao: 'andando', motivo: null, limite: Infinity, passagens: {} }
    const dono = Object.fromEntries(blocos.map(b => [b.id, null]))
    const agulhas = Object.fromEntries((mapa.agulhas || []).map(a => [a.id, { posicao: null, trem: null, passagens: Object.fromEntries(ids.map(i => [i, 0])) }]))
    return { t: 0, pausado: false, trens, dono, agulhas, sinais: [], eventos: [], historico: [], violacoes: 0, emParalelo: 0, parados: 0, bloqueio: false }
  }
  function validarInicio(e) {
    for (const id of ids) {
      const T = e.trens[id]
      for (const b of ocupados(id, T)) { if (e.dono[b] && e.dono[b] !== id) throw new RangeError(`início inseguro: os trens ${e.dono[b]} e ${id} ocupam o bloco ${b}`); e.dono[b] = id }
      T.prevOcc = new Set(ocupados(id, T))
    }
  }
  const evento = (tipo, trem, extra = {}) => { const ev = { t: +sim.t.toFixed(3), tipo, trem, ...extra }; sim.eventos.push(ev); sim.historico.push(ev); if (sim.historico.length > HISTORICO) sim.historico.shift() }

  // 1ª parte: atualiza a ocupação, marca como dono quem está dentro e libera o que a cauda já deixou para trás
  function liberar(id) {
    const T = sim.trens[id], occ = new Set(ocupados(id, T))
    for (const b of occ) { if (sim.dono[b] && sim.dono[b] !== id) { sim.violacoes++; evento('violacao', id, { bloco: b, com: sim.dono[b] }) } else sim.dono[b] = id }
    for (const b of T.prevOcc) if (!occ.has(b)) { if (sim.dono[b] === id) sim.dono[b] = null; T.reservados.delete(b); evento('saiu', id, { bloco: b }) }
    for (const b of occ) if (!T.prevOcc.has(b)) { T.reservados.delete(b); evento('entrou', id, { bloco: b }); for (const ag of (mapa.agulhas || []).filter(a => a.bloco === b)) sim.agulhas[ag.id].passagens[id]++ }
    T.prevOcc = occ
  }
  // 2ª parte (na ordem de prioridade): reserva os blocos da frente e calcula o limite de parada
  function reservar(id) {
    const T = sim.trens[id], occ = T.prevOcc
    const horizonte = dFreio(Math.max(T.v, T.vAlvo * KMH)) + MARGEM + F.horizonteExtraM
    const cand = usados[id].filter(b => !occ.has(b.id)).map(b => ({ b, de: entrada(id, T, b) })).sort((x, y) => x.de - y.de)
    T.limite = Infinity; T.bloqueio = null
    // preferência (ex.: o expresso reserva a agulha de volta se chegar até `toleranciaS` depois do cargueiro, que então espera no desvio).
    // Só vale se o outro trem também está perto (≤ 30 s) e se este chega em ≤ 25 s: nunca segura um bloco “por precaução” de longe.
    if (T.vAlvo > 0) for (const p of mapa.preferencias || []) {
      if ((p.ativa && !p.ativa()) || p.trem !== id || occ.has(p.bloco) || sim.dono[p.bloco]) continue
      const b = porId[p.bloco], meu = entrada(id, T, b) / Math.max(T.vAlvo * KMH, 0.5)
      let outro = Infinity
      for (const o of ids) if (o !== id && b.uso[o]?.length && !ocupa(o, sim.trens[o], b)) outro = Math.min(outro, entrada(o, sim.trens[o], b) / Math.max(sim.trens[o].vAlvo * KMH, 0.5))
      if (meu <= (p.horizonteS ?? 25) && outro <= 30 && meu <= outro + p.toleranciaS) { sim.dono[p.bloco] = id; T.reservados.add(p.bloco); evento('reservou', id, { bloco: p.bloco, preferencia: true }) }
    }
    for (const { b, de } of cand) {
      if (de > horizonte) break
      const d = sim.dono[b.id]
      if (d === id) continue
      if (d) { T.limite = Math.max(0, de - MARGEM); T.bloqueio = { bloco: b.id, por: d, de }; break }
      if (T.vAlvo > 0) { sim.dono[b.id] = id; T.reservados.add(b.id); evento('reservou', id, { bloco: b.id }) }
    }
  }

  function chaveDePrioridade(id) {
    const T = sim.trens[id], outros = ids.filter(o => o !== id)
    const contestados = usados[id].filter(b => !ocupa(id, T, b) && outros.some(o => b.uso[o]?.length))
    const de = contestados.length ? Math.min(...contestados.map(b => entrada(id, T, b))) : Infinity
    return [-T.esperaAtual, de, sim.trens[id].passagensTotal || 0, ids.indexOf(id)]
  }

  function passo(dt) {
    opcoes.preparar?.(sim.trens,dt)
    sim.eventos.length = 0
    const ordem = ids.slice().sort((a, b) => { const x = chaveDePrioridade(a), y = chaveDePrioridade(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0 })
    for (const id of ids) liberar(id)
    for (const id of ordem) reservar(id)
    for (const id of ids) {
      const T = sim.trens[id], alvoMs = Math.min(T.vAlvo, F.maxKmh) * KMH
      const parada = opcoes.limite?.(id,T) ?? Infinity
      const teto = Math.sqrt(2 * PLAN * Math.max(0, Math.min(T.limite,parada)))
      const alvo = Math.min(alvoMs, teto)
      const antes = T.v
      if (T.v < alvo) T.v = Math.min(alvo, T.v + ACEL * dt)
      else if (T.v > alvo) T.v = Math.max(alvo, T.v - FREIO * dt)
      let ds = Math.min(T.v * dt,parada)
      if(ds===parada)T.v=0
      if (T.bloqueio && ds > T.bloqueio.de - 0.2) { ds = Math.max(0, T.bloqueio.de - 0.2); T.v = Math.min(T.v, ds / dt) } // trava de segurança numérica: nunca atravessa a entrada
      const s1 = T.s + ds
      if (s1 >= V[id]) { T.voltas++; evento('volta', id, { voltas: T.voltas }) }
      T.s = mod(s1, V[id])
      const limitado = T.bloqueio && teto < alvoMs - 1e-6
      const operador = T.vAlvo <= 0
      const esperando = !operador && T.v < 0.25 && !!T.bloqueio
      if (esperando) { if (T.esperaAtual === 0) { T.esperas++; evento('espera-inicio', id, { bloco: T.bloqueio.bloco, por: T.bloqueio.por }) } T.esperaAtual += dt; T.esperaTotal += dt; T.esperaMax = Math.max(T.esperaMax, T.esperaAtual) }
      else if (T.esperaAtual > 0) { evento('espera-fim', id, { duracao: +T.esperaAtual.toFixed(2) }); T.esperaAtual = 0 }
      T.situacao = operador && T.v < 0.05 ? 'parado-operador' : esperando ? 'esperando' : (T.v < antes - 1e-9 || (limitado && T.v > alvo + 1e-6)) ? 'freando' : T.v > antes + 1e-9 ? 'acelerando' : 'andando'
      T.motivo = operador && T.v < 0.3 ? { codigo: 'parado-pelo-operador', texto: `${info[id].nome}: parado pelo operador.`, por: null, bloco: null }
        : limitado && T.bloqueio ? { codigo: 'bloco-ocupado', texto: `${info[id].nome} reduz: o bloco ${porId[T.bloqueio.bloco].nome} está com o trem ${T.bloqueio.por}.`, por: T.bloqueio.por, bloco: T.bloqueio.bloco } : null
    }
    // conferência de segurança depois do movimento: dois trens no mesmo bloco = violação
    const ocup = Object.fromEntries(ids.map(id => [id, new Set(ocupados(id, sim.trens[id]))]))
    for (const b of blocos) { const q = ids.filter(id => ocup[id].has(b.id)); if (q.length > 1) { sim.violacoes++; evento('violacao', q[0], { bloco: b.id, com: q[1] }) } }
    sim.emParalelo += (ocup.A?.has('P') && ocup.B?.has('D')) ? dt : 0
    // agulhas seguem o dono do bloco; só mudam com o bloco livre
    for (const a of mapa.agulhas || []) {
      const g = sim.agulhas[a.id], dono = sim.dono[a.bloco], ocupada = ids.some(id => ocup[id].has(a.bloco))
      // `posicaoPara(dono, s)` (opcional, usado pelo percurso em oito) decide a posição pelo cruzamento que o dono fará; nesse caso nunca troca sob a composição
      const alvo = dono ? (a.posicaoPara ? a.posicaoPara(dono, sim.trens[dono].s) : a.posicoes[dono]) : null
      if (dono && alvo && g.posicao !== alvo) { if (!ocupada || g.posicao === null || (g.trem === dono && !a.posicaoPara)) { g.posicao = alvo; g.trem = dono; evento('agulha', dono, { agulha: a.id, posicao: g.posicao }) } }
      else if (g.posicao === null) { g.posicao = a.posicoes[ids[0]]; g.trem = ids[0] }
      g.ocupada = ocupada
    }
    // detector de bloqueio mútuo: ninguém com ordem de andar se move por muito tempo
    const querAndar = ids.filter(id => sim.trens[id].vAlvo > 0)
    sim.parados = querAndar.length && querAndar.every(id => sim.trens[id].v < 0.05) ? sim.parados + dt : 0
    if (sim.parados > F.limiteBloqueioS && !sim.bloqueio) { sim.bloqueio = true; evento('bloqueio-mutuo', querAndar[0]) }
    sim.t += dt
  }

  function aspectos() {
    const out = []
    const seguinte = (id, b) => { const l = ordemRota[id], i = l.findIndex(x => x.id === b.id); return l[(i + 1) % l.length] }
    // sinal com `iv` (índice do intervalo): vale só para aquela entrada do bloco (o percurso em oito cruza o mesmo trecho duas vezes por volta)
    const soIntervalo = (b, iv) => iv === undefined ? b : { ...b, uso: Object.fromEntries(Object.entries(b.uso).map(([id, l]) => [id, l[iv] ? [l[iv]] : []])) }
    const proximoApos = (id, b, iv) => { // bloco cujo início vem logo depois do fim do intervalo `iv` de `b`
      const fim = mod(b.uso[id][iv].inicio + b.uso[id][iv].comp, V[id]); let melhor = null, d0 = Infinity
      for (const x of usados[id]) { if (x.id === b.id) continue; for (const j of x.uso[id]) { const d = mod(j.inicio - fim, V[id]); if (d < d0) { d0 = d; melhor = x } } }
      return melhor
    }
    const principal = {}
    for (const s of mapa.sinais) {
      const b = soIntervalo(porId[s.bloco], s.iv), q = s.rota === 'AB' ? ids : [s.rota]
      let appr = null, melhor = Infinity
      for (const id of q) { if (!b.uso[id]?.length) continue; const T = sim.trens[id]; if (ocupa(id, T, b)) continue; const de = entrada(id, T, b); if (de < melhor) { melhor = de; appr = id } }
      let aspecto = 'livre'
      const dono = sim.dono[b.id]
      if (appr) {
        const prox = s.iv === undefined ? seguinte(appr, b) : proximoApos(appr, porId[s.bloco], s.iv)
        if (dono && dono !== appr) aspecto = 'pare'
        else if (prox && prox.id !== b.id && sim.dono[prox.id] && sim.dono[prox.id] !== appr && prox.uso[appr]?.length) aspecto = 'atencao'
      } else if (dono) aspecto = 'pare'
      if (s.tipo === 'principal') principal[s.bloco + '|' + s.rota + '|' + s.iv] = aspecto
      out.push({ ...s, aspecto, trem: appr })
    }
    for (const s of out) if (s.tipo === 'avanco') { const p = principal[s.bloco + '|' + s.rota + '|' + s.iv]; s.aspecto = p === 'livre' || p === undefined ? 'livre' : 'atencao' }
    return out.map(({ id, bloco, rota, tipo, aspecto, trem, x, z, rotacaoY }) => ({ id, bloco, rota, tipo, aspecto, trem, x, z, rotacaoY }))
  }

  function snapshot() {
    return {
      t: +sim.t.toFixed(4), pausado: sim.pausado,
      trens: ids.map(id => { const T = sim.trens[id]; return { id, nome: info[id].nome, comprimento: info[id].comprimentoM, s: T.s, v: T.v / KMH, vMs: T.v, vAlvo: T.vAlvo, voltas: T.voltas, situacao: T.situacao, motivo: T.motivo ? { ...T.motivo } : null, espera: { atual: +T.esperaAtual.toFixed(3), max: +T.esperaMax.toFixed(3), total: +T.esperaTotal.toFixed(3), vezes: T.esperas }, ocupa: [...T.prevOcc], reservados: [...T.reservados] } }),
      blocos: blocos.map(b => ({ id: b.id, nome: b.nome, dono: sim.dono[b.id], ocupadoPor: ids.filter(id => sim.trens[id].prevOcc.has(b.id)) })),
      agulhas: (mapa.agulhas || []).map(a => ({ id: a.id, bloco: a.bloco, x: a.x, z: a.z, rotacaoY: a.rotacaoY, posicao: sim.agulhas[a.id].posicao, trem: sim.agulhas[a.id].trem, ocupada: !!sim.agulhas[a.id].ocupada, passagens: { ...sim.agulhas[a.id].passagens } })),
      sinais: aspectos(), eventos: sim.eventos.slice(), historico: sim.historico.slice(), violacoes: sim.violacoes, bloqueio: sim.bloqueio, emParaleloS: +sim.emParalelo.toFixed(3)
    }
  }

  const leitura = () => ({ t: sim.t, trens: Object.fromEntries(ids.map(id => [id, { s: sim.trens[id].s, vMs: sim.trens[id].v, vAlvo: sim.trens[id].vAlvo, ocupa: sim.trens[id].prevOcc }])) })

  function reiniciar() {
    sim = inicial(); validarInicio(sim)
    for (const id of ids) liberar(id)
    for (const id of ids) reservar(id) // reservas iniciais e limites
    // velocidade inicial nunca maior que a que permite parar antes do bloqueio
    for (const id of ids) { const T = sim.trens[id]; if (T.limite !== Infinity) T.v = Math.min(T.v, Math.sqrt(2 * PLAN * Math.max(0, T.limite))) }
    sim.eventos.length = 0
    return snapshot()
  }
  reiniciar()

  return {
    ids, fisica: F,
    // `aoPasso(h, leitura)` (opcional) roda depois de cada subpasso de até 0,05 s: serve a quem precisa ver cada instante (ex.: contar encontros).
    atualizar(dt, aoPasso) {
      if (!Number.isFinite(dt) || dt < 0) throw new RangeError('dt deve ser um número ≥ 0')
      if (sim.pausado || dt === 0) { sim.eventos.length = 0; return }
      let resto = Math.min(dt, F.dtMaximo); const todos = []
      while (resto > EPS) { const h = Math.min(F.passoMax, resto); passo(h); todos.push(...sim.eventos); resto -= h; if (aoPasso) { const ev = sim.eventos.slice(); aoPasso(h, leitura()); sim.eventos.length = 0; sim.eventos.push(...ev) } }
      sim.eventos.length = 0; sim.eventos.push(...todos)
    },
    // A nova cauda não pode entrar na reserva de outro trem, mesmo em pausa.
    ajustarComposicao(id,tipos,comprimentoM) {
      const t=info[id], anterior=t.comprimentoM
      if(comprimentoM>anterior&&ids.some(outro=>{
        if(outro===id)return false
        const atras=sim.trens[outro]
        return mod(sim.trens[id].s-atras.s,V[id])<comprimentoM+FC+MARGEM+dFreio(atras.v)
      }))return false
      t.comprimentoM=comprimentoM
      if(comprimentoM>anterior&&ocupados(id,sim.trens[id]).some(b=>sim.dono[b]&&sim.dono[b]!==id)){
        t.comprimentoM=anterior
        return false
      }
      t.composicao.splice(0,t.composicao.length,...tipos)
      liberar(id)
      return true
    },
    lerTrens: () => leitura(),
    obterEstado: snapshot,
    definirVelocidade(id, kmh) {
      if (!ids.includes(id)) throw new RangeError(`trem desconhecido: ${String(id)}`)
      if (!Number.isFinite(kmh) || kmh < 0 || kmh > F.maxKmh) throw new RangeError(`a velocidade deve estar entre 0 e ${F.maxKmh} km/h`)
      sim.trens[id].vAlvo = kmh
    },
    pausar(valor) { sim.pausado = valor === undefined ? !sim.pausado : !!valor; return sim.pausado },
    reiniciar,
    mapa
  }
}
