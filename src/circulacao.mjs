// Simulação isolada da passagem compartilhada entre trens. JavaScript puro: sem Three.js, DOM,
// rede, armazenamento nem relógio. Todas as funções são puras e determinísticas.
//
// ESQUEMA (tudo em metros, segundos e km/h; o comprimento do trem inclui a locomotiva e os vagões)
//
//   linha 1 ─────── aproximação ───────┐
//                                      ├══ trecho único (passagem) ══┬── saída A
//   linha 2 ─────── aproximação ───────┘                             └── saída B
//
// Cada trem anda na sua própria rota. A coordenada `s` é a posição da FRENTE do trem, em metros, a partir
// do começo da sua linha de aproximação:
//   s = 0 ........ s = aproximacao (boca da passagem) ........ s = aproximacao + trecho (fim da passagem)
//   depois do fim da passagem a rota segue pela saída do trem, que tem `comprimento` e um espaço `livre`.
// O trem ocupa a passagem quando a frente passou da boca e a cauda (s − comprimento) ainda não chegou ao fim.
// Os sentidos não importam: dois trens em sentidos opostos usam o mesmo trecho e a mesma regra.
//
// REGRAS
//   1. A passagem é reservada para um trem por vez.
//   2. Um trem só recebe a reserva se a saída dele comportar o trem inteiro (`livre` ≥ comprimento + folga),
//      para nunca parar com a cauda dentro da passagem.
//   3. Quem não tem a reserva freia antes da boca e para a `margemParada` metros antes dela.
//   4. Fila por ordem de chegada. Um trem "chega" quando a frente fica a `aviso` metros da boca. Empate no mesmo
//      instante: o mais perto da boca primeiro e, se ainda empatar, o menor `id` (comparação de texto).
//   5. Se o primeiro da fila não pode entrar porque a saída não tem espaço, o próximo que puder passa
//      na frente. Quem foi pulado mantém o lugar na fila.
//   6. A reserva só é solta quando a cauda do dono sai da passagem. Aí o trem que esperava volta a acelerar
//      até a velocidade de cruzeiro (`vAlvo`).
//   7. Depois da passagem o trem segue pela saída e para antes do fim do espaço livre.
//
// ESTADO (objeto simples; passo() devolve um novo e nunca altera o recebido)
//   { t, config:{aviso, margemParada, margemSaida},
//     passagem:{ trecho, dono },
//     saidas:{ [nome]:{ comprimento, livre } },
//     trens:[{ id, nome, linha, aproximacao, saida, comprimento, s, v, vAlvo,
//              situacao, motivo, chegada, ordem, espera }],
//     eventos:[{ t, tipo, trem, texto }], alertas:[...] }
//   Quem usa pode mudar `vAlvo` de cada trem (0 = parado pelo operador) e `saidas[x].livre` entre dois passos.
//   Os campos `situacao`, `motivo`, `chegada`, `ordem`, `espera` são calculados.
//
// SITUAÇÕES: 'aproximando' | 'na-fila' | 'passando' | 'dentro' | 'liberado' | 'concluido'
// MOTIVOS (`motivo` é null quando o trem anda livre, ou {codigo, texto, por}):
//   'passagem-ocupada', 'vez-de-outro', 'saida-sem-espaco', 'saida-obstruida', 'parado-pelo-operador'

export const KMH_PARA_MS = 1 / 3.6
export const ACELERACAO_KMH_S = 4 // mesma aceleração de advance() em layout.js
export const FREIO_KMH_S = 8 // e a mesma frenagem
export const METROS_POR_UNIDADE = 3 // a cena usa 1 unidade = 3 m (METRES_PER_UNIT em layout.js)
export const PASSO_MAXIMO = 0.05 // s; dt maior é dividido em passos iguais de no máximo isto
const ACEL = ACELERACAO_KMH_S * KMH_PARA_MS, FREIO = FREIO_KMH_S * KMH_PARA_MS // m/s²
const EPS = 1e-9

export const CONFIG_PADRAO = Object.freeze({ aviso: 60, margemParada: 6, margemSaida: 5 })

// Comprimento do trem em metros: locomotiva de 5,18 unidades e vagões de 5,63 (carGap), 1 unidade = 3 m.
export const comprimentoDoTrem = (vagoes, locomotiva = 5.18 * METROS_POR_UNIDADE, vagao = 5.63 * METROS_POR_UNIDADE) =>
  locomotiva + vagoes * vagao

// Distância para parar a partir de v (km/h), em metros.
export const distanciaDeFrenagem = kmh => { const v = Math.max(0, kmh) * KMH_PARA_MS; return v * v / (2 * FREIO) }

const fim = (t, e) => e.aproximacao + t // coordenada do fim da passagem, dado o trecho

function validar(e) {
  if (!e || typeof e !== 'object' || !Array.isArray(e.trens) || !e.passagem || !e.saidas) throw new TypeError('estado inválido')
  const num = (v, nome, min = 0) => { if (!Number.isFinite(v) || v < min) throw new RangeError(`${nome} inválido: ${v}`) }
  num(e.t, 't'); num(e.passagem.trecho, 'passagem.trecho', 1)
  for (const k of ['aviso', 'margemParada', 'margemSaida']) num(e.config[k], 'config.' + k)
  for (const [nome, s] of Object.entries(e.saidas)) { num(s.comprimento, `saidas.${nome}.comprimento`, 1); num(s.livre, `saidas.${nome}.livre`) }
  const ids = new Set(), linhas = new Set()
  for (const tr of e.trens) {
    if (typeof tr.id !== 'string' || !tr.id || ids.has(tr.id)) throw new RangeError('id de trem ausente ou repetido')
    if (linhas.has(tr.linha)) throw new RangeError(`mais de um trem na linha ${tr.linha}: este modelo trata um trem por linha de aproximação`)
    ids.add(tr.id); linhas.add(tr.linha)
    if (!e.saidas[tr.saida]) throw new RangeError(`saída desconhecida: ${tr.saida}`)
    num(tr.aproximacao, 'aproximacao', 1); num(tr.comprimento, 'comprimento', 1); num(tr.v, 'v'); num(tr.vAlvo, 'vAlvo')
    if (!Number.isFinite(tr.s)) throw new RangeError('s inválido')
  }
  if (e.passagem.dono !== null && !ids.has(e.passagem.dono)) throw new RangeError('dono desconhecido')
  const dentro = e.trens.filter(tr => tr.s > tr.aproximacao + EPS && tr.s - tr.comprimento < fim(e.passagem.trecho, tr) - EPS)
  if (dentro.length > 1) throw new RangeError('dois trens dentro da passagem ao mesmo tempo')
  if (dentro.length === 1 && e.passagem.dono !== null && e.passagem.dono !== dentro[0].id) throw new RangeError('o dono da reserva não é o trem que está dentro')
}

// Estado inicial pronto para passo(). `trens` e `saidas` são copiados.
export function criarEstado({ trecho, trens, saidas, config = {} }) {
  const e = {
    t: 0, config: { ...CONFIG_PADRAO, ...config }, passagem: { trecho, dono: null },
    saidas: structuredClone(saidas),
    trens: trens.map(tr => ({ s: 0, v: 0, ...structuredClone(tr), nome: tr.nome ?? tr.id, situacao: 'aproximando', motivo: null, chegada: null, ordem: null, espera: 0 })),
    eventos: [], alertas: []
  }
  validar(e)
  const dentro = e.trens.find(tr => tr.s > tr.aproximacao && tr.s - tr.comprimento < fim(trecho, tr))
  if (dentro) e.passagem.dono = dentro.id
  return e
}

const ponto = (tr, cfg) => tr.aproximacao - cfg.margemParada // onde a frente do trem para antes da boca
const pontoSaida = (e, tr) => { // onde a frente para na saída
  const sd = e.saidas[tr.saida]
  return fim(e.passagem.trecho, tr) + Math.min(sd.livre, sd.comprimento) - e.config.margemSaida
}
const cabe = (e, tr) => e.saidas[tr.saida].livre >= tr.comprimento + e.config.margemSaida
const limiteFrenagem = distancia => Math.sqrt(2 * FREIO * Math.max(0, distancia)) // m/s, para parar em `distancia`

function subpasso(e, h) {
  const cfg = e.config, trecho = e.passagem.trecho
  e.t += h
  const por_id = Object.fromEntries(e.trens.map(tr => [tr.id, tr]))
  // a) chegada à fila
  for (const tr of e.trens) {
    if (tr.chegada === null && tr.s < tr.aproximacao && tr.aproximacao - tr.s <= cfg.aviso + EPS) {
      tr.chegada = e.t - h; e.eventos.push({ t: tr.chegada, tipo: 'chegou', trem: tr.id, texto: `${tr.nome} chegou perto da passagem.` })
    }
  }
  // b) soltar a reserva quando a cauda do dono sai
  if (e.passagem.dono) {
    const d = por_id[e.passagem.dono]
    if (d.s - d.comprimento >= fim(trecho, d) - EPS) {
      e.eventos.push({ t: e.t, tipo: 'liberou', trem: d.id, texto: `${d.nome} liberou a passagem.` }); e.passagem.dono = null
    }
  }
  // c) conceder a reserva ao primeiro da fila que pode entrar
  if (!e.passagem.dono) {
    const fila = e.trens.filter(tr => tr.chegada !== null && tr.s <= tr.aproximacao + EPS && tr.situacao !== 'concluido')
      .sort((a, b) => a.chegada - b.chegada || (a.aproximacao - a.s) - (b.aproximacao - b.s) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    const escolhido = fila.find(tr => cabe(e, tr))
    if (escolhido) { e.passagem.dono = escolhido.id; e.eventos.push({ t: e.t, tipo: 'reservou', trem: escolhido.id, texto: `${escolhido.nome} recebeu a passagem.` }) }
  }
  // um trem que já entrou sem reserva (não conseguiu frear a tempo) vira dono se a passagem estiver livre
  for (const tr of e.trens) {
    if (tr.s > tr.aproximacao && tr.s - tr.comprimento < fim(trecho, tr) && e.passagem.dono !== tr.id) {
      if (!e.alertas.some(a => a.trem === tr.id && a.tipo === 'invasao')) e.alertas.push({ t: e.t, tipo: 'invasao', trem: tr.id, texto: `${tr.nome} entrou sem reserva (sem distância para frear).` })
      if (!e.passagem.dono) e.passagem.dono = tr.id
    }
  }
  // d) velocidade e posição
  for (const tr of e.trens) {
    const dono = e.passagem.dono === tr.id, entrou = tr.s >= tr.aproximacao - EPS
    const alvo = tr.vAlvo * KMH_PARA_MS
    let parada = Infinity, porSaida = false
    if (entrou || dono) { parada = pontoSaida(e, tr); porSaida = true } else parada = ponto(tr, cfg)
    if (!dono && !entrou) parada = Math.min(parada, ponto(tr, cfg))
    const limite = limiteFrenagem(parada - tr.s)
    const meta = Math.min(alvo, limite)
    let v = tr.v * KMH_PARA_MS
    if (v > meta) v = Math.max(meta, v - FREIO * h); else v = Math.min(meta, v + ACEL * h)
    let ds = (tr.v * KMH_PARA_MS + v) / 2 * h
    if (tr.s + ds >= parada - 1e-9 && Number.isFinite(parada)) { ds = Math.max(0, parada - tr.s); if (parada - tr.s < 0.02) v = 0 }
    tr.s += ds; tr.v = v / KMH_PARA_MS
    tr._limitado = limite < alvo - 1e-6; tr._porSaida = porSaida
  }
  // e) situação, motivo e fila
  const naFila = e.trens.filter(tr => tr.chegada !== null && tr.s <= tr.aproximacao + EPS && e.passagem.dono !== tr.id)
    .sort((a, b) => a.chegada - b.chegada || (a.aproximacao - a.s) - (b.aproximacao - b.s) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  for (const tr of e.trens) {
    const fimP = fim(trecho, tr), cauda = tr.s - tr.comprimento
    tr.ordem = null; tr.motivo = null
    if (tr.s > tr.aproximacao && cauda < fimP) tr.situacao = 'dentro'
    else if (cauda >= fimP) tr.situacao = tr.v < 1e-6 && tr.s >= pontoSaida(e, tr) - 0.05 ? 'concluido' : 'liberado'
    else if (e.passagem.dono === tr.id) tr.situacao = 'passando'
    else tr.situacao = tr.chegada !== null ? 'na-fila' : 'aproximando'
    const parado = tr.v < 0.05
    if (tr.situacao === 'na-fila') {
      tr.ordem = naFila.indexOf(tr) + 1
      const dono = e.passagem.dono && por_id[e.passagem.dono]
      if (dono) tr.motivo = { codigo: 'passagem-ocupada', por: dono.id, texto: `Aguardando: a passagem está ocupada pelo ${dono.nome}.` }
      else if (!cabe(e, tr)) tr.motivo = { codigo: 'saida-sem-espaco', por: null, texto: `Aguardando: a saída não comporta o ${tr.nome} inteiro.` }
      else tr.motivo = { codigo: 'vez-de-outro', por: naFila[0]?.id ?? null, texto: 'Aguardando a vez na fila.' }
    } else if (tr._limitado && tr._porSaida && parado && (tr.situacao === 'dentro' || tr.situacao === 'passando' || tr.situacao === 'liberado')) {
      tr.motivo = { codigo: 'saida-obstruida', por: null, texto: `${tr.nome} parou: sem espaço livre na saída.` }
    } else if (parado && tr.vAlvo === 0 && tr.situacao !== 'concluido') {
      tr.motivo = { codigo: 'parado-pelo-operador', por: null, texto: `${tr.nome} está parado.` }
    }
    if (tr.motivo && parado) tr.espera += h
    delete tr._limitado; delete tr._porSaida
  }
}

// Avança a simulação por `dt` segundos (dt ≥ 0). Pura: devolve um novo estado.
// dt grande é dividido em passos iguais de no máximo PASSO_MAXIMO, então o resultado não depende de como o
// tempo é fatiado (com dt múltiplo de 0,05 s o resultado é idêntico; nos demais, quase).
export function passo(estado, dt) {
  if (!Number.isFinite(dt) || dt < 0) throw new RangeError('dt deve ser um número ≥ 0')
  validar(estado)
  const e = structuredClone(estado)
  e.eventos = []
  if (dt === 0) return e
  const n = Math.max(1, Math.ceil(dt / PASSO_MAXIMO - 1e-9)), h = dt / n
  for (let i = 0; i < n; i++) subpasso(e, h)
  return e
}

// Roda `segundos` com passos de `dt`. Devolve {estado, historico} (um registro por passo, sem objetos pesados).
export function simular(estado, segundos, dt = 0.1, aoPasso = null) {
  let e = estado
  const historico = []
  for (let t = 0; t < segundos - 1e-9; t += dt) {
    e = passo(e, Math.min(dt, segundos - t))
    if (aoPasso) { const novo = aoPasso(e); if (novo) e = novo }
    historico.push({ t: e.t, trens: e.trens.map(({ id, s, v, situacao, motivo }) => ({ id, s, v, situacao, codigo: motivo?.codigo ?? null })), dono: e.passagem.dono, eventos: e.eventos })
  }
  return { estado: e, historico }
}

// Exemplo pedido: duas linhas de aproximação, um trecho único e duas saídas distintas.
//   Linha 1 (trem A, 3 vagões, 30 km/h) e Linha 2 (trem B, 5 vagões, 25 km/h) chegam quase juntos.
export function exemplo() {
  return criarEstado({
    trecho: 120,
    saidas: { norte: { comprimento: 260, livre: 260 }, sul: { comprimento: 260, livre: 260 } },
    trens: [
      { id: 'A', nome: 'Trem A', linha: 'Linha 1', aproximacao: 260, saida: 'norte', comprimento: comprimentoDoTrem(3), s: 40, v: 20, vAlvo: 30 },
      { id: 'B', nome: 'Trem B', linha: 'Linha 2', aproximacao: 240, saida: 'sul', comprimento: comprimentoDoTrem(5), s: 20, v: 20, vAlvo: 25 }
    ]
  })
}
