// Circulação da cena "Dois trens na ponte" com o percurso "Em oito" ligável e desligável AO VIVO. Sem DOM, sem Three.js, sem relógio.
// Reaproveita despacho.mjs (física, reserva do trecho comum, fila) e bridge-routes.js (geometria), sem alterá-los. Unidades: metros, segundos e km/h
// (posições para a cena em unidades de 3 m, como bridge-routes.js).
//
// MODELO
//   Os dois retornos (norte N, sul S) só coincidem no trecho comum (a ponte). Cada trem tem um CAMINHO HISTÓRICO: uma lista de peças
//   [externa(alça), comum, externa(alça), comum, ...] em metros de percurso acumulado σ (a frente do trem está em σ, a cauda em σ − comprimento,
//   cada vagão em σ − deslocamento). A alça de saída de cada travessia é escolhida (e gravada) na hora em que a reserva do trecho é concedida;
//   depois disso o trajeto sob a composição não muda mais. Os vagões seguem a locomotiva porque usam o MESMO caminho (σ menor).
//   Isso vale tanto no modo padrão (cada trem repete sua alça: o comportamento é o de despacho.mjs, idêntico passo a passo) quanto em oito.
//   despacho.mjs continua dono da física e da fila; a cada passo (<= 0,05 s) este módulo:
//     1. calcula, para cada trem, a velocidade-alvo efetiva = min(alvo do operador, limite de seguimento, 0 se a saída não está segura);
//     2. chama despacho.passo; 3. soma a distância percorrida a σ; 4. grava o trajeto do trem que recebeu a reserva;
//     5. ao passar do fim do trecho comum, troca o referencial (volta/aproximação) do trem para a alça de saída.
//   O alvo do operador (Parar/Retomar) fica em estado.trens[id].alvo; nada aqui o desfaz.
// REGRAS DE SEGURANÇA (só ativas quando há algo a proteger; em condições normais o modo padrão não muda nada)
//   • Reserva da saída: o trem só recebe a reserva se a alça de saída tem, a partir da agulha leste, espaço livre para o comprimento do trem + folga
//     + frenagem a partir da velocidade-alvo, contando a cauda de quem estiver nela (e supondo que quem está lá pode parar).
//   • Agulha leste: se o outro trem está PARADO com a cauda perto da agulha da outra alça, a reserva espera (e quem vai passar freia antes da agulha).
//   • Seguimento: na mesma alça o de trás nunca chega mais perto que MARGEM_SEGUIR_M da cauda do da frente (frenagem 8 km/h/s sobre a distância livre).
//   • Fila: quem tem outro trem à frente na mesma peça, perto da boca, não pode receber a reserva antes dele.
// EM OITO: pedirOito(estado, true|false) só grava a intenção. Cada decisão de saída (na concessão da reserva) usa a intenção do momento.
//   Ligado: quem chegou por uma alça sai pela outra. Par na mesma alça sem alternância em curso: o primeiro fica e o segundo troca (separação).
//   Desligado: cada trem fica na sua alça; se ambos estão na mesma, o primeiro a cruzar troca (última separação segura).
import { passo as passoD, KMH_PARA_MS, FREIO_KMH_S, PASSO_MAXIMO, MAX_KMH } from './despacho.mjs'
import { routes, bridgeState } from './bridge-routes.js'

export const M = 3 // metros por unidade
export const TRECHO_M = 150
export const ZONA_OESTE_M = 14.5, ZONA_AGULHA_M = 24, MARGEM_SEGUIR_M = 12, FOLGA_SAIDA_M = 12
export const LARGURA_VEICULO = 1.3, COMPRIMENTO_VEICULO = 5.4 // retângulo conservador (unidades) usado nas conferências físicas
const FREIO = FREIO_KMH_S * KMH_PARA_MS
const LOOPS = ['N', 'S'], opp = L => (L === 'N' ? 'S' : 'N')
const rotaDe = L => routes[L === 'N' ? 0 : 1]
const voltaM = L => rotaDe(L).comprimentoM
const bocaM = L => rotaDe(L).aproximacaoM
const externaM = L => voltaM(L) - TRECHO_M
const brakeM = kmh => { const v = Math.max(0, kmh) * KMH_PARA_MS; return v * v / (2 * FREIO) }
const ateABoca = tr => (tr.s <= tr.aproximacao ? tr.aproximacao - tr.s : tr.aproximacao + tr.volta - tr.s)
export const alvoDe = (S, id) => S.ex[id].alvo

// ---------------------------------------------------------------------------------------------------------------- criação
export function criarPonte(cenario, { oito = false } = {}) {
  const d = bridgeState(cenario)
  const ex = {}
  d.trens.forEach((t, i) => {
    const L = LOOPS[i], A = t.aproximacao, V = t.volta
    ex[t.id] = {
      id: t.id, frame: L, alvo: t.vAlvo, sigma: t.s, commit: d.dono === t.id ? { exit: L } : null, tag: oito ? 'oito' : 'fixo', ultima: null,
      pecas: [{ k: 'o', loop: L, a: A + TRECHO_M - V, len: V - TRECHO_M }, { k: 'c', loop: L, a: A, len: TRECHO_M }, { k: 'o', loop: L, a: A + TRECHO_M, len: V - TRECHO_M }],
      bloqueio: null, plano: null
    }
  })
  const S = { t: 0, d, ex, oito: { pedido: !!oito, transiente: null, sep: null }, ids: d.trens.map(t => t.id), eventos: [], historico: [] }
  for (const id of S.ids) ajustar(S.ex[id])
  return S
}

// ---------------------------------------------------------------------------------------------------------------- caminho
const idxDe = (ex, s) => { const p = ex.pecas; for (let i = p.length - 1; i >= 0; i--) if (s >= p[i].a - 1e-9) return i; return 0 }
function ajustar(ex) { // mantém pelo menos [atual, comum, externa] (ou [comum, externa, comum, externa]) à frente da frente do trem
  const p = ex.pecas
  while (p.length < idxDe(ex, ex.sigma) + 5) {
    const u = p.at(-1), fim = u.a + u.len
    if (u.k === 'o') p.push({ k: 'c', loop: u.loop, a: fim, len: TRECHO_M })
    else { const L = [...p].reverse().find(q => q.k === 'o').loop; p.push({ k: 'o', loop: L, a: fim, len: externaM(L) }) }
  }
}
function aparar(ex, comp) {
  const p = ex.pecas
  while (p.length > 4 && p[0].a + p[0].len < ex.sigma - comp - 60) p.shift()
}
function gravarSaida(ex, Z) { // o primeiro 'o' depois do próximo 'c' à frente passa a ser a alça Z; o resto à frente é refeito
  const p = ex.pecas, i = idxDe(ex, ex.sigma)
  let ic = i; while (p[ic].k !== 'c') ic++
  const c = p[ic]
  p.length = ic + 1
  p.push({ k: 'o', loop: Z, a: c.a + c.len, len: externaM(Z) })
  ajustar(ex)
}
function pontoEm(ex, s) {
  const p = ex.pecas
  let q = p[0]
  for (let i = p.length - 1; i >= 0; i--) if (s >= p[i].a - 1e-9) { q = p[i]; break }
  const u = (s - q.a) / M
  if (q.k === 'c') { const r = routes[0]; return r.route(r.inicioComum + u) }
  const r = rotaDe(q.loop)
  return r.route(r.fimComum + u)
}
// intervalos [ua, ub] (m, dentro da peça) ocupados pelo corpo do trem (frente σ, cauda σ − comprimento)
export function corpo(S, id) {
  const ex = S.ex[id], tr = S.d.trens.find(t => t.id === id), out = []
  const lo = ex.sigma - tr.comprimento, hi = ex.sigma
  for (const p of ex.pecas) {
    const a = Math.max(lo, p.a), b = Math.min(hi, p.a + p.len)
    if (b > a) out.push({ k: p.k, loop: p.loop, ua: a - p.a, ub: b - p.a, len: p.len })
  }
  return out
}
const parado = (S, id) => S.ex[id].alvo === 0 || S.d.trens.find(t => t.id === id).v < 0.3

// ---------------------------------------------------------------------------------------------------------------- decisões
function outro(S, id) { return S.ids.find(x => x !== id) }
export function escolherSaida(S, id) {
  const ex = S.ex[id], o = outro(S, id), on = S.oito.pedido
  const X = ex.frame, Y = o ? S.ex[o].frame : null, mesmo = X === Y
  let flip, efeito
  if (on) {
    if (!mesmo) { flip = true; efeito = { transiente: id } }
    else if (S.oito.transiente === o || S.oito.sep === o) { flip = true; efeito = { limpar: true } }
    else { flip = false; efeito = { sep: id } }
  } else { flip = mesmo; efeito = { limpar: true } }
  return { exit: flip ? opp(X) : X, flip, efeito }
}
function espacoLivre(S, id, L, ignorar) { // menor ua de quem está na alça L (exceto ignorar)
  let m = Infinity, por = null
  for (const j of S.ids) {
    if (j === ignorar) continue
    for (const iv of corpo(S, j)) if (iv.k === 'o' && iv.loop === L && iv.ua < m) { m = iv.ua; por = j }
  }
  return { espaco: m, por }
}
function plano(S, id) {
  const ex = S.ex[id], tr = S.d.trens.find(t => t.id === id)
  const e = escolherSaida(S, id), Z = e.exit
  for (const j of S.d.trens) { // agulha oeste: o outro trem, parado dentro da margem de parada da boca, impede a entrada convergente
    if (j.id === id || j.s > j.aproximacao || S.ex[j.id].frame === ex.frame) continue
    if (ateABoca(j) < ZONA_OESTE_M && parado(S, j.id)) return { ...e, ok: false, codigo: 'agulha', por: j.id, texto: `trem ${j.id} parado junto à agulha de entrada` }
  }
  const precisa = tr.comprimento + ZONA_AGULHA_M + FOLGA_SAIDA_M + brakeM(Math.min(ex.alvo, MAX_KMH) || MAX_KMH)
  const { espaco, por } = espacoLivre(S, id, Z, id)
  if (espaco < precisa) return { ...e, ok: false, codigo: 'saida', por, texto: `saída pela alça ${Z === 'N' ? 'norte' : 'sul'} sem espaço livre (${por ? 'trem ' + por : 'via'})` }
  const O = espacoLivre(S, id, opp(Z), id)
  if (O.por && O.espaco < ZONA_AGULHA_M && parado(S, O.por)) return { ...e, ok: false, codigo: 'agulha', por: O.por, texto: `trem ${O.por} parado perto da agulha de saída` }
  return { ...e, ok: true }
}
// Seguimento: distância (m) da frente do trem até a cauda do que está à frente no caminho já gravado (ou na peça atual, se nada foi gravado).
function folga(S, id) {
  const ex = S.ex[id], p = ex.pecas, i = idxDe(ex, ex.sigma)
  const gravado = !!ex.commit || p[i].k === 'c'
  let ate = i; if (gravado) { while (ate < p.length && p[ate].k !== 'c') ate++; ate = Math.min(p.length - 1, ate + 1) } // até a externa depois do comum
  let melhor = { gap: Infinity, por: null, naPeca: false, kind: null }, dist = 0
  for (let k = i; k <= ate; k++) {
    const q = p[k], u0 = k === i ? ex.sigma - q.a : 0
    if (q.k === 'o') {
      for (const j of S.ids) {
        if (j === id) continue
        for (const iv of corpo(S, j)) {
          if (iv.k !== 'o' || iv.loop !== q.loop) continue
          if (k === i && iv.ub < u0 - 1e-9) continue
          const g = dist + Math.max(0, iv.ua - u0)
          if (g < melhor.gap) melhor = { gap: g, por: j, naPeca: k === i, kind: 'seguir', frentePassou: iv.ub >= q.len - 1e-9 }
        }
      }
    }
    // agulha leste: outro trem parado com a cauda perto da junção da outra alça
    if (q.k === 'c' && ate > k && p[k + 1]?.k === 'o') {
      const Z = p[k + 1].loop, O = espacoLivre(S, id, opp(Z), id)
      if (O.por && O.espaco < ZONA_AGULHA_M && parado(S, O.por)) {
        const g = dist + (q.len - u0) - 6
        if (u0 < q.len && g < melhor.gap) melhor = { gap: Math.max(0, g) + MARGEM_SEGUIR_M, por: O.por, naPeca: false, kind: 'agulha' }
      }
    }
    dist += q.len - u0
  }
  return melhor
}
export function avaliar(S) {
  const out = {}
  for (const tr of S.d.trens) {
    const ex = S.ex[tr.id]
    let alvo = ex.alvo, bloqueio = null, pl = null
    const aguardaBoca = tr.s <= tr.aproximacao && S.d.dono !== tr.id
    const perto = ateABoca(tr) <= S.d.config.aviso + 8
    const f = folga(S, tr.id)
    if (Number.isFinite(f.gap)) {
      const livre = f.gap - MARGEM_SEGUIR_M
      const v = livre <= 0.3 ? 0 : Math.sqrt(2 * FREIO * livre) / KMH_PARA_MS
      if (v < alvo) { alvo = v; bloqueio = { codigo: f.kind === 'agulha' ? 'agulha' : 'seguindo', por: f.por } }
    }
    if (aguardaBoca && perto) {
      if (f.naPeca && !f.frentePassou) { alvo = 0; bloqueio = { codigo: 'fila', por: f.por } }
      pl = plano(S, tr.id)
      if (!pl.ok) { alvo = 0; bloqueio = { codigo: pl.codigo, por: pl.por, texto: pl.texto } }
    }
    out[tr.id] = { alvo, bloqueio, plano: pl }
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------- passo
function evento(W, tipo, trem, texto) { const e = { t: W.t, tipo, trem, texto }; W.eventos.push(e); W.historico.push(e); if (W.historico.length > 40) W.historico.shift() }
function comitar(W, id) {
  const ex = W.ex[id]
  const e = ex.plano ?? escolherSaida(W, id)
  gravarSaida(ex, e.exit)
  ex.commit = { exit: e.exit }
  ex.tag = W.oito.pedido ? 'oito' : 'fixo'
  ex.ultima = e.flip ? 'flip' : 'stay'
  const ef = e.efeito
  if (ef.limpar) { W.oito.transiente = null; W.oito.sep = null }
  if (ef.transiente) { W.oito.transiente = ef.transiente; W.oito.sep = null }
  if (ef.sep) { W.oito.sep = ef.sep; W.oito.transiente = null }
  evento(W, 'rota', id, `${id} vai sair pela alça ${e.exit === 'N' ? 'norte' : 'sul'}${e.flip ? ' (troca de lado)' : ''}.`)
  Object.assign(W.eventos.at(-1), { saida: e.exit, troca: !!e.flip })
}
function subpasso(W, h) {
  const av = avaliar(W)
  const antes = {}
  for (const tr of W.d.trens) {
    const a = av[tr.id]; W.ex[tr.id].plano = a.plano; W.ex[tr.id].bloqueio = a.bloqueio
    tr.vAlvo = a.alvo
    antes[tr.id] = { s: tr.s, volta: tr.volta }
  }
  const donoAntes = W.d.dono
  const d2 = passoD(W.d, h)
  W.d = d2; W.t = d2.t
  for (const ev of d2.eventos) { W.eventos.push(ev) }
  for (const tr of d2.trens) {
    const ex = W.ex[tr.id], a = antes[tr.id]
    ex.sigma += tr.s >= a.s ? tr.s - a.s : tr.s + a.volta - a.s
  }
  if (d2.dono && d2.dono !== donoAntes && !W.ex[d2.dono].commit) comitar(W, d2.dono)
  for (const tr of d2.trens) {
    const ex = W.ex[tr.id]
    if (ex.commit && d2.dono !== tr.id && tr.s <= tr.aproximacao) { // reserva devolvida antes de entrar: grava de novo no próximo
      const i = idxDe(ex, ex.sigma); let ic = i; while (ex.pecas[ic].k !== 'c') ic++
      ex.pecas.length = ic + 1; ex.commit = null; ajustar(ex)
    }
    if (!ex.commit && tr.s > tr.aproximacao && tr.s <= tr.aproximacao + d2.trecho) ex.commit = { exit: ex.frame } // entrou sem plano (não esperado)
    if (ex.commit && tr.s > tr.aproximacao + d2.trecho) { // frente passou do fim do trecho: troca o referencial para a alça de saída
      const Z = ex.commit.exit
      if (Z !== ex.frame) { const dA = bocaM(Z) - bocaM(ex.frame); tr.s += dA; tr.aproximacao = bocaM(Z); tr.volta = voltaM(Z); ex.frame = Z }
      ex.commit = null
    }
    ajustar(ex); aparar(ex, tr.comprimento)
  }
}
export function passoPonte(estado, dt) {
  if (!Number.isFinite(dt) || dt < 0) throw new RangeError('dt deve ser um número ≥ 0')
  const W = structuredClone(estado); W.eventos = []
  if (dt === 0) return W
  const n = Math.max(1, Math.ceil(dt / PASSO_MAXIMO - 1e-9)), h = dt / n
  for (let i = 0; i < n; i++) subpasso(W, h)
  const av = avaliar(W)
  for (const tr of W.d.trens) { W.ex[tr.id].bloqueio = av[tr.id].bloqueio; W.ex[tr.id].plano = av[tr.id].plano; }
  return W
}

// ---------------------------------------------------------------------------------------------------------------- comandos
export function comandoPonte(estado, id, vAlvo) {
  if (!estado.ex[id]) throw new RangeError('trem desconhecido: ' + id)
  if (!Number.isFinite(vAlvo) || vAlvo < 0) throw new RangeError('velocidade inválida')
  const W = structuredClone(estado); W.eventos = []
  W.ex[id].alvo = Math.min(MAX_KMH, vAlvo)
  W.d.trens.find(t => t.id === id).vAlvo = W.ex[id].alvo
  evento(W, 'comando', id, `Velocidade alvo de ${id}: ${W.ex[id].alvo} km/h.`)
  const av = avaliar(W)
  for (const tr of W.d.trens) { W.ex[tr.id].bloqueio = av[tr.id].bloqueio; W.ex[tr.id].plano = av[tr.id].plano }
  return W
}
export function pedirOito(estado, ligar) {
  const W = structuredClone(estado); W.eventos = []
  W.oito.pedido = !!ligar
  evento(W, 'pedido', null, ligar ? 'Em oito: pedido para ligar.' : 'Em oito: pedido para desligar.')
  const av = avaliar(W)
  for (const tr of W.d.trens) { W.ex[tr.id].bloqueio = av[tr.id].bloqueio; W.ex[tr.id].plano = av[tr.id].plano }
  return W
}

// ---------------------------------------------------------------------------------------------------------------- leitura
export const NOME_ALCA = { N: 'norte', S: 'sul' }
export function sincronia(S) {
  const alvoTag = S.oito.pedido ? 'oito' : 'fixo'
  const finais = S.ids.map(id => S.ex[id].commit?.exit ?? S.ex[id].frame)
  const distintas = S.ids.length < 2 || finais[0] !== finais[1]
  const pendente = S.ids.some(id => S.ex[id].tag !== alvoTag) || (!S.oito.pedido && !distintas)
  const detalhes = []
  if (pendente) {
    const av = avaliar(S)
    for (const id of S.ids) {
      const ex = S.ex[id], tr = S.d.trens.find(t => t.id === id), b = av[id].bloqueio
      if (ex.tag === alvoTag && !(!S.oito.pedido && !distintas)) continue
      let texto
      if (ex.alvo === 0 && tr.v < 0.3) texto = `${id} está parado: retome ${id}`
      else if (b?.codigo === 'saida' || b?.codigo === 'agulha') texto = `${id} aguarda no sinal: ${b.texto ?? 'saída ocupada'}${b.por && S.ex[b.por].alvo === 0 ? ` (retome ${b.por})` : ''}`
      else if (b?.codigo === 'fila') texto = `${id} aguarda a vez atrás de ${b.por}`
      else if (S.d.dono && S.d.dono !== id) texto = `${id} aguarda: a ponte está com ${S.d.dono}${S.ex[S.d.dono].alvo === 0 ? ` (parado: retome ${S.d.dono})` : ''}`
      else if (tr.situacao === 'na-fila') texto = `${id} aguarda a vez no sinal`
      else if (S.d.dono === id) texto = `${id} já tem a ponte: a troca vale na próxima travessia`
      else texto = `${id} segue até o sinal: a troca ocorre na próxima travessia`
      detalhes.push({ id, texto })
    }
  }
  const ligado = S.oito.pedido
  return { pedido: ligado, pendente, estado: pendente ? (ligado ? 'sincronizando-ligar' : 'sincronizando-desligar') : (ligado ? 'ligado' : 'desligado'), detalhes,
    rotulo: pendente ? `Sincronizando para ${ligado ? 'ligar' : 'desligar'}` : ligado ? 'Ligado' : 'Desligado', texto: pendente ? `Sincronizando para ${ligado ? 'ligar' : 'desligar'}: ${detalhes.map(x => x.texto).join('; ') || 'aguardando a próxima travessia'}.` : '' }
}
// Sinais por alça: 'livre' (dono vindo por ela), 'pare' (alguém aguarda), 'atencao'
export function sinais(S) {
  const r = { N: 'atencao', S: 'atencao' }
  for (const tr of S.d.trens) {
    const ex = S.ex[tr.id]
    if (tr.s > tr.aproximacao && tr.situacao !== 'dentro') continue // já saiu: a via de entrada dele não depende mais dele
    if (S.d.dono === tr.id) r[ex.frame] = 'livre'
    else if (tr.situacao === 'na-fila' && r[ex.frame] !== 'livre') r[ex.frame] = 'pare'
  }
  return r
}
// Agulhas: a leste trava na alça de saída enquanto a cauda do dono ainda não passou do fim do trecho; a oeste na de entrada até a cauda passar da boca.
export function agulhas(S) {
  const r = { oeste: { linha: null, travada: false }, leste: { linha: null, travada: false } }
  for (const tr of S.d.trens) {
    const ex = S.ex[tr.id], p = ex.pecas
    const i = p.findIndex(q => q.k === 'c' && ex.sigma - tr.comprimento < q.a + q.len - 1e-9 && (S.d.dono === tr.id || ex.sigma > q.a - 1e-9))
    if (i < 0) continue
    const c = p[i]
    if (ex.sigma - tr.comprimento < c.a) r.oeste = { linha: ex.frame, travada: true }
    r.leste = { linha: p[i + 1]?.loop ?? ex.commit?.exit ?? ex.frame, travada: true }
  }
  return r
}
export function ocupaCancela(S) { // veja bridge.js: frente a partir de x=1 até a cauda passar de x=16
  for (const tr of S.d.trens) {
    const ex = S.ex[tr.id]
    const c = [...ex.pecas].reverse().find(p => p.k === 'c' && p.a <= ex.sigma + 1e-9)
    if (!c) continue
    const frente = (ex.sigma - c.a) / M - 25, cauda = frente - tr.comprimento / M
    if (frente >= 1 && cauda <= 16) return true
  }
  return false
}
export function numeroDeVeiculos(tr) { return 1 + Math.max(0, Math.round((tr.comprimento - 15.54) / 16.89)) }
// Poses de todos os veículos (unidades da cena). Mesma regra de bridge.js: eixo central a 2,59 + j·5,63 da frente, truques a ±1,57.
export function veiculos(S, id, quantos) {
  const ex = S.ex[id], tr = S.d.trens.find(t => t.id === id), n = quantos ?? numeroDeVeiculos(tr), out = []
  for (let j = 0; j < n; j++) {
    const c = ex.sigma - (2.59 + j * 5.63) * M
    const [x, z] = pontoEm(ex, c - 1.57 * M), [u, v] = pontoEm(ex, c + 1.57 * M)
    out.push({ indice: j, x: (x + u) / 2, z: (z + v) / 2, rotacaoY: Math.atan2(v - z, x - u) })
  }
  return out
}
export const posicaoDaFrente = (S, id) => pontoEm(S.ex[id], S.ex[id].sigma)
export function resumo(S) {
  const av = avaliar(S), alvoSinais = sinais(S)
  return {
    t: S.t, sinais: alvoSinais, agulhas: agulhas(S), oito: sincronia(S),
    trens: S.d.trens.map(tr => {
      const ex = S.ex[tr.id], b = av[tr.id].bloqueio
      let motivo = null
      if (ex.alvo === 0 && tr.v < 0.3) motivo = { codigo: 'operador', texto: `${tr.id} está parado` }
      else if (b) motivo = { ...b, texto: b.codigo === 'seguindo' ? `${tr.id} segue ${b.por} de longe` : b.codigo === 'fila' ? `${tr.id} aguarda a vez atrás de ${b.por}` : b.texto }
      else if (tr.situacao === 'na-fila') motivo = tr.motivo?.codigo === 'passagem-ocupada' ? { codigo: 'trecho', por: tr.motivo.por, texto: `${tr.id} aguarda: ponte ocupada por ${tr.motivo.por}` } : { codigo: 'vez', texto: `${tr.id} aguarda a vez` }
      return { id: tr.id, alca: ex.frame, saida: ex.commit?.exit ?? null, situacao: tr.situacao, kmh: tr.v, alvo: ex.alvo, motivo, passagens: tr.passagens, voltas: tr.voltas, comprimento: tr.comprimento }
    })
  }
}
