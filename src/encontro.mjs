// Cenário “Encontro na serra” (mapa 'encontro'): dois trens em sentidos opostos que dividem um trecho único curto entre duas bifurcações.
//   criarSimulacao(mapa = criarMapa('encontro'), { fisica }) → { atualizar(dt), obterEstado(), definirVelocidade(id, kmh), pausar(v), reiniciar(), … }
// Começa com os dois trens JÁ andando (A a 34 km/h, B a 22 km/h): a câmera da cabine A vê o primeiro encontro entre 5 e 12 s a 1×.
// Regras (núcleo em mapas/nucleo.mjs):
//   • O trecho único (bifurcação oeste → bifurcação leste, mais 3 m de folga em cada ponta) é UM bloco só. Quem chega antes (ou espera há mais tempo) o reserva
//     já na via separada, a partir de ~50 m da entrada; o outro recebe `bloco-ocupado` e freia de forma progressiva sem entrar na zona onde os trilhos se tocam.
//   • A reserva só termina quando a CAUDA do dono sai do trecho (mais 1,5 m). Tudo ou nada: sem reserva parcial não há bloqueio mútuo.
//   • Desempate: quem espera há mais tempo; depois o mais perto; depois quem passou menos vezes; depois A.
// ENCONTRO = as pontas das locomotivas se cruzam no eixo x com os trens nas linhas paralelas (|Δz| < 10) e as duas pontas fora do trecho único.
// PERCURSOS (src/oito.mjs): 'original' (padrão, como descrito acima) e 'oito' (os dois trens num anel dirigido que passa duas vezes por T no mesmo
//   sentido e alterna as alças). A troca não é possível em movimento (um dos trens teria de inverter o sentido na sua alça), então é um REINÍCIO
//   EXPLÍCITO em dois passos: pedirPercurso(modo) → confirmarPercurso() | cancelarPercurso(). Velocidades e pausa são mantidas; nada é gravado.
//   Extras de criarSimulacao(): percurso, pendente, pedirPercurso, confirmarPercurso, cancelarPercurso, definirPercurso, e `mapa` passa a ser a visão ativa.
//   obterEstado().percurso = { modo, pendente, trocas }; no 'oito', obterEstado().travessias[id] = { total, sul, norte, ultima, sequencia:[…] }.
// obterEstado() ganha `encontros: { contagem, emMovimento, primeiro:{t,x,z,vA,vB}|null, ultimo, instantes:[t…] }` (até 200 instantes guardados).
import { criarMapa, visaoDoMapa } from './mapas.mjs'
import { criarNucleo } from './nucleo.mjs'

export const CENARIO = Object.freeze({ id: 'encontro', nome: 'Encontro na serra' })
export const PERCURSOS = Object.freeze(['original', 'oito'])

export function validarEncontro(mapa) {
  if (mapa?.id !== 'encontro') return ['Este cenário só funciona no mapa “encontro”.']
  const erros = [], T = mapa.blocos[0], { margemParadaM: m, folgaCaudaM: fc } = mapa.limites
  const paralela = Math.min(...mapa.paralelas.map(p => (p.x[1] - p.x[0]) * 3))
  for (const t of mapa.trens) if (t.comprimentoM + m + fc > paralela + T.uso[t.id][0].comp) erros.push(`O ${t.nome} (${t.comprimentoM.toFixed(1)} m) é longo demais para esperar na linha paralela.`)
  return erros
}

// No oito as duas composições dividem o anel: cada alça precisa comportar as duas esperando uma atrás da outra com as folgas.
export function validarOito(mapa) {
  if (!mapa?.oito) return ['Este mapa não tem o percurso em oito.']
  const o = mapa.oito, { margemParadaM: m, folgaCaudaM: fc } = mapa.limites, alca = o.geometria.alcaM - o.geometria.trechoUnicoM
  const soma = o.trens.reduce((a, t) => a + t.comprimentoM + m + fc, 0)
  return soma > alca ? [`As duas composições (${soma.toFixed(1)} m com as folgas) não cabem numa alça (${alca.toFixed(1)} m).`] : []
}

// Percurso original: o comportamento de sempre (núcleo + contagem de encontros nas paralelas).
function criarOriginal(mapa, opcoes) {
  const nucleo = criarNucleo(mapa, opcoes), T = mapa.blocos[0], Tm = Object.fromEntries(['A', 'B'].map(id => [id, T.uso[id][0].comp]))
  let enc, dxAnterior
  const zerar = () => { enc = { contagem: 0, emMovimento: 0, primeiro: null, ultimo: null, instantes: [] }; dxAnterior = null }
  const nariz = (id, s) => mapa.rotas[id].metros(s)
  zerar()
  { const l = nucleo.lerTrens(), a = nariz('A', l.trens.A.s), b = nariz('B', l.trens.B.s); dxAnterior = a[0] - b[0] }
  const noPasso = (_h, l) => {
    const a = nariz('A', l.trens.A.s), b = nariz('B', l.trens.B.s), dx = a[0] - b[0]
    const forA = l.trens.A.s > Tm.A, forB = l.trens.B.s > Tm.B // ponta fora do trecho único (a origem de cada volta é a entrada dele)
    if (dxAnterior !== null && Math.sign(dx) !== Math.sign(dxAnterior) && Math.abs(a[1] - b[1]) < 10 && forA && forB) {
      const e = { t: +l.t.toFixed(2), x: +a[0].toFixed(1), z: +a[1].toFixed(1), vA: l.trens.A.vMs * 3.6, vB: l.trens.B.vMs * 3.6 }
      enc.contagem++; if (e.vA > 3.6 && e.vB > 3.6) enc.emMovimento++
      if (!enc.primeiro) enc.primeiro = e; enc.ultimo = e; if (enc.instantes.length < 200) enc.instantes.push(e.t)
    }
    dxAnterior = dx
  }
  return {
    ...nucleo,
    atualizar(dt) { nucleo.atualizar(dt, noPasso) },
    reiniciar() { zerar(); const e = nucleo.reiniciar(); const l = nucleo.lerTrens(); const a = nariz('A', l.trens.A.s), b = nariz('B', l.trens.B.s); dxAnterior = a[0] - b[0]; return { ...e, encontros: structuredClone(enc) } },
    obterEstado() { return { ...nucleo.obterEstado(), encontros: structuredClone(enc) } }
  }
}

// Percurso em oito: mesmo núcleo, outra rota/blocos/agulhas/sinais; conta as travessias de T e a alça de saída de cada composição.
function criarEmOito(mapa8, opcoes) {
  const nucleo = criarNucleo(mapa8, opcoes), G = mapa8.geometria, V = G.cicloM, ids = nucleo.ids
  const mod = (a, n) => ((a % n) + n) % n
  let trav, anterior
  const zerar = () => {
    trav = Object.fromEntries(ids.map(id => [id, { total: 0, sul: 0, norte: 0, ultima: null, sequencia: [] }]))
    anterior = Object.fromEntries(ids.map(id => [id, nucleo.lerTrens().trens[id].s]))
  }
  zerar()
  const noPasso = (_h, l) => {
    for (const id of ids) {
      const s = l.trens[id].s, mov = mod(s - anterior[id], V)
      if (mov > 0 && mov < V / 2) G.cruzamentos.forEach((c, k) => {
        if (mod(s - c.inicio, V) < mov) { // a ponta entrou em T neste subpasso: o cruzamento 0 sai pela alça sul e o 1 pela norte
          const lado = k === 0 ? 'sul' : 'norte', r = trav[id]; r.total++; r[lado]++; r.ultima = lado
          if (r.sequencia.length < 400) r.sequencia.push({ t: +l.t.toFixed(2), lado })
        }
      })
      anterior[id] = s
    }
  }
  const vazio = () => ({ contagem: 0, emMovimento: 0, primeiro: null, ultimo: null, instantes: [] })
  return {
    ...nucleo,
    atualizar(dt) { nucleo.atualizar(dt, noPasso) },
    reiniciar() { const e = nucleo.reiniciar(); zerar(); return { ...e, encontros: vazio(), travessias: structuredClone(trav) } },
    obterEstado() { return { ...nucleo.obterEstado(), encontros: vazio(), travessias: structuredClone(trav) } }
  }
}

export function criarSimulacao(mapa = criarMapa('encontro'), opcoes = {}) {
  const erros = validarEncontro(mapa)
  if (erros.length) throw new RangeError(erros.join(' '))
  const base = criarOriginal(mapa, opcoes)
  let oito = null, ativo = 'original', pendente = null, trocas = 0
  const atual = () => ativo === 'oito' ? oito : base
  const resumo = () => ({ modo: ativo, pendente, trocas })
  function aplicar(modo) {
    const antes = atual().obterEstado(), alvo = modo === 'oito' ? (oito ??= (() => { const e = validarOito(mapa); if (e.length) throw new RangeError(e.join(' ')); return criarEmOito(visaoDoMapa(mapa, 'oito'), opcoes) })()) : base
    alvo.reiniciar() // os trens recomeçam nas posições do percurso escolhido; só as escolhas do jogador (velocidades e pausa) continuam
    for (const t of antes.trens) alvo.definirVelocidade(t.id, t.vAlvo)
    alvo.pausar(antes.pausado)
    ativo = modo; pendente = null; trocas++
    return alvo.obterEstado()
  }
  return {
    ids: base.ids, fisica: base.fisica, cenario: CENARIO,
    get mapa() { return visaoDoMapa(mapa, ativo) },
    get percurso() { return ativo }, get pendente() { return pendente }, get trocas() { return trocas },
    atualizar(dt) { atual().atualizar(dt) },
    lerTrens: () => atual().lerTrens(),
    definirVelocidade(id, kmh) { atual().definirVelocidade(id, kmh) },
    pausar(v) { return atual().pausar(v) },
    reiniciar() { pendente = null; return { ...atual().reiniciar(), cenario: CENARIO, percurso: resumo() } },
    obterEstado() { return { ...atual().obterEstado(), cenario: CENARIO, percurso: resumo() } },
    // Troca de percurso em dois passos. Repetir o pedido é inofensivo (continua pendente); pedir o percurso já ativo cancela o pedido.
    pedirPercurso(modo) {
      if (!PERCURSOS.includes(modo)) throw new RangeError(`percurso desconhecido: ${String(modo)}`)
      if (modo === ativo) { pendente = null; return { ok: true, estado: 'igual', ...resumo() } }
      pendente = modo; return { ok: true, estado: 'confirmar', ...resumo() }
    },
    cancelarPercurso() { const havia = pendente !== null; pendente = null; return havia },
    confirmarPercurso() { if (!pendente) return { ok: false, estado: 'nada', ...resumo() }; aplicar(pendente); return { ok: true, estado: 'aplicado', ...resumo() } },
    definirPercurso(modo) { const r = this.pedirPercurso(modo); return r.estado === 'confirmar' ? this.confirmarPercurso() : r }
  }
}
