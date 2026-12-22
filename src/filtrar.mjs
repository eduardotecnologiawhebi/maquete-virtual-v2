// Remove da grama e dos detalhes de land.js tudo o que cairia dentro do canal do rio. Só 'three' e faixa.mjs; sem DOM.
// filtrarDetalhes(geometry, candidato, { margem = 0, meiaLargura = 6, tamanhoDoGrupo = 3 }) → BufferGeometry NOVA (a entrada não é tocada).
//
// UNIDADE REMOVIDA = "lâmina": o grupo de `tamanhoDoGrupo` vértices consecutivos (malha sem índice) ou de índices consecutivos (malha
//   indexada). Em land.js a grama é uma malha SEM índice em que cada lâmina é um triângulo de 3 vértices (tamanhoDoGrupo = 3, o padrão);
//   para os tufos `detail.leaf` (caixas indexadas de 36 índices) use tamanhoDoGrupo = 36. A lâmina é removida INTEIRA ou mantida inteira:
//   nunca se corta a lâmina nem se reordena. Posições, cores e qualquer outro atributo por vértice das lâminas mantidas saem idênticos,
//   na mesma ordem, no mesmo tipo de array (Float32Array etc.). Grupos de material são recalculados.
// Critério (o canal é |u| < meiaLargura + margem, sem limite em w, como em recorte/leito): a lâmina é removida quando a faixa de u dos
//   seus vértices [uMin, uMax] intersecta o canal, ou seja uMin < meia + margem E uMax > −(meia + margem). Assim cai a lâmina que
//   começa dentro, cruza a borda ou só pende sobre a água pela ponta; a que fica toda fora, mesmo encostada, permanece (margem 0).
// u = (x − cx)·hx + (z − cz)·hz com o centro e o rumo do candidato (qualquer ângulo, inclusive diagonal).
// Saída: userData.filtro = { total, mantidas, removidas, tamanhoDoGrupo, margem }.
import * as THREE from 'three'
import { faixa, FAIXA } from './faixa.mjs'

export function filtrarDetalhes(geometry, candidato, { margem = 0, meiaLargura = FAIXA.meiaLargura, tamanhoDoGrupo = 3 } = {}) {
  if (!geometry || !geometry.isBufferGeometry) throw new TypeError('geometry deve ser uma BufferGeometry')
  const pos = geometry.getAttribute('position')
  if (!pos || pos.itemSize !== 3) throw new TypeError('geometry precisa de position com itemSize 3')
  if (!Number.isFinite(margem) || margem < 0) throw new RangeError('margem deve ser um número ≥ 0')
  if (!Number.isFinite(meiaLargura) || meiaLargura <= 0) throw new RangeError('meiaLargura deve ser positiva')
  if (!Number.isInteger(tamanhoDoGrupo) || tamanhoDoGrupo < 1) throw new RangeError('tamanhoDoGrupo deve ser um inteiro ≥ 1')
  const f = faixa(candidato)
  const [cx, cz] = f.centro, [hx, hz] = f.rumo, lim = meiaLargura + margem
  const idx = geometry.index, n = idx ? idx.count : pos.count
  if (n % tamanhoDoGrupo) throw new RangeError(`${n} ${idx ? 'índices' : 'vértices'} não é múltiplo de tamanhoDoGrupo (${tamanhoDoGrupo})`)
  const px = pos.array, passo = pos.itemSize, off = pos.offset || 0, stride = pos.data ? pos.data.stride : passo
  const lerU = i => (px[i * stride + off] - cx) * hx + (px[i * stride + off + 2] - cz) * hz // eslint-disable-line
  const grupos = n / tamanhoDoGrupo, manter = new Uint8Array(grupos)
  let mantidas = 0
  for (let g = 0; g < grupos; g++) {
    let lo = Infinity, hi = -Infinity
    for (let k = 0; k < tamanhoDoGrupo; k++) {
      const i = idx ? idx.getX(g * tamanhoDoGrupo + k) : g * tamanhoDoGrupo + k, u = lerU(i)
      if (u < lo) lo = u
      if (u > hi) hi = u
    }
    if (!(lo < lim && hi > -lim)) { manter[g] = 1; mantidas++ }
  }

  const saida = new THREE.BufferGeometry()
  if (idx) {
    const novo = new (idx.array.constructor)(mantidas * tamanhoDoGrupo)
    let w = 0
    for (let g = 0; g < grupos; g++) if (manter[g]) for (let k = 0; k < tamanhoDoGrupo; k++) novo[w++] = idx.array[g * tamanhoDoGrupo + k]
    for (const nome of Object.keys(geometry.attributes)) saida.setAttribute(nome, geometry.getAttribute(nome).clone())
    saida.setIndex(new THREE.BufferAttribute(novo, 1))
    for (const gr of geometry.groups) { // reaplica os grupos sobre o novo índice
      let a = 0, c = 0
      for (let g = 0; g < grupos; g++) { const ini = g * tamanhoDoGrupo; if (ini >= gr.start && ini < gr.start + gr.count && manter[g]) c += tamanhoDoGrupo; if (ini < gr.start && manter[g]) a += tamanhoDoGrupo }
      if (c) saida.addGroup(a, c, gr.materialIndex)
    }
  } else {
    for (const nome of Object.keys(geometry.attributes)) {
      const at = geometry.getAttribute(nome), is = at.itemSize, ar = at.array, novo = new ar.constructor(mantidas * tamanhoDoGrupo * is)
      let w = 0
      for (let g = 0; g < grupos; g++) {
        if (!manter[g]) continue
        const a = g * tamanhoDoGrupo * is, b = a + tamanhoDoGrupo * is
        novo.set(ar.subarray(a, b), w); w += b - a
      }
      saida.setAttribute(nome, new THREE.BufferAttribute(novo, is, at.normalized))
    }
    for (const gr of geometry.groups) {
      let a = 0, c = 0
      for (let g = 0; g < grupos; g++) { const ini = g * tamanhoDoGrupo; if (ini >= gr.start && ini < gr.start + gr.count && manter[g]) c += tamanhoDoGrupo; if (ini < gr.start && manter[g]) a += tamanhoDoGrupo }
      if (c) saida.addGroup(a, c, gr.materialIndex)
    }
  }
  saida.userData = { filtro: { total: grupos, mantidas, removidas: grupos - mantidas, tamanhoDoGrupo, margem } }
  return saida
}
