// Realoca só as peças que ficam sobre o rio/pontes de um candidato de encaixe.mjs. Funções puras, sem DOM.
// Usa a busca em espiral de layout.relocate (e layout.conflict para as regras de colisão do jogo), mas enxerga a faixa do rio
// como se fosse um trilho: passa a relocate uma "pista" cujo `touches` também acusa a faixa (rio/faixa.mjs). Assim a peça
// movida nunca cai na água, nos trilhos, no túnel, fora da mesa nem sobre outra peça.
// A CONFIRMAÇÃO do cliente (mostrar quais peças mudam e de quanto) fica com o Codex: `planejar` devolve a lista de movimentos.
// Índices, tipos (kind) e orientações (turn) ficam como estão; só x e z das peças afetadas mudam. Nada é descartado.
// Se qualquer peça afetada não couber, devolve null e não altera a entrada.
import { relocate, footprint } from './layout.js'
import { faixa } from './faixa.mjs'

export const MARGENS = Object.freeze({ afetadas: 0, destino: 0.25 }) // afetada = sobre a água; destino = a pelo menos 0,25 da água

function validar(track, items, candidato) {
  if (!track || typeof track.touches !== 'function' || !track.board) throw new TypeError('track inválido')
  if (!Array.isArray(items) || !items.every(it => Array.isArray(it) && it.length >= 4 && it.slice(0, 4).every(Number.isFinite))) throw new TypeError('items deve ser uma lista de [kind, x, z, turn]')
}

// Pista que também conflita com a faixa do rio (a original não é alterada).
function pistaComRio(track, f, margem) {
  return { ...track, touches: (x, z, w, h, m) => track.touches(x, z, w, h, m) || f.sobrepoe(x, z, w, h, margem) }
}

// Plano: quais peças mudam e para onde. `novas` é null quando não cabe.
export function planejar(track, items, candidato, { margemAfetadas = MARGENS.afetadas, margemDestino = MARGENS.destino } = {}) {
  validar(track, items, candidato)
  const f = faixa(candidato)
  const afetadas = []
  items.forEach((it, i) => { const [w, h] = footprint(it); if (f.sobrepoe(it[1], it[2], w, h, margemAfetadas)) afetadas.push(i) })
  if (!afetadas.length) return { ok: true, afetadas, movimentos: [], novas: items.map(it => it.slice()), semMudanca: true }
  const novas = relocate(items, pistaComRio(track, f, margemDestino), afetadas)
  if (!novas) return { ok: false, afetadas, movimentos: [], novas: null, motivo: `Não há espaço livre para ${afetadas.length} ${afetadas.length === 1 ? 'peça' : 'peças'} fora do rio.` }
  const movimentos = afetadas.map(i => ({
    indice: i, kind: items[i][0], turn: items[i][3], de: [items[i][1], items[i][2]], para: [novas[i][1], novas[i][2]],
    distancia: Math.hypot(novas[i][1] - items[i][1], novas[i][2] - items[i][2])
  }))
  return { ok: true, afetadas, movimentos, novas, semMudanca: false }
}

// Nova lista de peças ou null (nada é alterado). Mesma ordem, mesmos índices, tipos e orientações.
export function reposicionar(track, items, candidato, opcoes) {
  const p = planejar(track, items, candidato, opcoes)
  return p.ok ? p.novas : null
}
