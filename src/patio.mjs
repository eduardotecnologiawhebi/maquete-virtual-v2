// Cenários de teste para o módulo de despacho (despacho.mjs): dados + executor + verificações automáticas.
// JavaScript puro, sem Three.js nem DOM. UNIDADES: metros, segundos e km/h, as mesmas do despacho.
//
// COMO REPRODUZIR
//   • Na pasta onde estiver o despacho.mjs:  node patio.mjs            (imprime o relatório de todos os cenários)
//                                           node patio.mjs <id>       (só um cenário)
//   • Em código:  import * as despacho from './despacho.mjs'
//                 import {cenarios, executar, verificar} from './patio.mjs'
//                 const r = executar(cenarios[0], despacho)   // {estado, medidas, log, violacoes}
//                 const v = verificar(cenarios[0], despacho)  // [{regra, ok, detalhe}, ...]
//   • Para ver um cenário passo a passo: let e = despacho.criarEstado(cenario.inicio); depois e = despacho.passo(e, 0.5)
//     e, nos instantes de cenario.comandos, e = despacho.comando(e, id, vAlvo).
//   O módulo não importa o despacho: recebe a API como argumento (injeção), então funciona em qualquer pasta.
//
// CADA CENÁRIO tem:
//   id, nome, descricao,
//   inicio    → o argumento de criarEstado(): {trecho, trens:[{id, nome, comprimento, aproximacao, volta, s, v, vAlvo}], config?}
//   comandos  → [{t, id, vAlvo}] aplicados quando o relógio passa de t (segundos)
//   duracao   → segundos simulados (passos de `dt`)
//   esperado  → o que deve acontecer (ordem das reservas, esperas, motivos, retomada, liberação pela cauda)

const comprimentoDoTrem = (vagoes, locomotiva = 5.18 * 3, vagao = 5.63 * 3) => locomotiva + vagoes * vagao // 1 unidade = 3 m

export const cenarios = [
  {
    id: 'passageiros-rapido',
    nome: 'Trem de passageiros mais rápido atrás do cargueiro',
    descricao: 'Um expresso de passageiros (3 carros, 40 km/h) alcança um cargueiro longo (8 vagões, 25 km/h) que está na frente. ' +
      'O cargueiro chega primeiro à boca do trecho comum e fica com a vez. O expresso, mesmo mais rápido, tem de frear antes da boca, ' +
      'esperar a cauda do cargueiro sair e só então voltar a 40 km/h.',
    inicio: {
      trecho: 150,
      trens: [
        { id: 'A', nome: 'Expresso', comprimento: comprimentoDoTrem(3), aproximacao: 250, volta: 800, s: 80, v: 30, vAlvo: 40 },
        { id: 'B', nome: 'Cargueiro', comprimento: comprimentoDoTrem(8), aproximacao: 250, volta: 1000, s: 200, v: 20, vAlvo: 25 }
      ]
    },
    comandos: [],
    duracao: 300,
    esperado: {
      ordemReservas: ['B', 'A'], // as duas primeiras reservas
      esperaMin: { A: 20 }, esperaMax: { A: 120 }, // segundos que o A passa parado na fila
      paradaAntesDaBoca: { A: 250 - 6 }, // posição máxima do A enquanto espera (boca − margem de parada)
      motivo: { A: { codigo: 'passagem-ocupada', por: 'B' } },
      retomada: { id: 'A', depoisDaReservaS: 15, minKmh: 30 } // 15 s depois da reserva o A já voltou a mais de 30 km/h
    }
  },
  {
    id: 'cargueiro-parado-na-ponte',
    nome: 'Cargueiro longo parado dentro do trecho comum',
    descricao: 'Um cargueiro de 30 vagões (cerca de 520 m) está parado com a frente dentro do trecho comum (a ponte), por comando do operador. ' +
      'O expresso chega, freia antes da boca e espera, sem entrar, enquanto o cargueiro segura a via. Aos 150 s o operador manda o cargueiro andar. ' +
      'O expresso só recebe a vez depois que a cauda de 520 m sai do trecho.',
    inicio: {
      trecho: 150,
      trens: [
        { id: 'A', nome: 'Expresso', comprimento: comprimentoDoTrem(3), aproximacao: 250, volta: 800, s: 150, v: 25, vAlvo: 40 },
        { id: 'B', nome: 'Cargueiro', comprimento: comprimentoDoTrem(30), aproximacao: 250, volta: 1400, s: 330, v: 0, vAlvo: 0 }
      ]
    },
    comandos: [{ t: 150, id: 'B', vAlvo: 20 }],
    duracao: 420,
    esperado: {
      ordemReservas: ['A'], // B já começa com a reserva (está dentro); a primeira reserva nova é do A
      esperaMin: { A: 140 }, esperaMax: { A: 300 },
      paradaAntesDaBoca: { A: 250 - 6 },
      motivo: { A: { codigo: 'passagem-ocupada', por: 'B' } },
      liberacao: { id: 'B', depoisDeS: 150, reservaDoProximoEmS: 0.5 }, // a liberação só ocorre depois do comando; o A é reservado no mesmo instante
      retomada: { id: 'A', depoisDaReservaS: 15, minKmh: 25 }
    }
  },
  {
    id: 'chegada-simultanea',
    nome: 'Chegada simultânea na boca do trecho',
    descricao: 'Dois trens idênticos chegam à zona de aviso no mesmo instante e à mesma distância. O desempate é determinístico: quem passou menos vezes ' +
      'e, em último caso, o menor id. Depois disso a fila alterna sozinha (A, B, A, B…), sem que ninguém passe duas vezes seguidas enquanto o outro espera.',
    inicio: {
      trecho: 150,
      trens: [
        { id: 'A', nome: 'Trem A', comprimento: comprimentoDoTrem(3), aproximacao: 250, volta: 800, s: 195, v: 0, vAlvo: 30 },
        { id: 'B', nome: 'Trem B', comprimento: comprimentoDoTrem(3), aproximacao: 250, volta: 800, s: 195, v: 0, vAlvo: 30 }
      ]
    },
    comandos: [],
    duracao: 1200,
    esperado: {
      ordemReservas: ['A', 'B', 'A', 'B', 'A', 'B'],
      esperaMin: { B: 10 }, esperaMax: { B: 120 },
      alternaSemRepetir: true, // nenhuma reserva repete o trem da reserva anterior
      diferencaMaximaDePassagens: 1
    }
  }
]

export const cenarioPorId = id => cenarios.find(c => c.id === id)

// Mesma definição de "dentro do trecho" do despacho.mjs (frente passou da boca e a cauda ainda não saiu).
export function dentroDoTrecho(estado, tr) {
  const cauda = tr.s - tr.comprimento, b = tr.aproximacao + estado.trecho
  return (tr.s > tr.aproximacao && cauda < b) || cauda < b - tr.volta
}

// Executa um cenário e coleta medidas. `api` = {criarEstado, passo, comando} (o módulo despacho.mjs).
export function executar(cenario, api, { dt = 0.5 } = {}) {
  let e = api.criarEstado(structuredClone(cenario.inicio))
  const pendentes = cenario.comandos.map(c => ({ ...c })), log = [], violacoes = []
  const ids = e.trens.map(t => t.id)
  const m = {
    reservas: [], reservasT: [], liberacoes: [], esperaPorTrem: {}, esperaMaxPorTrem: {},
    sMaxEsperando: Object.fromEntries(ids.map(i => [i, -Infinity])), motivos: Object.fromEntries(ids.map(i => [i, []])),
    traco: Object.fromEntries(ids.map(i => [i, []])), tamanhoMaximo: 0, maxDentro: 0, alertas: 0
  }
  for (let t = 0; t < cenario.duracao - 1e-9; t += dt) {
    while (pendentes.length && e.t >= pendentes[0].t) { const c = pendentes.shift(); e = api.comando(e, c.id, c.vAlvo); log.push({ t: e.t, tipo: 'comando', trem: c.id, texto: `comando ${c.vAlvo} km/h` }) }
    e = api.passo(e, dt)
    const dentro = e.trens.filter(x => dentroDoTrecho(e, x)).length
    m.maxDentro = Math.max(m.maxDentro, dentro)
    if (dentro > 1) violacoes.push(`dois trens dentro do trecho em t=${e.t.toFixed(1)}`)
    for (const ev of e.eventos) {
      log.push(ev)
      if (ev.tipo === 'reservou') { m.reservas.push(ev.trem); m.reservasT.push({ trem: ev.trem, t: ev.t }) }
      if (ev.tipo === 'liberou') {
        const dono = e.trens.find(x => x.id === ev.trem), fora = !dentroDoTrecho(e, dono)
        m.liberacoes.push({ trem: ev.trem, t: ev.t, caudaFora: fora })
        if (!fora) violacoes.push(`reserva solta com a cauda de ${ev.trem} ainda no trecho`)
      }
    }
    for (const tr of e.trens) {
      m.traco[tr.id].push({ t: e.t, kmh: tr.v })
      if (tr.situacao === 'na-fila' && tr.v < 0.05) {
        m.sMaxEsperando[tr.id] = Math.max(m.sMaxEsperando[tr.id], tr.s)
        if (tr.motivo && !m.motivos[tr.id].some(x => x.codigo === tr.motivo.codigo && x.por === tr.motivo.por)) m.motivos[tr.id].push({ codigo: tr.motivo.codigo, por: tr.motivo.por })
      }
    }
    m.tamanhoMaximo = Math.max(m.tamanhoMaximo, JSON.stringify(e).length)
  }
  for (const tr of e.trens) { m.esperaPorTrem[tr.id] = tr.espera; m.esperaMaxPorTrem[tr.id] = tr.esperaMax }
  m.alertas = e.alertas.length
  return { estado: e, medidas: m, log, violacoes }
}

// velocidade (km/h) de um trem `depois` segundos depois da primeira reserva dele (null se não houve)
const velocidadeDepoisDaReserva = (m, id, depois) => {
  const r = m.reservasT.find(x => x.trem === id)
  return r ? (m.traco[id].find(x => x.t >= r.t + depois - 1e-9)?.kmh ?? null) : null
}

// Verifica o cenário contra `esperado` e contra as regras gerais. Devolve [{regra, ok, detalhe}].
export function verificar(cenario, api, opcoes) {
  const { medidas: m, violacoes, estado } = executar(cenario, api, opcoes)
  const x = cenario.esperado, out = []
  const ver = (regra, ok, detalhe) => out.push({ regra, ok: !!ok, detalhe })
  ver('nunca há dois trens dentro do trecho', m.maxDentro <= 1 && violacoes.length === 0, violacoes[0] ?? `máximo ${m.maxDentro} dentro`)
  ver('nenhum alerta de invasão', m.alertas === 0, `${m.alertas} alertas`)
  ver('o estado não cresce sem limite', m.tamanhoMaximo < 20000, `${m.tamanhoMaximo} bytes no máximo`)
  ver('a reserva só é solta com a cauda fora do trecho', m.liberacoes.length > 0 && m.liberacoes.every(l => l.caudaFora), `${m.liberacoes.length} liberações`)
  if (x.ordemReservas) {
    const obtido = m.reservas.slice(0, x.ordemReservas.length)
    ver('ordem das reservas', JSON.stringify(obtido) === JSON.stringify(x.ordemReservas), `esperado ${x.ordemReservas.join(',')} · obtido ${obtido.join(',')}`)
  }
  for (const [id, min] of Object.entries(x.esperaMin ?? {})) ver(`${id} espera pelo menos ${min} s`, m.esperaPorTrem[id] >= min, `${m.esperaPorTrem[id].toFixed(1)} s`)
  for (const [id, max] of Object.entries(x.esperaMax ?? {})) ver(`${id} espera no máximo ${max} s`, m.esperaPorTrem[id] <= max, `${m.esperaPorTrem[id].toFixed(1)} s`)
  for (const [id, lim] of Object.entries(x.paradaAntesDaBoca ?? {})) ver(`${id} pára antes da boca (s ≤ ${lim})`, m.sMaxEsperando[id] <= lim + 1e-6, `s máximo esperando ${m.sMaxEsperando[id].toFixed(2)}`)
  for (const [id, mot] of Object.entries(x.motivo ?? {})) ver(`${id} espera pelo motivo certo (${mot.codigo})`, m.motivos[id].some(k => k.codigo === mot.codigo && k.por === mot.por), JSON.stringify(m.motivos[id]))
  if (x.retomada) {
    const v = velocidadeDepoisDaReserva(m, x.retomada.id, x.retomada.depoisDaReservaS)
    ver(`${x.retomada.id} retoma a velocidade depois da reserva`, v !== null && v >= x.retomada.minKmh, `${v === null ? '?' : v.toFixed(1)} km/h ${x.retomada.depoisDaReservaS} s depois`)
  }
  if (x.liberacao) {
    const l = m.liberacoes.find(k => k.trem === x.liberacao.id)
    ver(`${x.liberacao.id} libera só depois de ${x.liberacao.depoisDeS} s`, !!l && l.t >= x.liberacao.depoisDeS, `liberou em t=${l ? l.t.toFixed(1) : '?'}`)
    const r = l && m.reservasT.find(k => k.t >= l.t - 1e-9 && k.trem !== x.liberacao.id)
    ver('o próximo trem é reservado logo depois da liberação', !!r && r.t - l.t <= x.liberacao.reservaDoProximoEmS + 1e-9, r ? `${(r.t - l.t).toFixed(2)} s depois` : 'nenhuma reserva')
  }
  if (x.alternaSemRepetir) ver('as reservas alternam entre os trens', m.reservas.every((id, i) => i === 0 || id !== m.reservas[i - 1]), m.reservas.slice(0, 10).join(','))
  if (x.diferencaMaximaDePassagens !== undefined) {
    const p = estado.trens.map(t => t.passagens), d = Math.max(...p) - Math.min(...p)
    ver(`passagens equilibradas (diferença ≤ ${x.diferencaMaximaDePassagens})`, d <= x.diferencaMaximaDePassagens, `passagens ${p.join(' e ')}`)
  }
  return out
}

export function relatorio(cenario, resultados) {
  const linhas = [`# ${cenario.nome} (${cenario.id})`, cenario.descricao, '']
  for (const r of resultados) linhas.push(`${r.ok ? '✔' : '✖'} ${r.regra} — ${r.detalhe}`)
  return linhas.join('\n')
}

