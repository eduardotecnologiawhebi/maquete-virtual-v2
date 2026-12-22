// Gera, de forma determinística, os cenários de exemplo da rodada 5 e seus códigos de storage.js. Sem DOM, rede nem globais do Node.
//   rio     "Vale do rio" (mapa Original): rio viável, cenário decorado sem nenhum conflito e nada sobre a água.
//   patio   "Pátio de dois trens" (mapa Ampliado): desvio de 36 unidades para dois trens de três vagões, cenário decorado sem conflitos.
//   combinado (extra) "Vale com pátio" (mapa Ampliado): o desvio na reta longa e o rio atravessando as duas retas curtas. A matriz de
//     tentativas com as inviabilidades está em `tentarCombinar()`.
// Para reproduzir: `node cli.mjs` imprime os códigos; `construir()` devolve os mesmos objetos. Nada da raiz é alterado.
import { encode } from './storage.js'
import { makeTrack } from './track.js'
import { boards } from './maps.js'
import { addSiding, minSpan, ticks } from './siding.js'
import { conflict, footprint } from './layout.js'
import { avaliarPosicao, avaliarTodas } from './encaixe.mjs'
import { faixa } from './faixa.mjs'
import { empacotar } from './rio.mjs'
import { criarVias } from './vias.mjs'

export const BASE = Object.freeze({ engine: 1, speed: 24, dir: 1, light: true, divert: false })
export const COMPOSICAO = Object.freeze(['carga', 'tanque', 'passageiros']) // a do jogador; o trem B do despacho usa PARES.patio.B
export const PARES = Object.freeze({ patio: { A: ['carga', 'tanque', 'passageiros'], B: ['tanque', 'passageiros', 'carga'] } })
const retangulo = (b, k = 1) => [[22, 12], [-22, 12], [-22, -12], [22, -12]].map(p => p.map(v => Math.round(v * (b.scale === 1 ? 1 : b.scale === 1.5 ? 1.5 : 2) * k)))
const rnd = s => () => ((s = Math.imul(1664525, s) + 1013904223 >>> 0) / 4294967296)

// Decoração determinística: varre a mesa e põe peças onde `conflict` aceita (coordenadas em décimos, como o código guarda) e
// fora da faixa do rio com folga `folgaRio`.
export function decorar(track, { semente, quantas, tipos, estacao = null, faixas = [], folgaRio = 0.6 }) {
  const b = track.board, r = rnd(semente), itens = []
  const ok = it => !conflict(it, itens, -1, track) && faixas.every(f => !f.sobrepoe(it[1], it[2], ...footprint(it), folgaRio))
  if (estacao) { // `estacao` = posição preferida [6, x, z, turn]; se não couber, procura a mais próxima do centro da mesa
    const cand = [estacao]
    for (let z = -(track.board.z - 5); z <= track.board.z - 5; z += 1) for (let x = -(track.board.x - 8); x <= track.board.x - 8; x += 2) cand.push([6, x, z, estacao[3]])
    cand.sort((p, q) => Math.hypot(p[1] - estacao[1], p[2] - estacao[2]) - Math.hypot(q[1] - estacao[1], q[2] - estacao[2]))
    const lugar = cand.find(ok)
    if (lugar) itens.push(lugar)
  }
  for (let k = 0; k < quantas * 40 && itens.length < quantas + (estacao ? 1 : 0); k++) {
    const kind = tipos[Math.floor(r() * tipos.length)]
    const it = [kind, +((r() * 2 - 1) * (b.x - 2)).toFixed(1) + 0, +((r() * 2 - 1) * (b.z - 2)).toFixed(1) + 0, Math.floor(r() * 4)] // + 0 troca −0 por 0 (o código não guarda o sinal)
    if (ok(it)) itens.push(it)
  }
  return itens
}

const montar = (nome, descricao, track, items, extra = {}) => {
  const estado = { ...BASE, track, items, cars: COMPOSICAO.length, types: COMPOSICAO.slice(), ...extra }
  return { nome, descricao, estado, codigo: encode(estado) }
}

export function construir() {
  // 1) Vale do rio: oval Original, ponte no meio das duas retas longas, nada sobre a água
  const o = boards[0], trilho1 = makeTrack(retangulo(o), o)
  const rio = avaliarPosicao(trilho1, [], 0, 60)
  const f1 = faixa(rio)
  const itens1 = decorar(trilho1, { semente: 41, quantas: 52, tipos: [0, 0, 1, 1, 2, 3, 4, 5], estacao: [6, 0, 8, 0], faixas: [f1] })
  const vale = montar('Vale do rio', 'Oval pequena com um rio no meio, ponte dupla e a mesa decorada. Nada fica sobre a água.', trilho1, itens1)
  vale.rio = { index: rio.index, tick: rio.tick }
  vale.codigoComRio = empacotar(vale.codigo, vale.rio)

  // 2) Pátio de dois trens: oval Ampliada com desvio de 36 unidades na reta longa
  const a = boards[1], base2 = makeTrack(retangulo(a), a)
  const trilho2 = addSiding(base2, 0, 1, [8, 8 + 36 * ticks])
  const itens2 = decorar(trilho2, { semente: 77, quantas: 70, tipos: [0, 0, 1, 1, 2, 2, 3, 4, 5], estacao: [6, 0, -4, 0] })
  const patio = montar('Pátio de dois trens', 'Oval ampliada com desvio para dois trens de três vagões, armazéns e a estação no centro.', trilho2, itens2)

  // 3) Extra: os dois recursos juntos (rio nas retas curtas, desvio na reta longa de cima)
  const comb = encontrarCombinado()
  return { vale, patio, combinado: comb }
}

function encontrarCombinado() {
  const a = boards[1], t = addSiding(makeTrack(retangulo(a), a), 0, 1, [8, 8 + 36 * ticks])
  const r = avaliarTodas(t, []).aceitos.filter(c => c.tipo === 'par' && c.index === 1).sort((x, y) => Math.abs(x.tick - 36) - Math.abs(y.tick - 36))[0]
  if (!r) return null
  const f = faixa(r)
  const itens = decorar(t, { semente: 5, quantas: 60, tipos: [0, 0, 1, 1, 2, 3, 4, 5], estacao: [6, 0, -4, 0], faixas: [f] })
  const c = montar('Vale com pátio', 'O pátio de dois trens com um rio atravessando as duas laterais curtas.', t, itens)
  c.rio = { index: r.index, tick: r.tick }
  c.codigoComRio = empacotar(c.codigo, c.rio)
  return c
}

// Matriz de tentativas de juntar rio e desvio (3 mapas × 2 pares de retas do rio), com o motivo de cada fracasso.
// O desvio é o mais comprido que a reta longa aceita, até 36 unidades (dois trens de 3 vagões pedem ≈ 34).
export function tentarCombinar() {
  const linhas = []
  for (const b of boards) {
    const base = makeTrack(retangulo(b), b), reta0 = base.straights.find(l => l.index === 0).length
    const vao = Math.min(36, Math.floor((reta0 - 0.5) * ticks - 8) / ticks - 1)
    const siding = addSiding(base, 0, 1, [8, 8 + Math.floor(vao * ticks)])
    for (const par of ['longas', 'curtas']) {
      const alvo = c => (par === 'longas' ? c.index === 0 || c.index === 2 : c.index === 1 || c.index === 3)
      const l = { mapa: b.name, reta: par === 'longas' ? 'longas (0 e 2)' : 'curtas (1 e 3)', retaLonga: reta0, vaoDoDesvio: siding ? vao : null }
      if (!siding) { linhas.push({ ...l, ok: false, candidatos: 0, motivos: ['não há desvio possível'], motivo: 'não há desvio possível' }); continue }
      const vias = criarVias(siding, COMPOSICAO, PARES.patio.B)
      const cands = avaliarTodas(siding, [], { passo: 1 }).aceitos.filter(alvo)
      const rej = {}; for (const x of avaliarTodas(siding, [], { passo: 4 }).rejeitados.filter(alvo)) rej[x.motivo] = (rej[x.motivo] || 0) + 1
      const motivos = []
      if (!cands.length) motivos.push('nenhuma posição de ponte aceita (' + (Object.keys(rej).join(', ') || 'sem retas') + ')')
      if (!vias.ok) motivos.push('dois trens de 3 vagões não cabem: ' + vias.mensagens[0])
      linhas.push({ ...l, ok: !motivos.length, candidatos: cands.length, vias: vias.ok ? 'ok' : vias.motivos.join(','), rejeicoes: rej, motivos, motivo: motivos.join(' + ') || null })
    }
  }
  return linhas
}
