// Dados de prévia do Riacho para o estudo de pontes (study.js): geometria SVG do curso real, peças atingidas, destinos sugeridos,
// ganho de área comparado ao rio largo na MESMA posição e controles simples para toque. Sem DOM, sem alterar o editor.
//
// gerarPrevia(track, items, candidato, { largura = 5, curva = 1, semente = 1 }) → dados, ou { ok:false, motivo }
//   viewBox [x, z, w, h] (a mesa), camadas { riachoLargo, corredor, agua, margemEsq, margemDir, eixo } com `d` de path SVG (já recortado à mesa),
//   pontes [{ x, z, graus, comprimento, largura, transform }], pecas { atingidas, atingidasRioLargo, movimentos, semEspaco, motivo },
//   ganho { areaRioLargo, areaCorredor, areaRecuperada, percentual, pecasLiberadas }, controles, resumo (texto curto para o #studyStatus)
// paraSVG(previa) → string com o conteúdo do <g id="riverPlan"> e das peças (cores iguais às de study.js: água #398da5).
// Como usar em study.js: no lugar de <line stroke-width="12">, desenhar `paraSVG(previa)`; `planejarRiacho` no lugar de `planejar`.
import { faixa, pecasAtingidas as atingidasLargo } from './faixa.mjs'
import { footprint } from './layout.js'
import { criarCurso } from './curso.mjs'
import { pecasAtingidas, planejarRiacho } from './ocupacao.mjs'

export const CONTROLES = Object.freeze({
  largura: Object.freeze({ tipo: 'controle-deslizante', min: 4, max: 6, passo: 0.5, padrao: 5, rotulo: 'Largura do riacho', unidade: 'unidades' }),
  curva: Object.freeze({ tipo: 'segmentos', padrao: 1, rotulo: 'Curvas', opcoes: Object.freeze([Object.freeze({ valor: 0, rotulo: 'Reto' }), Object.freeze({ valor: 1, rotulo: 'Suave' }), Object.freeze({ valor: 2, rotulo: 'Forte' })]) }),
  semente: Object.freeze({ tipo: 'botao', rotulo: 'Outro desenho', acao: 'proxima-semente', passo: 1 }),
  alvoMinimoToque: 44 // px: altura mínima de cada controle
})
const cx = (n, p = 2) => +n.toFixed(p)
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1] } return Math.abs(s) / 2 }
function recortar(poli, x, z) { // Sutherland–Hodgman contra a mesa [−x,x]×[−z,z]
  let p = poli
  for (const [f] of [[q => x - q[0]], [q => q[0] + x], [q => z - q[1]], [q => q[1] + z]]) {
    const ent = p; p = []
    for (let i = 0; i < ent.length; i++) {
      const a = ent[i], b = ent[(i + 1) % ent.length], fa = f(a), fb = f(b)
      if (fa >= 0) p.push(a)
      if ((fa > 0 && fb < 0) || (fa < 0 && fb > 0)) { const t = fa / (fa - fb); p.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) }
    }
  }
  return p
}
const caminho = p => (p.length < 3 ? '' : 'M' + p.map(q => cx(q[0]) + ',' + cx(q[1])).join('L') + 'Z')

export function gerarPrevia(track, items, candidato, { largura = CONTROLES.largura.padrao, curva = CONTROLES.curva.padrao, semente = 1 } = {}) {
  if (!track || !track.board) throw new TypeError('track inválido')
  if (!Array.isArray(items)) throw new TypeError('items deve ser uma lista')
  const curso = criarCurso(track, candidato, { largura, curva, semente })
  if (!curso.ok) return { ok: false, motivo: curso.motivo, detalhe: curso.detalhe }
  const { x, z } = track.board
  const larg = faixa(candidato), largo = recortar(larg.poligono, x, z)
  const corredor = recortar(curso.poligonos.corredor, x, z)
  const aRio = area(largo), aCor = area(corredor), recuperada = aRio - aCor
  const atingidas = pecasAtingidas(curso, items, 0), atingidasLargas = atingidasLargo(larg, items, footprint, 0)
  const pl = planejarRiacho(track, items, curso)
  const peca = i => { const [w, h] = footprint(items[i]); return { indice: i, kind: items[i][0], x: items[i][1], z: items[i][2], w, h } }
  const pontes = curso.pontes.map(p => ({ x: cx(p.x), z: cx(p.z), graus: cx(p.rotacaoY * 180 / Math.PI + 180, 1) % 360, comprimento: p.comprimento, largura: p.largura, transform: `translate(${cx(p.x)} ${cx(p.z)}) rotate(${cx(-p.yaw * 180 / Math.PI, 2)})` }))
  const dentro = a => a.filter(q => Math.abs(q.x) <= x + 3 && Math.abs(q.z) <= z + 3)
  const resumo = `${curso.pontes.length === 2 ? 'Duas pontes curtas' : 'Uma ponte curta'} · riacho de ${cx(curso.largura, 1)} (água ${cx(curso.larguraAgua, 1)}) · ${!pl.ok ? pl.motivo : pl.semMudanca ? 'Caminho livre' : pl.movimentos.length + ' peça(s) para mover'} · ${cx(recuperada, 0)} u² de terreno a mais que o rio largo`
  return {
    ok: true, curso, viewBox: [-x, -z, 2 * x, 2 * z],
    camadas: {
      riachoLargo: caminho(largo), corredor: caminho(corredor), agua: caminho(recortar(curso.poligonos.agua, x, z)),
      margemEsq: caminho(recortar(curso.poligonos.margemEsq, x, z)), margemDir: caminho(recortar(curso.poligonos.margemDir, x, z)),
      eixo: 'M' + dentro(curso.amostras).map(q => cx(q.x) + ',' + cx(q.z)).join('L')
    },
    pontes,
    pecas: { atingidas: atingidas.map(peca), atingidasRioLargo: atingidasLargas, movimentos: pl.ok ? pl.movimentos.map(m => ({ ...m, ...(() => { const [w, h] = footprint(items[m.indice]); return { w, h } })() })) : [], semEspaco: !pl.ok, motivo: pl.ok ? null : pl.motivo },
    ganho: { areaRioLargo: cx(aRio), areaCorredor: cx(aCor), areaRecuperada: cx(recuperada), percentual: cx(100 * recuperada / aRio, 1), pecasLiberadas: Math.max(0, atingidasLargas.length - atingidas.length) },
    plan: pl, controles: { ...CONTROLES, valores: { largura: curso.largura, curva, semente } }, resumo
  }
}

// Passo de um controle para toque: devolve novos valores (limitados) sem mutar os antigos
export function ajustar(valores, acao) {
  const v = { largura: CONTROLES.largura.padrao, curva: CONTROLES.curva.padrao, semente: 1, ...valores }
  switch (acao?.tipo) {
    case 'largura': v.largura = Math.min(CONTROLES.largura.max, Math.max(CONTROLES.largura.min, Math.round(acao.valor / CONTROLES.largura.passo) * CONTROLES.largura.passo)); break
    case 'curva': if (![0, 1, 2].includes(acao.valor)) throw new RangeError('curva inválida'); v.curva = acao.valor; break
    case 'proxima-semente': v.semente = (v.semente + 1) % 256; break
    default: throw new TypeError('ação desconhecida')
  }
  return v
}

export function paraSVG(p) {
  if (!p?.ok) return ''
  const c = p.camadas, rect = q => `<rect x="${cx(q.x - q.w)}" y="${cx(q.z - q.h)}" width="${cx(2 * q.w)}" height="${cx(2 * q.h)}"`
  return [
    `<path d="${c.riachoLargo}" fill="#398da5" fill-opacity=".14" stroke="#398da5" stroke-width=".12" stroke-dasharray=".6 .5"/>`,
    `<path d="${c.margemEsq}" fill="#8a7a4e"/><path d="${c.margemDir}" fill="#8a7a4e"/><path d="${c.agua}" fill="#398da5"/>`,
    ...p.pontes.map(q => `<rect x="${-q.comprimento / 2}" y="${-q.largura / 2}" width="${q.comprimento}" height="${q.largura}" fill="none" stroke="#ffd54c" stroke-width=".3" transform="${q.transform}"/>`),
    ...p.pecas.atingidas.map(q => `${rect(q)} fill="none" stroke="#ff6b5c" stroke-width=".3"/>`),
    ...p.pecas.movimentos.map(m => `<line x1="${cx(m.de[0])}" y1="${cx(m.de[1])}" x2="${cx(m.para[0])}" y2="${cx(m.para[1])}" stroke="#ffd54c" stroke-width=".25"/>${rect({ x: m.para[0], z: m.para[1], w: m.w, h: m.h })} fill="none" stroke="#ffd54c" stroke-width=".25" stroke-dasharray=".5 .4"/>`)
  ].join('')
}
