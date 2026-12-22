// Expresso · Duas estações. Mapa Grande com tabuleiro de meia profundidade Z=38 só aqui (cópia local), três vias na reta Sul
// (estação com desvio interno Z=25 · principal livre Z=28 · desvio externo Z=31 com a doca do cargueiro), o ramo curto pelo túnel
// de leste e o ramo longo em viaduto por cima da linha baixa. A simulação está em circuito.mjs; aqui ficam a geometria e o cenário.
import { comprimentoM } from './composicao.mjs'
import { makeTrack } from './track.js'
import { boards } from './maps.js'
import { addSiding } from './siding.js'
import { setMountain } from './mountain.js'
import { criarLago } from './lago.mjs'
import { indiceDePontos, METROS } from './geo.mjs'
import { criarCircuito } from './circuito.mjs'
import { conflict, footprint } from './layout.js'
import { PECAS } from './pecas.mjs'
import { trajetoLongo, pecaDeRota, raioMinimoPolilinha, perfisDaPeca } from './trajeto.mjs'

// Grande copiado só para este mapa: meia profundidade 38 em vez de 32 (o terminal fica inteiro dentro da mesa). boards global intacto.
export const TABULEIRO = Object.freeze({ ...boards.at(-1), z: 38 })
export const ALTURA_VIADUTO = 3.4 // altura do plano de rolamento do ramo longo sobre a linha baixa (u)
export const LONGO = Object.freeze({
  uA: 274.0, uB: 313.3, t1: 9, tFim: 2.6,
  cantos: Object.freeze([[-46, -13.7], [-46, 14.7], [26, 17.6]]), raios: Object.freeze([30, 13.3, 13.3, 20]),
  altura: ALTURA_VIADUTO,
  // estações do perfil vertical (distância horizontal d em u): plano em terra, rampa quíntica, plataforma sobre as duas travessias, rampa de volta
  estacoes: () => [[0, 0], [2, 0], [70, ALTURA_VIADUTO], [111, ALTURA_VIADUTO], [178, 0]]
})
export const TERMINAL = Object.freeze({
  zTrilho: 31, plataforma: Object.freeze({ z0: 32.0, z1: 33.2, x0: -27, x1: 27, topo: 0.55 }),
  armazens: Object.freeze([-18, -6, 6, 18]), zArmazem: 35.0, paradaS: 8
})

const padrao = () => ({ A: false, B: false, parar: false })
export function mapaDuplo({ trem, decorar, limites }) {
  const board = TABULEIRO
  const planicie = makeTrack([[49, 28], [-49, 28], [-49, 17], [-34, 9], [-34, -9], [-49, -17], [-49, -28], [49, -28], [49, -17], [32, -13], [32, 13], [49, 17]], board, { 9: 7.5, 10: 7.5 })
  const tunel = planicie.straights.find(l => l.index === 9)
  const base = setMountain(planicie, { index: 9, tick: Math.round(tunel.length * 2) })
  const river = criarLago(base)
  const vias = [0, 6].map(i => {
    const centro = Math.round(base.straights.find(l => l.index === i).length * 2)
    return addSiding(base, i, -1, [centro - 152, centro + 152]).siding
  })
  const externo = addSiding(base, 0, 1, [19, 323]).siding // Z=31: terminal de carga (só o cargueiro B)
  const todas = [...vias, externo]
  const viasExtras = todas.map((v, i) => ({ ...v, id: 'via' + i, agulhas: [] }))
  const M = METROS, L = base.length * M

  // ------------------------------------------------------------ trajeto longo (viaduto)
  const longo = trajetoLongo(base, LONGO)
  const longoAmostras = []
  for (let d = 0; d <= longo.comprimentoU; d += 0.4) longoAmostras.push(longo.peca.amostra(d))
  const longoPts = longoAmostras.map(p => [p[0], p[2]])
  const T = TERMINAL, P = T.plataforma
  const dentroTerminal = (x, z, w, h) => Math.abs(x) < P.x1 + 1 + w && z + h > P.z0 - 0.6
  const track = {
    ...base, viasExtras,
    touches: (x, z, w, h, m = .93) => base.touches(x, z, w, h, m) || dentroTerminal(x, z, w, h) ||
      todas.some(v => v.path.some(([u, t]) => Math.abs(x - u) < w + m && Math.abs(z - t) < h + m)) ||
      longoPts.some(([u, t]) => Math.abs(x - u) < w + m + .55 && Math.abs(z - t) < h + m + .55)
  }

  // ------------------------------------------------------------ peças e blocos (metros)
  const catalogo = new Map()
  const reg = (id, nome, tipo) => { if (!catalogo.has(id)) catalogo.set(id, { id, nome, tipo }); return id }
  const montar = (id, p3d, blocos, ref0u, ref1u) => ({ id, comprimentoM: p3d.comprimento * M, amostra: d => p3d.amostra(d / M), blocos, ref0M: ref0u * M, ref1M: ref1u * M, p3d })
  const divide = (a, b, n, prefixo, nome, tipo) => Array.from({ length: n }, (_, k) => ({ id: reg(prefixo + k, nome, tipo), a: a + (b - a) * k / n, b: a + (b - a) * (k + 1) / n }))
  const ramo = (len, E, S, pre, nomeE, nomeS, meio) => [
    { id: reg(E, nomeE, 'juncao'), a: 0, b: pre }, ...meio(pre, len - pre), { id: reg(S, nomeS, 'juncao'), a: len - pre, b: len }
  ]
  const [sul, norte] = vias
  const nomesPatio = ['Sul', 'Norte']
  const pecasRamo = (via, i) => {
    const rotaP = base.route, ref0 = via.start, ref1 = via.end
    const p = pecaDeRota(rotaP, ref0, ref1), d = pecaDeRota(via.route, via.start, via.end + via.extra)
    const mk = (peca, tipo, prefixo, nome) => montar(`Y${i}-${tipo}`, peca, ramo(peca.comprimento * M, 'E' + i, 'S' + i, 30, 'Entrada ' + nomesPatio[i], 'Saída ' + nomesPatio[i], (a, b) => divide(a, b, 5, prefixo + i, nome + ' ' + nomesPatio[i], tipo)), ref0, ref1)
    const opcoes = { principal: mk(p, 'principal', 'P', 'Principal'), desvio: mk(d, 'desvio', 'D', 'Desvio') }
    if (i === 0) opcoes.doca = mk(pecaDeRota(externo.route, externo.start, externo.end + externo.extra), 'doca', 'X', 'Terminal')
    return opcoes
  }
  const [uA, uB] = [LONGO.uA, LONGO.uB]
  const comuns = [
    [sul.end, norte.start, 'C0', 'E1', 'S0'], [norte.end, uA, 'C1', 'E2', 'S1'], [uB, base.length + sul.start, 'C2', 'E0', 'S2']
  ].map(([a, b, id, depois, antes]) => {
    const p = pecaDeRota(base.route, a, b), len = p.comprimento * M, n = Math.max(2, Math.round(len / 36))
    const blocos = [{ id: reg(antes, '', 'juncao'), a: 0, b: 3 }, ...divide(3, len - 3, n, id, 'Trecho ' + id, 'comum'), { id: reg(depois, '', 'juncao'), a: len - 3, b: len }]
    return montar(id, p, blocos, a, b)
  })
  const ramo2 = (() => {
    const curto = pecaDeRota(base.route, uA, uB), lc = curto.comprimento * M, ll = longo.comprimentoU * M
    const mkc = ramo(lc, 'E2', 'S2', 24, 'Entrada do ramo', 'Saída do ramo', (a, b) => [{ id: reg('T', 'Túnel de leste', 'curto'), a, b }])
    const mkl = ramo(ll, 'E2', 'S2', 24, 'Entrada do ramo', 'Saída do ramo', (a, b) => divide(a, b, 10, 'L', 'Viaduto', 'longo'))
    return { curto: montar('Y2-curto', curto, mkc, uA, uB), longo: montar('Y2-longo', longo.peca, mkl, uA, uB) }
  })()
  const nomesJ = { E0: 'Entrada Sul', S0: 'Saída Sul', E1: 'Entrada Norte', S1: 'Saída Norte', E2: 'Entrada do ramo', S2: 'Saída do ramo' }
  for (const [id, nome] of Object.entries(nomesJ)) catalogo.set(id, { id, nome, tipo: 'juncao' })
  const ciclo = [
    { id: 'Y0', tipo: 'ramo', ramo: 0, entrada: 'E0', saida: 'S0', opcoes: pecasRamo(sul, 0) },
    { id: 'C0', tipo: 'comum', peca: comuns[0] },
    { id: 'Y1', tipo: 'ramo', ramo: 1, entrada: 'E1', saida: 'S1', opcoes: pecasRamo(norte, 1) },
    { id: 'C1', tipo: 'comum', peca: comuns[1] },
    { id: 'Y2', tipo: 'ramo', ramo: 2, entrada: 'E2', saida: 'S2', opcoes: ramo2 },
    { id: 'C2', tipo: 'comum', peca: comuns[2] }
  ]
  for (const it of ciclo) { const ps = it.tipo === 'comum' ? [it.peca] : Object.values(it.opcoes); it.ref0M = ps[0].ref0M; it.ref1M = ps[0].ref1M }

  // ------------------------------------------------------------ trens, pátios, escolhas
  const trens = [trem('A', 'Expresso', 'Expresso', Array(8).fill('passageiros'), 3, 40, 40),
    trem('B', 'Cargueiro', 'Cargueiro', Array(4).fill(['carga', 'tanque']).flat(), 0, 12, 12)]
  trens[0].s0 = L - 21
  trens[1].s0 = 172
  const patios = vias.map((via, i) => ({
    nome: nomesPatio[i], saida: 'S' + i, via, inicio: via.start * M, fim: via.end * M,
    parada: (via.start + via.end) / 2 * M + trens[0].comprimentoM / 2,
    pedido: padrao(), ativa: padrao(), modo: 'auto'
  }))
  const escolha = { trajeto: { A: 'curto', B: 'curto' }, doca: false }
  const rotas = {}
  for (const { id } of trens) rotas[id] = { id, volta: base.length, voltaM: L, cabeca: 0, nativa: base.route, metros: s => base.route(s / M) }

  // ------------------------------------------------------------ agulhas e sinais
  const indices = [base.path, ...todas.map(v => v.path), longoPts].map(pts => indiceDePontos(pts.map(p => [p[0], p[1]])))
  const agulhas = [], sinais = []
  const juncao = (id, u, ramo, padraoPos) => {
    const [x, z, rotacaoY] = base.route(u)
    agulhas.push({ id, bloco: id, nome: nomesJ[id], x, z, rotacaoY, ramo, padrao: padraoPos })
  }
  vias.forEach((v, i) => { juncao('E' + i, v.start, i, 'principal'); juncao('S' + i, v.end, i, 'principal') })
  juncao('E2', uA, 2, 'curto'); juncao('S2', uB, 2, 'curto')
  const ladoLivre = (x, z, a, dist) => {
    const fx = -Math.cos(a), fz = Math.sin(a), nx = -fz, nz = fx
    let m = null
    for (const l of [-1, 1]) { const X = x + l * dist * nx, Z = z + l * dist * nz, d = Math.min(...indices.map(i => i.distancia(X, Z, 8))); if (!m || d > m.d) m = { d, X, Z } }
    return [m.X, m.Z]
  }
  const sinal = (id, bloco, x, z, rotacaoY, y = 0) => sinais.push({ id, bloco, rota: 'AB', tipo: 'principal', x, z, y, rotacaoY })
  { // Sul: entrada antes da agulha e saída entre a principal e o desvio externo; Norte: do lado de fora
    const [ex, ez, ea] = base.route(sul.start - 7 / M); sinal('sE0', 'E0', ex, ez + 1.7, ea)
    const [sx, sz, sa] = base.route(sul.end - 12.5); sinal('sS0', 'S0', sx, sz + 1.5, sa)
    const [dx, dz, da] = base.route(sul.start + 8); sinal('sD', 'X00', dx, dz + 4.7, da)
    const [nx, nz, na] = base.route(norte.start - 7 / M); sinal('sE1', 'E1', nx, nz - 1.7, na)
    const [mx, mz, ma] = base.route(norte.end - 12.5); sinal('sS1', 'S1', mx, mz - 1.7, ma)
    const [ax, az, aa] = base.route(uA - 2.5); const [lx, lz] = ladoLivre(ax, az, aa, 1.9); sinal('sE2', 'E2', lx, lz, aa)
    const [cx, cz, ca] = base.route(uB - 5); const [kx, kz] = ladoLivre(cx, cz, ca, 1.9); sinal('sS2c', 'S2', kx, kz, ca)
    const [lx2, lz2, h2] = longo.filete.ponto(longo.horizontalU - 9), la2 = Math.PI - h2
    const [ox, oz] = ladoLivre(lx2, lz2, la2, 1.9)
    sinal('sS2l', 'S2', ox, oz, la2)
  }
  const blocos = [...catalogo.values()].map(b => ({ ...b, uso: {} }))

  // ------------------------------------------------------------ cenário
  const regioes = []
  for (const s of [-1, 1]) {
    const faixa = { x: [-43, 43], z: s < 0 ? [-21, -6] : [5, 21] }
    regioes.push([2, 7, faixa], [3, 1, faixa], [4, 6, faixa], [0, 16, faixa], [1, 12, faixa])
  }
  regioes.push([1, 9, { x: [-46, 46], z: [-36.5, -30.8] }], [0, 6, { x: [-47, 47], z: [-37, -30.8] }], [1, 6, { x: [29, 48], z: [31.6, 37] }],
    [1, 6, { x: [-48, -29], z: [31.6, 37] }], [0, 4, { x: [-48, 48], z: [35.5, 37.2] }, 300])
  regioes.push([1, 14, { x: [36, 48], z: [-11, 11] }], [0, 8, { x: [-48, -38], z: [-12, 12] }])
  const items = decorar(track, indices, regioes, 20261214, (x, z, w, h) =>
    (Math.abs(x) < 7 + w && Math.abs(z) > 17 - h && Math.abs(z) < 31) || river.curso.amostras.some(p => Math.abs(p.x - x) < w + .8 && p.dir[1] < z + h + .8 && p.esq[1] > z - h - .8) ||
    sinais.some(s => Math.abs(x - s.x) < 1 + w && Math.abs(z - s.z) < 1 + h))
  items.unshift([6, 0, 21.4, 0], [6, 0, -21.4, 2])
  // Construções da loja (V2): cada uma procura o lugar livre mais próximo do ponto pedido; árvores no caminho saem.
  const molhado = (x, z, w, h) => river.curso.amostras.some(p => Math.abs(p.x - x) < w + .9 && p.dir[1] < z + h + .9 && p.esq[1] > z - h - .9)
  const pedidos = [['barroca', -14, 12, 0], ['matriz', 17, -13.5, 2], ['predio', 24, 13.5, 0], ['hospital', 13, 11.5, 0], ['posto', -24.5, 15.5, 0], ['moderna', -6, -13, 0], ['silo', -25, -14.5, 1], ['metalico', -20, -13, 0],
    ['mineradora', 41, 0, 1], ['cimenteiro', 40, 7.5, 1], ['combustivel', 33, 33.6, 0], ['subestacao', -42.5, 5, 1], ['rural', 30, -13, 1], ['outdoor', -9.5, 21.8, 2], ['outdoor', 40, 23.5, 2], ['gente', 15, 18.5, 0], ['gente', -17, 17, 1], ['poste', 9.5, 18.6, 0], ['poste', -9.6, 18.4, 0], ['coqueiro', 10, 3.6, 0], ['coqueiro', 14, 3.2, 0], ['coqueiro', 20, 2.6, 0]]
  for (const [modelo, px, pz, giro] of pedidos) {
    const kind = PECAS.findIndex(p => p.modelo === modelo)
    busca: for (let raio = 0; raio <= 9; raio += .5) for (let a = 0; a < 6.28; a += raio ? .6 / Math.max(.6, raio) : 7) {
      const item = [kind, Math.round((px + raio * Math.cos(a)) * 10) / 10, Math.round((pz + raio * Math.sin(a)) * 10) / 10, giro], [w, h] = footprint(item)
      const fixas = items.filter(i => i[0] > 1)
      if (conflict(item, fixas, -1, track) || molhado(item[1], item[2], w, h) || sinais.some(s => Math.abs(item[1] - s.x) < .7 + w && Math.abs(item[2] - s.z) < .7 + h) || longoPts.some(([u, t]) => Math.abs(item[1] - u) < w + 2 && Math.abs(item[2] - t) < h + 2)) continue
      for (let i = items.length - 1; i >= 0; i--) { const [k, x, z] = items[i]; if (k < 2 && Math.abs(x - item[1]) < w + .7 && Math.abs(z - item[2]) < h + .7) items.splice(i, 1) }
      items.push(item); break busca
    }
  }
  // Passagens de nível nas pontas das retas Sul e Norte
  const CANCELA = PECAS.findIndex(p => p.passagem)
  for (const [x, z] of [[-41.1, 28], [41.3, -28]]) {
    for (let i = items.length - 1; i >= 0; i--) if (Math.abs(items[i][1] - x) < 2.4 && Math.abs(items[i][2] - z) < 5.4) items.splice(i, 1)
    items.push([CANCELA, x, z, 0])
  }

  const geometria = {
    tabuleiro: { x: board.x, z: board.z },
    sul: { principalZ: 28, internoZ: 25, externoZ: 31, inicioU: sul.start, fimU: sul.end, trechoU: sul.end - sul.start, uteisU: sul.end - sul.start - 20, uteisM: (sul.end - sul.start - 20) * M },
    longo: { comprimentoU: longo.comprimentoU, horizontalU: longo.horizontalU, curtoU: uB - uA, raios: longo.raios, altura: ALTURA_VIADUTO, uA, uB },
    j: { uA, uB }
  }
  const mapa = {
    id: 'ultrapassagens', nome: 'Expresso · Duas estações', tabuleiro: board.id, track, river, items, viasExtras, rotas, trens, blocos, sinais, agulhas, preferencias: [], limites, patios,
    topo: { ciclo, voltaM: L }, escolha, longo: { ...longo, amostras: longoAmostras, uA, uB }, terminal: { ...TERMINAL, externo, zPlataforma: P }, geometria, indices
  }
  return mapa
}

export function simDuplo(mapa) {
  return criarCircuito(mapa)
}
export { raioMinimoPolilinha, perfisDaPeca, comprimentoM }
