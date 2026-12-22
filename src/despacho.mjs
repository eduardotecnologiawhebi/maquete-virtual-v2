// Despacho de dois trens em ciclo repetido sobre um trecho comum. JavaScript puro: sem Three.js, DOM, rede,
// armazenamento nem relógio. Funções puras e determinísticas. Nasce da circulacao.mjs, mas sem alterá-la.
// UNIDADES: metros, segundos e km/h (velocidades, vAlvo e comando). Dentro das contas, m/s.
//
// ESQUEMA
//                  ┌────────────── retorno próprio do trem A ──────────────┐
//                  │                                                        │
//        ... ──► aproximação A ──┐                                ┌── saída A ──┘
//                                ├══ trecho comum (passagem) ═════┤
//        ... ──► aproximação B ──┘                                └── saída B ──┐
//                  │                                                        │
//                  └────────────── retorno próprio do trem B ──────────────┘
//
// Cada trem dá voltas sem fim numa volta fechada só dele, de comprimento `volta`. A volta passa pelo trecho comum
// uma vez: o trecho começa em `aproximacao` e termina em `aproximacao + trecho` (medidos na volta do trem).
// `s` é a posição da FRENTE do trem na volta, em [0, volta), e `voltas` conta quantas voltas ele já completou.
// A cauda fica em s − comprimento (para trás, atravessando o zero da volta se for preciso).
// O retorno de cada trem é independente: ele nunca pára por causa do retorno do outro.
//
// REGRAS
//   1. O trecho comum é reservado para um trem por vez (`dono`).
//   2. Quem não tem a reserva freia antes da boca e pára `margemParada` metros antes dela.
//   3. A fila é por ordem de chegada. Um trem chega quando a frente está a `aviso` metros da boca.
//      ESPERA JUSTA: empate no instante de chegada → quem passou menos vezes (`passagens`); depois o mais perto
//      da boca; depois o menor `id`. Quem acabou de passar só volta à fila na volta seguinte, então nunca
//      fura a vez de quem já esperava.
//   4. A reserva só é solta quando a CAUDA do dono sai do trecho. Aí o primeiro da fila acelera de novo.
//   5. Trem parado pelo operador (`comando(estado, id, 0)`) não recebe a reserva. Se ele a recebeu e parou
//      antes da boca, a reserva é devolvida e vai para o próximo. Se parar DENTRO do trecho, segura a reserva e
//      o outro espera com o motivo 'parado-pelo-operador'.
//   6. Início inseguro é recusado (criarEstado lança RangeError): dois trens dentro do trecho, um trem rápido
//      demais para parar antes da boca sem ser o dono, volta curta demais para o próprio trem, e dados inválidos.
//   7. O estado NÃO cresce com o tempo: `historico` guarda só os últimos `config.historico` eventos e `alertas` os
//      últimos 20. Voltas, passagens e esperas são contadores.
//
// ESTADO (passo() devolve um novo e nunca altera o recebido)
//   { t, config:{aviso, margemParada, historico}, trecho, dono,
//     trens:[{ id, nome, comprimento, aproximacao, volta, s, v, vAlvo, voltas, passagens, chegada, entrou,
//              situacao, motivo, ordem, esperaAtual, espera, esperaMax }],
//     eventos:[...do último passo], historico:[...últimos], alertas:[...] }
// SITUAÇÕES: 'aproximando' | 'na-fila' | 'passando' (tem a reserva, ainda fora) | 'dentro' | 'retornando'
// MOTIVOS (`motivo` é null com o trem livre, ou {codigo, texto, por}):
//   'passagem-ocupada' (por quem), 'vez-de-outro', 'parado-pelo-operador'

export const KMH_PARA_MS = 1 / 3.6
export const ACELERACAO_KMH_S = 4 // iguais às de advance() em layout.js e às da circulacao.mjs
export const FREIO_KMH_S = 8
export const METROS_POR_UNIDADE = 3
export const MAX_KMH = 40
export const PASSO_MAXIMO = 0.05
const ACEL = ACELERACAO_KMH_S * KMH_PARA_MS, FREIO = FREIO_KMH_S * KMH_PARA_MS
const EPS = 1e-9
export const CONFIG_PADRAO = Object.freeze({ aviso: 60, margemParada: 6, historico: 40 })

export const comprimentoDoTrem = (vagoes, locomotiva = 5.18 * METROS_POR_UNIDADE, vagao = 5.63 * METROS_POR_UNIDADE) => locomotiva + vagoes * vagao
export const distanciaDeFrenagem = kmh => { const v = Math.max(0, kmh) * KMH_PARA_MS; return v * v / (2 * FREIO) }
const limiteDeFrenagem = d => Math.sqrt(2 * FREIO * Math.max(0, d)) // m/s para parar em d metros

const fimDoTrecho = (e, tr) => tr.aproximacao + e.trecho
// distância (m) da frente até a boca do trecho, para a frente: na volta atual se ainda não passou, senão na seguinte
const ateABoca = tr => tr.s <= tr.aproximacao ? tr.aproximacao - tr.s : tr.aproximacao + tr.volta - tr.s
// o trem ocupa o trecho: a frente passou da boca e a cauda ainda não saiu, ou a cauda ainda está no trecho da volta anterior
const dentroDoTrecho = (e, tr) => { const cauda = tr.s - tr.comprimento, b = fimDoTrecho(e, tr); return (tr.s > tr.aproximacao && cauda < b) || cauda < b - tr.volta }
const ordemDaFila = (a, b) => a.chegada - b.chegada || a.passagens - b.passagens || ateABoca(a) - ateABoca(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

function validar(e, inicio = false) {
  if (!e || typeof e !== 'object' || !Array.isArray(e.trens) || !e.config) throw new TypeError('estado inválido')
  const num = (v, nome, min = 0) => { if (!Number.isFinite(v) || v < min) throw new RangeError(`${nome} inválido: ${v}`) }
  num(e.t, 't'); num(e.trecho, 'trecho', 1)
  for (const k of ['aviso', 'margemParada']) num(e.config[k], 'config.' + k)
  num(e.config.historico, 'config.historico', 1)
  if (e.trens.length < 1 || e.trens.length > 2) throw new RangeError('o despacho trata um ou dois trens')
  const ids = new Set()
  for (const tr of e.trens) {
    if (typeof tr.id !== 'string' || !tr.id || ids.has(tr.id)) throw new RangeError('id de trem ausente ou repetido')
    ids.add(tr.id)
    num(tr.comprimento, 'comprimento', 1); num(tr.aproximacao, 'aproximacao', 1); num(tr.volta, 'volta', 1); num(tr.v, 'v'); num(tr.vAlvo, 'vAlvo'); num(tr.s, 's')
    if (tr.s >= tr.volta) throw new RangeError(`${tr.id}: s deve estar em [0, volta)`)
    if (tr.vAlvo > MAX_KMH + EPS || tr.v > MAX_KMH + EPS) throw new RangeError(`${tr.id}: velocidade acima de ${MAX_KMH} km/h`)
    if (tr.aproximacao + e.trecho > tr.volta) throw new RangeError(`${tr.id}: o trecho comum não cabe na volta`)
    if (tr.volta < tr.comprimento + e.trecho + 2 * e.config.margemParada) throw new RangeError(`${tr.id}: volta curta demais para o próprio trem`)
  }
  const dentro = e.trens.filter(tr => dentroDoTrecho(e, tr))
  if (dentro.length > 1) throw new RangeError('dois trens dentro do trecho comum ao mesmo tempo')
  if (e.dono !== null && !ids.has(e.dono)) throw new RangeError('dono desconhecido')
  if (dentro.length === 1 && e.dono !== null && e.dono !== dentro[0].id) throw new RangeError('o dono da reserva não é o trem que está dentro')
  if (inicio) {
    for (const tr of e.trens) {
      if (e.dono === tr.id || dentroDoTrecho(e, tr)) continue
      // sem a reserva, o trem precisa conseguir parar antes da boca: v² ≤ 2·freio·(distância − margem)
      const folga = ateABoca(tr) - e.config.margemParada, v = tr.v * KMH_PARA_MS
      if (folga < -EPS && tr.v > 0) throw new RangeError(`${tr.id}: está dentro da margem de parada em movimento`)
      if (v > limiteDeFrenagem(folga) * 1.0001 + 1e-6) throw new RangeError(`${tr.id}: rápido demais para parar antes da boca do trecho`)
    }
  }
}

// Estado inicial. Recusa inícios inseguros (veja a regra 6). `trens` e `config` são copiados.
export function criarEstado({ trecho, trens, config = {} }) {
  const e = {
    t: 0, config: { ...CONFIG_PADRAO, ...config }, trecho, dono: null,
    trens: trens.map(tr => ({
      v: 0, vAlvo: MAX_KMH, s: 0, ...structuredClone(tr), nome: tr.nome ?? tr.id,
      voltas: 0, passagens: 0, chegada: null, entrou: false, situacao: 'aproximando', motivo: null, ordem: null, esperaAtual: 0, espera: 0, esperaMax: 0
    })),
    eventos: [], historico: [], alertas: []
  }
  validar(e) // estrutura e sobreposição primeiro (o dono ainda não foi definido)
  const dentro = e.trens.find(tr => dentroDoTrecho(e, tr))
  if (dentro) { e.dono = dentro.id; dentro.entrou = true }
  validar(e, true)
  classificar(e)
  return e
}

function registrar(e, ev) { e.eventos.push(ev); e.historico.push(ev); if (e.historico.length > e.config.historico) e.historico.splice(0, e.historico.length - e.config.historico) }
const alertar = (e, a) => { e.alertas.push(a); if (e.alertas.length > 20) e.alertas.splice(0, e.alertas.length - 20) }

function classificar(e) {
  const dono = e.dono && e.trens.find(t => t.id === e.dono)
  const fila = e.trens.filter(tr => tr.chegada !== null && e.dono !== tr.id && !dentroDoTrecho(e, tr)).sort(ordemDaFila)
  for (const tr of e.trens) {
    tr.ordem = null; tr.motivo = null
    const dentro = dentroDoTrecho(e, tr), parado = tr.v < 0.05
    if (dentro) tr.situacao = 'dentro'
    else if (e.dono === tr.id) tr.situacao = 'passando'
    else if (tr.chegada !== null) tr.situacao = 'na-fila'
    else tr.situacao = tr.s <= tr.aproximacao ? 'aproximando' : 'retornando'
    if (tr.situacao === 'na-fila') {
      tr.ordem = fila.indexOf(tr) + 1
      if (dono) tr.motivo = { codigo: 'passagem-ocupada', por: dono.id, texto: `Aguardando: o trecho está ocupado por ${dono.nome}.` }
      else tr.motivo = { codigo: 'vez-de-outro', por: fila[0]?.id ?? null, texto: 'Aguardando a vez na fila.' }
      if (tr.vAlvo === 0 && parado) tr.motivo = { codigo: 'parado-pelo-operador', por: null, texto: `${tr.nome} está parado pelo operador.` }
    } else if (parado && tr.vAlvo === 0) tr.motivo = { codigo: 'parado-pelo-operador', por: null, texto: `${tr.nome} está parado pelo operador.` }
    if (dono && dono.id !== tr.id && parado && dono.vAlvo === 0 && dono.v < 0.05 && tr.situacao === 'na-fila')
      tr.motivo = { codigo: 'passagem-ocupada', por: dono.id, texto: `Aguardando: ${dono.nome} está parado dentro do trecho.` }
  }
}

function subpasso(e, h) {
  e.t += h
  const porId = Object.fromEntries(e.trens.map(tr => [tr.id, tr]))
  // a) chegada à fila
  for (const tr of e.trens) {
    if (tr.chegada === null && !dentroDoTrecho(e, tr) && e.dono !== tr.id && tr.s <= tr.aproximacao && ateABoca(tr) <= e.config.aviso + EPS) {
      tr.chegada = e.t - h; registrar(e, { t: tr.chegada, tipo: 'chegou', trem: tr.id, texto: `${tr.nome} chegou perto do trecho comum.` })
    }
  }
  // b) soltar a reserva quando a cauda do dono sai do trecho
  const dono = e.dono && porId[e.dono]
  if (dono && dono.entrou && !dentroDoTrecho(e, dono)) {
    dono.passagens++; dono.entrou = false; e.dono = null
    registrar(e, { t: e.t, tipo: 'liberou', trem: dono.id, texto: `${dono.nome} liberou o trecho.` })
  } else if (dono && !dono.entrou && dono.vAlvo === 0 && dono.v < 0.01 && dono.s <= dono.aproximacao) {
    // c) o dono foi parado antes da boca: devolve a reserva ao próximo
    e.dono = null; registrar(e, { t: e.t, tipo: 'devolveu', trem: dono.id, texto: `${dono.nome} foi parado e devolveu a reserva.` })
  }
  // d) conceder a reserva ao primeiro da fila que não esteja parado pelo operador
  if (!e.dono) {
    const fila = e.trens.filter(tr => tr.chegada !== null && !dentroDoTrecho(e, tr) && tr.s <= tr.aproximacao && tr.vAlvo > 0).sort(ordemDaFila)
    if (fila.length) { e.dono = fila[0].id; registrar(e, { t: e.t, tipo: 'reservou', trem: fila[0].id, texto: `${fila[0].nome} recebeu o trecho.` }) }
  }
  // e) movimento
  for (const tr of e.trens) {
    const dono = e.dono === tr.id, dentro = dentroDoTrecho(e, tr), alvo = tr.vAlvo * KMH_PARA_MS
    const precisaParar = !dono && !dentro
    const parada = precisaParar ? ateABoca(tr) - e.config.margemParada : Infinity // distância até o ponto de parada
    const meta = Math.min(alvo, precisaParar ? limiteDeFrenagem(parada) : Infinity)
    const v0 = tr.v * KMH_PARA_MS
    let v = v0 > meta ? Math.max(meta, v0 - FREIO * h) : Math.min(meta, v0 + ACEL * h)
    let ds = (v0 + v) / 2 * h
    if (precisaParar && ds >= parada - 1e-9) { ds = Math.max(0, parada); if (parada < 0.02) v = 0 }
    tr.s += ds; tr.v = v / KMH_PARA_MS
    while (tr.s >= tr.volta) { tr.s -= tr.volta; tr.voltas++ }
  }
  // f) o que entrou sem reserva vira alerta; quem entrou "entrou"
  for (const tr of e.trens) {
    if (dentroDoTrecho(e, tr)) {
      if (e.dono !== tr.id) {
        if (!e.alertas.some(a => a.trem === tr.id && a.tipo === 'invasao' && e.t - a.t < 1)) alertar(e, { t: e.t, tipo: 'invasao', trem: tr.id, texto: `${tr.nome} entrou sem reserva.` })
        if (!e.dono) e.dono = tr.id
      }
      tr.entrou = true; tr.chegada = null
    }
  }
  // g) situação, motivo, fila e contadores de espera
  classificar(e)
  for (const tr of e.trens) {
    if (tr.situacao === 'na-fila' && tr.v < 0.05) { tr.esperaAtual += h; tr.espera += h; tr.esperaMax = Math.max(tr.esperaMax, tr.esperaAtual) } else if (tr.situacao !== 'na-fila') tr.esperaAtual = 0
  }
}

// Avança `dt` segundos (≥ 0). dt grande é dividido em passos de no máximo PASSO_MAXIMO. Pura.
export function passo(estado, dt) {
  if (!Number.isFinite(dt) || dt < 0) throw new RangeError('dt deve ser um número ≥ 0')
  validar(estado)
  const e = structuredClone(estado); e.eventos = []
  if (dt === 0) return e
  const n = Math.max(1, Math.ceil(dt / PASSO_MAXIMO - 1e-9)), h = dt / n
  for (let i = 0; i < n; i++) subpasso(e, h)
  return e
}

// Muda a velocidade alvo (km/h) de um trem, de 0 (pára) a MAX_KMH. Pura: devolve um novo estado.
export function comando(estado, id, velocidadeAlvo) {
  validar(estado)
  if (!Number.isFinite(velocidadeAlvo) || velocidadeAlvo < 0) throw new RangeError('velocidadeAlvo deve ser um número ≥ 0 (km/h)')
  if (!estado.trens.some(t => t.id === id)) throw new RangeError('trem desconhecido: ' + id)
  const e = structuredClone(estado)
  e.trens.find(t => t.id === id).vAlvo = Math.min(MAX_KMH, velocidadeAlvo)
  e.eventos = []
  registrar(e, { t: e.t, tipo: 'comando', trem: id, texto: `Velocidade alvo de ${id}: ${Math.min(MAX_KMH, velocidadeAlvo)} km/h.` })
  classificar(e)
  return e
}

// Roda `segundos` com passos de `dt`; `aoPasso(estado)` pode devolver um estado novo (por exemplo, com comandos).
export function simular(estado, segundos, dt = 0.5, aoPasso = null) {
  let e = estado
  for (let t = 0; t < segundos - 1e-9; t += dt) {
    e = passo(e, Math.min(dt, segundos - t))
    if (aoPasso) { const n = aoPasso(e); if (n) e = n }
  }
  return e
}

// Exemplo: um expresso de passageiros (A, 4 carros, 40 km/h, volta de 800 m) e um cargueiro longo (B, 8 vagões,
// 25 km/h, volta de 1 000 m) que dividem um trecho comum de 150 m. Cada um tem a sua própria aproximação e retorno.
export function exemplo() {
  return criarEstado({
    trecho: 150,
    trens: [
      { id: 'A', nome: 'Expresso', comprimento: comprimentoDoTrem(4), aproximacao: 250, volta: 800, s: 100, v: 20, vAlvo: 40 },
      { id: 'B', nome: 'Cargueiro', comprimento: comprimentoDoTrem(8), aproximacao: 300, volta: 1000, s: 180, v: 15, vAlvo: 25 }
    ]
  })
}
