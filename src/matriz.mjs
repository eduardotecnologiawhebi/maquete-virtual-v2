// Matriz de ensaios da rodada 4: junta, sobre CÓPIAS dos três exemplos, tudo o que foi entregue (rio/faixa, conflitos/mover, memoria/rio,
// transito/vias, rotas/validar) com os módulos da raiz (storage v8, composicao, encaixe, siding, despacho), em mapas ampliados e reduzidos
// e com composições mistas. Sem DOM e sem WebGL. Nada é relaxado para esconder falha: cada falha traz a RECEITA para reproduzi-la.
// Resultado de cada caso: { id, etapa, ok, pulado?, detalhe, receita }. `ok:false` = falha a investigar; `pulado` = não se aplica
// (ex.: o exemplo não cabe no mapa menor), com a razão.
import { decode, encode } from './storage.js'
import { exemplos } from './exemplos.mjs'
import { makeTrack } from './track.js'
import { boards } from './maps.js'
import { refit } from './siding.js'
import { placements } from './placement.js'
import { setMountain } from './mountain.js'
import { blocked, relocate, conflict, resizeIssue, footprint } from './layout.js'
import { avaliarTodas, avaliarPosicao } from './encaixe.mjs'
import { validarComposicao } from './composicao.mjs'
import { passo } from './despacho.mjs'
import { faixa, pecasAtingidas } from './faixa.mjs'
import { reposicionar } from './mover.mjs'
import { empacotar, separar, restaurar, LIMITE_CODIGO } from './rio.mjs'
import { criarVias, medir, LARGURA_CORPO } from './vias.mjs'
import { validarRio } from './validar.mjs'

export const COMPOSICOES = Object.freeze([
  ['carga', 'tanque', 'passageiros'],
  ['passageiros', 'carga', 'tanque', 'carga'],
  ['tanque', 'tanque', 'passageiros'],
  ['passageiros'],
  ['carga', 'passageiros', 'tanque', 'carga', 'passageiros'],
  [] // só a locomotiva (usada no trânsito; não entra nos testes de código)
])
const MISTAS = COMPOSICOES.filter(c => c.length)
export const PARES = Object.freeze([[0, 2], [3, 0], [2, 3], [5, 5], [5, 3], [1, 0]]) // (A, B) por índice de COMPOSICOES; o último é recusado de propósito (4 vagões)
export const LIMITACOES = Object.freeze([
  'Sem WebGL: a medida é a distância entre eixos de trem (pontos a cada 1,5 unidade), não a malha dos vagões; o limite é a distância mínima de 1,1 unidade.',
  'Um rio por cenário; dois trens (limite do despacho); só o sentido normal.',
  'Mapas menores só se o exemplo couber (resizeIssue); caso contrário o caso é marcado como pulado, nunca forçado.',
  'Exemplos sem desvio ganham um desvio de placements() só para a etapa de trânsito, e o desvio entra no receita.'
])

const copia = x => structuredClone(x)
const tipos = idx => COMPOSICOES[idx]

export function reconstruir(track, board) {
  try {
    let t = makeTrack(track.points.map(p => p.slice()), board)
    if (track.siding) { t = refit(t, track.siding); if (!t) return null }
    if (track.tunnel) { const n = setMountain(t, track.tunnel); if (!n) return null; t = n }
    return t
  } catch { return null } // makeTrack lança quando um ponto não cabe no mapa
}

// Cópia do exemplo i como estado do jogo (decode devolve objetos novos a cada chamada).
export function estadoDoExemplo(i) {
  if (!Number.isInteger(i) || !exemplos[i]) throw new RangeError(`exemplo inexistente: ${i} (há ${exemplos.length})`)
  return decode(exemplos[i].codigo)
}

// Variantes de mapa de um estado: o próprio, os maiores e os menores que ainda comportam o cenário.
export function variantesDeMapa(estado) {
  const atual = estado.track.board, out = [{ mapa: atual.name, estado, original: true }]
  for (const b of boards) {
    if (b.id === atual.id) continue
    const motivo = resizeIssue({ items: estado.items, track: estado.track }, b)
    const t = motivo ? null : reconstruir(estado.track, b)
    if (!t) { out.push({ mapa: b.name, pulado: `não cabe no mapa ${b.name}: ${motivo || 'o desvio ou o túnel não se reencaixam'}` }); continue }
    out.push({ mapa: b.name, estado: { ...copia({ ...estado, track: undefined }), track: t } })
  }
  return out
}

// Garante um desvio no estado (só para o trânsito). Devolve {estado, adicionado} ou null.
function comDesvio(estado) {
  if (estado.track.siding) return { estado, adicionado: null }
  for (const next of placements(estado.track)) {
    const items = relocate(estado.items, next, blocked(estado.items, next))
    if (items) return { estado: { ...estado, track: next, items }, adicionado: { index: next.siding.index, side: next.siding.side, range: next.siding.range } }
  }
  return null
}

function classificar(vias, m) {
  const s = vias.desvio, base = vias.rotas.A, [p, q] = m.onde
  const j = [vias.rotas.A(s.start), vias.rotas.A(s.end)]
  const perto = j.some(([x, z]) => Math.hypot(x - p[0], z - p[1]) < 9 || Math.hypot(x - q[0], z - q[1]) < 9)
  const curva = id => { const a = m.pontos[id], h = ([, , y]) => [-Math.cos(y), Math.sin(y)]; let w = 0; for (const pt of a) { const u = h(a[0]), v = h(pt); w = Math.max(w, Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])))) } return w > 0.05 }
  void base
  return perto ? 'juncao' : (curva('A') || curva('B')) ? 'curva' : 'reta'
}

// 20 voltas (ou `voltas`) medindo a folga física entre os corpos em todos os passos.
export function simularVoltas(vias, { voltas = 20, dt = 0.25, limiteS = 12000 } = {}) {
  let e = vias.estado, folga = Infinity, tempo = 0, onde = null, juntos = 0
  const porCategoria = { juncao: Infinity, curva: Infinity, reta: Infinity }
  while (e.trens.some(t => t.voltas < voltas) && tempo < limiteS) {
    e = passo(e, dt); tempo += dt
    const m = medir(vias, e), cat = classificar(vias, m)
    if (m.folga < porCategoria[cat]) porCategoria[cat] = m.folga
    if (m.folga < folga) { folga = m.folga; onde = { t: tempo, pontos: m.onde, categoria: cat, voltas: e.trens.map(x => x.voltas) } }
    if (m.dois) juntos++
  }
  return { voltas: e.trens.map(t => t.voltas), tempoS: tempo, folga, onde, porCategoria, juntosNoTrechoComum: juntos, concluiu: e.trens.every(t => t.voltas >= voltas) }
}

const receitaDe = (r) => ({ ...r, comando: `import { reproduzir } from './matriz.mjs'; console.log(reproduzir(${JSON.stringify(r)}))` })

// Executa uma receita de trânsito (a mesma usada na matriz) e devolve o resultado da simulação.
export function reproduzir(r) {
  const base = estadoDoExemplo(r.exemplo)
  const mapa = boards.find(b => b.name === r.mapa)
  let est = mapa.id === base.track.board.id ? base : { ...base, track: reconstruir(base.track, mapa) }
  if (r.desvioAdicionado) {
    const next = placements(est.track).find(n => n.siding.index === r.desvioAdicionado.index && n.siding.side === r.desvioAdicionado.side)
    est = { ...est, track: next, items: relocate(est.items, next, blocked(est.items, next)) }
  }
  const vias = criarVias(est.track, r.composicaoA, r.composicaoB, { margemParadaM: r.margemParadaM })
  if (!vias.ok) return { vias: false, motivos: vias.motivos, mensagens: vias.mensagens }
  return { vias: true, ...simularVoltas(vias, { voltas: r.voltas, dt: r.dt }) }
}

export function ensaiarMatriz({ exemplos: lista = exemplos.map((_, i) => i), voltas = 20, dt = 0.25, candidatosPorCenario = 3, paresPorCenario = PARES.length } = {}) {
  if (!Number.isInteger(voltas) || voltas < 1) throw new RangeError('voltas deve ser um inteiro ≥ 1')
  const casos = []
  const add = (c) => { casos.push({ id: casos.length + 1, ...c }); return c }
  for (const i of lista) {
    const original = estadoDoExemplo(i), nome = exemplos[i].nome
    for (const v of variantesDeMapa(original)) {
      const rec = { exemplo: i, mapa: v.mapa }
      if (v.pulado) { add({ etapa: 'mapa', exemplo: nome, mapa: v.mapa, ok: true, pulado: v.pulado, receita: rec }); continue }
      const est = v.estado
      add({ etapa: 'mapa', exemplo: nome, mapa: v.mapa, ok: true, detalhe: v.original ? 'mapa do exemplo' : 'mapa convertido', receita: rec })

      // 1. código com composição mista (v8) e limite
      MISTAS.forEach((comp, k) => {
        const e2 = { ...est, types: comp.slice(), cars: comp.length }
        let ok = true, detalhe = ''
        try {
          const cod = encode(e2), d = decode(cod)
          ok = JSON.stringify(d.types) === JSON.stringify(comp) && d.cars === comp.length && cod.length <= LIMITE_CODIGO && validarComposicao(comp).ok
          detalhe = `v${atob(cod.replaceAll('-', '+').replaceAll('_', '/')).charCodeAt(0)} · ${cod.length} caracteres`
        } catch (e) { ok = false; detalhe = String(e.message) }
        add({ etapa: 'codigo', exemplo: nome, mapa: v.mapa, composicao: comp, ok, detalhe, receita: { ...rec, composicaoA: comp } })
      })

      // 2. rio: candidatos, mover, empacotar/separar, restaurar, validar entre mapas
      const aceitos = avaliarTodas(est.track, est.items).aceitos
      const escolhidos = [...new Set([0, Math.floor(aceitos.length / 2), aceitos.length - 1].filter(x => x >= 0))].slice(0, candidatosPorCenario).map(x => aceitos[x])
      if (!escolhidos.length) add({ etapa: 'rio', exemplo: nome, mapa: v.mapa, ok: true, pulado: 'nenhum candidato aceito neste cenário', receita: rec })
      for (const c of escolhidos) {
        const r2 = { ...rec, rio: { index: c.index, tick: c.tick } }, problemas = []
        const f = faixa(c)
        if (JSON.stringify(pecasAtingidas(f, est.items, footprint)) !== JSON.stringify(c.pecasAfetadas)) problemas.push('faixa × encaixe: peças afetadas divergem')
        const novas = reposicionar(est.track, est.items, c)
        let mover = 'sem espaço (null)'
        if (novas) {
          mover = 'ok'
          novas.forEach((n, k) => { if (conflict(n, novas.filter((_, j) => j !== k), -1, est.track)) problemas.push(`mover: peça ${k} em conflito`) })
          if (novas.some((n, k) => n[0] !== est.items[k][0] || n[3] !== est.items[k][3])) problemas.push('mover: alterou tipo ou orientação')
        }
        const comp = MISTAS[k0(c)], cod = encode({ ...est, types: comp.slice(), cars: comp.length })
        let pacote = 'não cabe (limite)'
        try {
          const env = empacotar(cod, c), s = separar(env), d = decode(s.codigo), back = restaurar(d, s.rio, avaliarPosicao)
          pacote = `${env.length} caracteres`
          if (s.codigo !== cod || s.rio.index !== c.index || s.rio.tick !== c.tick || !back.ok || back.pontes.length !== c.pontes.length) problemas.push('memória: ida e volta divergiu')
        } catch (e) { if (!(e instanceof RangeError)) problemas.push('memória: ' + e.message) }
        const noOriginal = !v.original ? validarRio({ index: c.index, tick: c.tick }, { track: original.track, items: original.items }, { track: est.track, items: est.items }) : null
        if (noOriginal && !avaliarPosicao(original.track, original.items, c.index, c.tick).ok) { /* candidato nasceu neste mapa */ }
        add({ etapa: 'rio', exemplo: nome, mapa: v.mapa, ok: !problemas.length, detalhe: `reta ${c.index}/tick ${c.tick} · ${c.pecasAfetadas.length} peças · mover ${mover} · código ${pacote}${problemas.length ? ' · ' + problemas.join('; ') : ''}`, receita: r2 })
        // o mesmo rio visto do mapa original (só quando ele já existia lá)
        if (!v.original) {
          const noOrig = avaliarPosicao(original.track, original.items, c.index, c.tick)
          if (noOrig.ok) {
            const val = validarRio({ index: c.index, tick: c.tick }, { track: original.track, items: original.items }, { track: est.track, items: est.items })
            add({ etapa: 'validacao', exemplo: nome, mapa: v.mapa, ok: val.acao === 'manter', detalhe: `${val.acao}/${val.status}${val.mudancas.length ? ' · ' + val.mudancas[0] : ''}`, receita: r2 })
          }
        }
        void noOriginal
      }

      // 3. trânsito: duas composições mistas, 20 voltas
      const d = comDesvio(est)
      if (!d) { add({ etapa: 'transito', exemplo: nome, mapa: v.mapa, ok: true, pulado: 'não há onde pôr um desvio neste cenário', receita: rec }); continue }
      for (const [ia, ib] of PARES.slice(0, paresPorCenario)) {
        const r3 = { ...rec, composicaoA: tipos(ia), composicaoB: tipos(ib), desvioAdicionado: d.adicionado, voltas, dt }
        const vias = criarVias(d.estado.track, tipos(ia), tipos(ib))
        if (!vias.ok) { add({ etapa: 'transito', exemplo: nome, mapa: v.mapa, ok: true, pulado: `recusado: ${vias.motivos.join(', ')} — ${vias.resumo}`, receita: receitaDe(r3) }); continue }
        r3.margemParadaM = vias.margemParadaM
        const s = simularVoltas(vias, { voltas, dt })
        const sobreposicao = s.folga <= LARGURA_CORPO, ok = s.concluiu && !sobreposicao && s.juntosNoTrechoComum === 0
        add({
          etapa: 'transito', exemplo: nome, mapa: v.mapa, composicao: [tipos(ia), tipos(ib)], ok,
          detalhe: `voltas ${s.voltas.join('/')} · folga mínima ${s.folga.toFixed(2)} (junção ${fmt(s.porCategoria.juncao)}, curva ${fmt(s.porCategoria.curva)}, reta ${fmt(s.porCategoria.reta)})${sobreposicao ? ' · SOBREPOSIÇÃO em t=' + s.onde.t + ' s (' + s.onde.categoria + ')' : ''}${!s.concluiu ? ' · NÃO CONCLUIU as voltas' : ''}${s.juntosNoTrechoComum ? ' · dois no trecho comum' : ''}`,
          medida: s, receita: receitaDe(r3)
        })
      }
    }
  }
  const falhas = casos.filter(c => !c.ok), puladas = casos.filter(c => c.pulado)
  const sims = casos.filter(c => c.medida)
  return {
    casos, falhas, resumo: {
      casos: casos.length, ok: casos.length - falhas.length, falhas: falhas.length, puladas: puladas.length, simulacoes: sims.length,
      voltasSimuladas: sims.reduce((a, c) => a + c.medida.voltas.reduce((x, y) => x + y, 0), 0),
      folgaMinima: sims.length ? Math.min(...sims.map(c => c.medida.folga)) : null
    }, limitacoes: LIMITACOES
  }
}
const fmt = n => (Number.isFinite(n) ? n.toFixed(2) : '—')
const k0 = c => (c.index + c.tick) % MISTAS.length
