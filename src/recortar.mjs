// Recorta o canal do rio de uma malha de chão que JÁ está em coordenadas do mundo. Só 'three' e a faixa de faixa.mjs; sem DOM.
// recortarSolo(geometry, candidato, { meiaLargura = 6 }) → BufferGeometry NOVA (a entrada nunca é alterada).
//
// O canal é a faixa |u| < meiaLargura em torno do eixo do candidato (centro x,z e rumo de encaixe.mjs), SEM limite em w: corta o chão
// de borda a borda, também nos trechos além da mesa (a água ali é o `prolongamentoDaAgua` de recorte.js). u = (x − cx)·hx + (z − cz)·hz.
// Cada triângulo é cortado pelos dois semiplanos u ≥ +meia e u ≤ −meia (Sutherland–Hodgman); sobra um polígono convexo de cada lado,
// triangulado em leque na mesma ordem dos vértices, então o sentido das faces (normal para cima) é mantido.
// Atributos: TODOS são interpolados linearmente pela posição do corte (position, normal, uv, color, uv1, …). A normal é renormalizada.
//   Atributos inteiros/normalizados (ex.: cor Uint8) saem como Float32 (a interpolação não cabe em inteiros).
// Grupos (materiais): cada grupo da entrada é recortado separadamente e os grupos da saída mantêm o materialIndex.
// Saída: sempre indexada, com vértices por polígono (sem soldar), mais `userData.recorte` = { areaRestante, areaRemovida (em XZ), triangulos }.
import * as THREE from 'three'
import { faixa, FAIXA } from './faixa.mjs'

const EPS = 1e-9

export function recortarSolo(geometry, candidato, { meiaLargura = FAIXA.meiaLargura } = {}) {
  if (!geometry || !geometry.isBufferGeometry || !geometry.getAttribute('position')) throw new TypeError('geometry deve ser uma BufferGeometry com position')
  if (geometry.getAttribute('position').itemSize !== 3) throw new TypeError('position deve ter itemSize 3')
  if (!Number.isFinite(meiaLargura) || meiaLargura <= 0) throw new RangeError('meiaLargura deve ser positiva')
  const f = faixa(candidato) // valida o candidato
  const [cx, cz] = f.centro, [hx, hz] = f.rumo
  const u = (x, z) => (x - cx) * hx + (z - cz) * hz

  const nomes = Object.keys(geometry.attributes)
  const attrs = nomes.map(n => geometry.getAttribute(n))
  const pos = geometry.getAttribute('position')
  const indice = geometry.index
  const nTri = (indice ? indice.count : pos.count) / 3
  if (!Number.isInteger(nTri)) throw new RangeError('a malha não tem triângulos completos')
  const vert = (t, k) => (indice ? indice.getX(t * 3 + k) : t * 3 + k)

  const saida = nomes.map(() => [])
  const novoIdx = []
  let total = 0, areaRestante = 0
  const emitirVertice = v => { for (let a = 0; a < nomes.length; a++) saida[a].push(...v[a]); return total++ }

  // um vértice = lista de arrays por atributo; interpolação ao longo da aresta
  const ler = i => attrs.map(at => { const o = []; for (let c = 0; c < at.itemSize; c++) o.push(at.getComponent(i, c)); return o })
  const mistura = (a, b, t) => a.map((arr, k) => arr.map((x, c) => x + (b[k][c] - x) * t))
  const du = v => u(v[0][0], v[0][2])
  function cortar(poli, sinal) { // mantém sinal·u ≥ meia
    const out = []
    for (let i = 0; i < poli.length; i++) {
      const a = poli[i], b = poli[(i + 1) % poli.length]
      const fa = sinal * du(a) - meiaLargura, fb = sinal * du(b) - meiaLargura
      if (fa >= -EPS) out.push(a)
      if ((fa > EPS && fb < -EPS) || (fa < -EPS && fb > EPS)) out.push(mistura(a, b, fa / (fa - fb)))
    }
    return out
  }
  const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i][0], b = p[(i + 1) % p.length][0]; s += a[0] * b[2] - b[0] * a[2] } return Math.abs(s) / 2 }

  const grupos = geometry.groups && geometry.groups.length ? geometry.groups : [{ start: 0, count: nTri * 3, materialIndex: 0, __sem: true }]
  const novosGrupos = []
  for (const g of grupos) {
    const inicio = novoIdx.length
    for (let t = g.start / 3; t < (g.start + g.count) / 3; t++) {
      const tri = [0, 1, 2].map(k => ler(vert(t, k)))
      for (const sinal of [1, -1]) {
        const p = cortar(tri, sinal)
        if (p.length < 3 || area(p) < 1e-12) continue
        areaRestante += area(p)
        const base = p.map(emitirVertice)
        for (let i = 1; i < p.length - 1; i++) novoIdx.push(base[0], base[i], base[i + 1])
      }
    }
    if (!g.__sem) novosGrupos.push({ start: inicio, count: novoIdx.length - inicio, materialIndex: g.materialIndex })
  }

  const g = new THREE.BufferGeometry()
  nomes.forEach((n, a) => {
    const at = attrs[a], arr = new Float32Array(saida[a])
    if (n === 'normal') for (let i = 0; i < arr.length; i += 3) { const l = Math.hypot(arr[i], arr[i + 1], arr[i + 2]); if (l > 0) { arr[i] /= l; arr[i + 1] /= l; arr[i + 2] /= l } }
    g.setAttribute(n, new THREE.BufferAttribute(arr, at.itemSize))
  })
  g.setIndex(total > 65535 ? new THREE.Uint32BufferAttribute(novoIdx, 1) : new THREE.Uint16BufferAttribute(novoIdx, 1))
  for (const ng of novosGrupos) g.addGroup(ng.start, ng.count, ng.materialIndex)
  // área original em XZ para a conta de "removida"
  let areaOriginal = 0
  for (let t = 0; t < nTri; t++) areaOriginal += area([0, 1, 2].map(k => [[pos.getX(vert(t, k)), pos.getY(vert(t, k)), pos.getZ(vert(t, k))]]))
  g.userData = { recorte: { areaRestante, areaRemovida: areaOriginal - areaRestante, areaOriginal, triangulos: novoIdx.length / 3, meiaLargura } }
  return g
}

// Área do canal dentro de um quadrado centrado na origem de lado `lado` (sem malha): 2·meia × comprimento da corda do eixo no quadrado.
export function areaDoCanalNoQuadrado(lado, candidato, meiaLargura = FAIXA.meiaLargura) {
  const f = faixa(candidato), [cx, cz] = f.centro, [hx, hz] = f.rumo, h = lado / 2
  // largura do canal ao longo de w: o canal é {|u| ≤ meia}; área = ∫ (comprimento em u dentro do quadrado) dw — calculada por amostragem exata de polígono
  const quad = [[-h, -h], [h, -h], [h, h], [-h, h]]
  let poli = quad
  for (const sinal of [1, -1]) {
    const out = []
    for (let i = 0; i < poli.length; i++) {
      const a = poli[i], b = poli[(i + 1) % poli.length]
      const fa = meiaLargura - sinal * ((a[0] - cx) * hx + (a[1] - cz) * hz), fb = meiaLargura - sinal * ((b[0] - cx) * hx + (b[1] - cz) * hz)
      if (fa >= -EPS) out.push(a)
      if ((fa > EPS && fb < -EPS) || (fa < -EPS && fb > EPS)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) }
    }
    poli = out
  }
  let s = 0
  for (let i = 0; i < poli.length; i++) { const a = poli[i], b = poli[(i + 1) % poli.length]; s += a[0] * b[1] - b[0] * a[1] }
  return Math.abs(s) / 2
}
