// Ensaios comparando o Rio largo (faixa de 12) com o Riacho (corredor sinuoso de 4 a 6) nos exemplos, num circuito diagonal e em mapas expandidos.
// Só funções puras e Three.js em Node; sem DOM. Usa as tarefas 1 a 7 desta rodada e src/ (somente leitura).
//
//   contarPosicoes(track, items, proibe, kind, { passo = 0.5, turn = 0 })  posições da grade onde a peça pode ficar: sem conflito de jogo
//                                                                          (mesa, túnel, trilhos, outras peças) e sem tocar a água (`proibe(x,z,w,h)`)
//   compararRios(estado, candidato, { largura, curva, semente })           área seca recuperada + posições novas de casa, árvore e estação
//   demonstrarCasa(estado, candidato, opcoes)                              uma casa em coordenadas reais, na faixa antiga, agora livre
//   conferirConsistencia(estado, candidato, opcoes)                        prévia × terreno × colisão × restauração
//   custos(curso)                                                          triângulos e tempo de CPU: rio largo atual × riacho × leve
//   ensaioCompleto()                                                       tudo, nos exemplos, no diagonal e nos três mapas
import * as THREE from 'three'
import { makeTrack } from './track.js'
import { boards } from './maps.js'
import { rivers } from './river-examples.js'
import { separar } from './rio.mjs'
import { decode, encode } from './storage.js'
import { avaliarPosicao, avaliarTodas } from './encaixe.mjs'
import { faixa } from './faixa.mjs'
import { conflict, footprint } from './layout.js'
import { criarRio } from './agua.js'
import { criarCurso } from './curso.mjs'
import { sobrepoe, folga } from './ocupacao.mjs'
import { criarSolo } from './terreno.mjs'
import { criarRiacho } from './riacho.mjs'
import { montarRiacho } from './curta.mjs'
import { gerarPrevia } from './previa.mjs'
import { empacotarRiacho, separarRiacho, restaurarRiacho } from './config.mjs'

export const PECAS = Object.freeze({ arvore: 0, pinheiro: 1, casa: 2, estacao: 6 })
const rectDe = (kind, turn) => footprint([kind, 0, 0, turn])

export function contarPosicoes(track, items, proibe, kind, { passo = 0.5, turn = 0 } = {}) {
  const b = track.board, [w, h] = rectDe(kind, turn)
  let n = 0
  for (let x = -b.x; x <= b.x + 1e-9; x += passo) for (let z = -b.z; z <= b.z + 1e-9; z += passo) {
    const it = [kind, +x.toFixed(2), +z.toFixed(2), turn]
    if (conflict(it, items, -1, track)) continue
    if (proibe(it[1], it[2], w, h)) continue
    n++
  }
  return n
}

export function compararRios(estado, candidato, opcoes = {}) {
  const { track, items } = estado, curso = criarCurso(track, candidato, opcoes)
  if (!curso.ok) return { ok: false, motivo: curso.motivo }
  const f = faixa(candidato), largo = (x, z, w, h) => f.sobrepoe(x, z, w, h, 0), riacho = (x, z, w, h) => sobrepoe(curso, x, z, w, h, 0)
  const previa = gerarPrevia(track, items, candidato, opcoes)
  const posicoes = {}
  for (const [nome, kind, turn] of [['arvore', PECAS.arvore, 0], ['casa', PECAS.casa, 0], ['estacaoDeitada', PECAS.estacao, 0], ['estacaoEmPe', PECAS.estacao, 1]]) {
    const a = contarPosicoes(track, items, largo, kind, { turn }), b = contarPosicoes(track, items, riacho, kind, { turn })
    posicoes[nome] = { rioLargo: a, riacho: b, novas: b - a }
  }
  // área seca = área da mesa fora da água, descontando trilhos (touches) e peças já colocadas (pegadas)
  const area = (proibe) => { const bd = track.board, passo = 0.5; let n = 0; for (let x = -bd.x; x < bd.x; x += passo) for (let z = -bd.z; z < bd.z; z += passo) { if (proibe(x + passo / 2, z + passo / 2, passo / 2, passo / 2)) continue; if (track.touches(x + passo / 2, z + passo / 2, passo / 2, passo / 2)) continue; if (items.some(it => { const [w, h] = footprint(it); return Math.abs(x + passo / 2 - it[1]) < w + passo / 2 && Math.abs(z + passo / 2 - it[2]) < h + passo / 2 })) continue; n++ } return n * passo * passo }
  const livreLargo = area(largo), livreRiacho = area(riacho)
  return { ok: true, curso, largura: curso.largura, curva: curso.variante, ganho: previa.ganho, posicoes, areaLivre: { rioLargo: +livreLargo.toFixed(1), riacho: +livreRiacho.toFixed(1), recuperada: +(livreRiacho - livreLargo).toFixed(1) }, pecasAtingidas: { rioLargo: previa.pecas.atingidasRioLargo.length, riacho: previa.pecas.atingidas.length } }
}

// Uma casa na faixa antiga de 12, agora livre. Procura a que fica mais afastada do corredor (dentro da faixa), em décimos de unidade
export function demonstrarCasa(estado, candidato, opcoes = {}) {
  const { track, items } = estado, curso = criarCurso(track, candidato, opcoes)
  if (!curso.ok) return null
  const f = faixa(candidato), [w, h] = rectDe(PECAS.casa, 0), b = track.board
  let melhor = null
  for (let x = -b.x; x <= b.x; x += 0.1) for (let z = -b.z; z <= b.z; z += 0.1) {
    const casa = [PECAS.casa, +x.toFixed(1), +z.toFixed(1), 0]
    if (!f.sobrepoe(casa[1], casa[2], w, h, 0)) continue // dentro da faixa antiga
    if (conflict(casa, items, -1, track)) continue
    if (sobrepoe(curso, casa[1], casa[2], w, h, 0.25)) continue
    const folgaAgua = folga(curso, casa[1], casa[2], w, h)
    if (!melhor || folgaAgua < melhor.folgaDoRiacho) melhor = { casa, folgaDoRiacho: +folgaAgua.toFixed(2), folgaDoRioLargo: +f.folga(casa[1], casa[2], w, h).toFixed(2) }
  }
  return melhor && { ...melhor, pegada: [w, h], faixaAntiga: { centro: f.centro, meiaLargura: 6 }, riacho: { largura: curso.largura, eixoMaisProximo: curso.amostras.reduce((m, a) => Math.min(m, Math.hypot(a.x - melhor.casa[1], a.z - melhor.casa[2])), Infinity) } }
}

export function conferirConsistencia(estado, candidato, opcoes = {}) {
  const { track, items } = estado, curso = criarCurso(track, candidato, opcoes), falhas = []
  if (!curso.ok) return { ok: false, falhas: ['curso recusado: ' + curso.motivo] }
  const previa = gerarPrevia(track, items, candidato, opcoes)
  // 1) terreno × colisão: ponto coberto pelo chão ⇔ colisão com o corredor (folga ≥ 0), em 3000 pontos da mesa
  const solo = criarSolo(curso), p = solo.getAttribute('position'), ix = solo.index, tris = []
  for (let t = 0; t < ix.count / 3; t++) tris.push([0, 1, 2].map(k => [p.getX(ix.getX(t * 3 + k)), p.getZ(ix.getX(t * 3 + k))]))
  const dentro = (q, [a, b, c]) => { const s = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]); const d1 = s(a, b, q), d2 = s(b, c, q), d3 = s(c, a, q); return (d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0) }
  let amostras = 0, errosTerreno = 0
  const bd = track.board
  for (let i = 0; i < 3000; i++) {
    const x = ((i * 0.6180339887) % 1 * 2 - 1) * bd.x, z = ((i * 0.7548776662) % 1 * 2 - 1) * bd.z, f = folga(curso, x, z, 0, 0)
    if (Math.abs(f) < 0.03) continue
    amostras++
    const coberto = tris.some(t => dentro([x, z], t))
    if (coberto !== (f > 0)) errosTerreno++
  }
  if (errosTerreno) falhas.push(`terreno × colisão: ${errosTerreno}/${amostras} pontos discordam`)
  // 2) prévia × terreno: a área do corredor na mesa da prévia bate com a do chão (contagem de pontos)
  let dentroCorredor = 0, total = 0
  for (let x = -bd.x; x < bd.x; x += 0.25) for (let z = -bd.z; z < bd.z; z += 0.25) { total++; if (folga(curso, x + 0.125, z + 0.125, 0, 0) < 0) dentroCorredor++ }
  const aGrade = dentroCorredor / total * 4 * bd.x * bd.z
  if (Math.abs(aGrade - previa.ganho.areaCorredor) > 0.02 * previa.ganho.areaCorredor + 1) falhas.push(`prévia × grade: ${previa.ganho.areaCorredor} vs ${aGrade.toFixed(1)}`)
  // 3) prévia × colisão: as peças atingidas da prévia são exatamente as que a colisão acusa
  const acusadas = items.map((it, i) => { const [w, h] = footprint(it); return sobrepoe(curso, it[1], it[2], w, h, 0) ? i : -1 }).filter(i => i >= 0)
  if (JSON.stringify(acusadas) !== JSON.stringify(previa.pecas.atingidas.map(q => q.indice))) falhas.push('prévia × colisão: peças atingidas diferem')
  // 4) restauração: empacota com a config, reabre e recria o mesmo curso
  const cod = encode({ track, items, engine: 1, cars: 3, speed: 20, dir: 1, light: true, divert: false, types: undefined })
  let restaurado = null
  try {
    const novo = empacotarRiacho(cod, { index: candidato.index, tick: candidato.tick }, { largura: curso.largura, curva: opcoes.curva ?? 1, semente: opcoes.semente ?? 1 }), lido = separarRiacho(novo)
    restaurado = restaurarRiacho(decode(lido.codigo), lido, { avaliarPosicao, criarCurso })
    if (!restaurado.ok || JSON.stringify(restaurado.curso.amostras) !== JSON.stringify(curso.amostras)) falhas.push('restauração: curso reaberto difere')
  } catch (e) { falhas.push('restauração: ' + e.message) }
  return { ok: !falhas.length, falhas, amostras, areaCorredor: previa.ganho.areaCorredor, areaGrade: +aGrade.toFixed(1), pecasAtingidas: acusadas.length }
}

export function custos(curso) {
  const contar = g => { let tri = 0, v = 0; g.traverse(o => { if (o.geometry) { v += o.geometry.getAttribute('position')?.count || 0; tri += (o.geometry.index ? o.geometry.index.count : o.geometry.getAttribute('position').count) / 3 * (o.isInstancedMesh ? o.count : 1) } }); return { triangulos: Math.round(tri), vertices: v } }
  const medir = (r, n = 200) => { const t = performance.now(); for (let i = 0; i < n; i++) r.atualizar(1 / 60); return +((performance.now() - t) / n).toFixed(3) }
  const antigo = criarRio(), completo = criarRiacho(curso), leve = criarRiacho(curso, { leve: true })
  const out = {
    rioLargoAtual: { ...contar(antigo.grupo), msPorAtualizacao: medir(antigo) }, riacho: { ...contar(completo.grupo), msPorAtualizacao: medir(completo) }, riachoLeve: { ...contar(leve.grupo), msPorAtualizacao: medir(leve) },
    solo: criarSolo(curso).userData.solo.triangulos
  }
  completo.liberar(); leve.liberar()
  return out
}

// Casos do ensaio: exemplos, circuito diagonal e ovais nos três mapas
export function casos() {
  const out = []
  for (const [i, nome] of [[0, 'Vale do rio'], [2, 'Vale com pátio']]) { const s = separar(rivers[i].codigo), d = decode(s.codigo); out.push({ nome, estado: d, candidato: avaliarPosicao(d.track, d.items, s.rio.index, s.rio.tick) }) }
  const a = 35 * Math.PI / 180, rot = ([x, z]) => [Math.round(x * Math.cos(a) - z * Math.sin(a)), Math.round(x * Math.sin(a) + z * Math.cos(a))]
  const diag = makeTrack([[22, 12], [-22, 12], [-22, -12], [22, -12]].map(rot), boards[1])
  out.push({ nome: 'Circuito diagonal 35° (Ampliado)', estado: { track: diag, items: [] }, candidato: avaliarTodas(diag, [], { passo: 2 }).aceitos.find(c => c.tipo === 'par' && c.tick > 60) })
  for (const b of boards) { const t = makeTrack([[22, 12], [-22, 12], [-22, -12], [22, -12]].map(p => p.map(v => Math.round(v * b.scale))), b), c = avaliarTodas(t, []).aceitos.find(x => x.tipo === 'par' && x.tick >= 4 * (t.straights[0].length / 2) - 4); if (c) out.push({ nome: `Oval ${b.name}`, estado: { track: t, items: [] }, candidato: c }) }
  return out
}

export function ensaioCompleto(opcoes = { largura: 5, curva: 1, semente: 1 }) {
  return casos().map(c => ({ nome: c.nome, circuito: c.estado.track.board.name, pecas: c.estado.items.length, candidato: { index: c.candidato.index, tick: c.candidato.tick, tipo: c.candidato.tipo }, comparacao: (({ curso, ...r }) => r)(compararRios(c.estado, c.candidato, opcoes)), casa: demonstrarCasa(c.estado, c.candidato, opcoes), consistencia: conferirConsistencia(c.estado, c.candidato, opcoes), custos: custos(criarCurso(c.estado.track, c.candidato, opcoes)) }))
}
export { montarRiacho, THREE }
