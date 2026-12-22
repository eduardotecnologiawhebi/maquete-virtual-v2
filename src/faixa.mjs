// Faixa do rio + pontes de um candidato de encaixe.mjs, para colisão EXATA com peças retangulares. Funções puras, sem DOM nem imports.
// Entrada: um candidato aceito de `candidatos()` / `avaliarPosicao()` de encaixe.mjs (usa x, z, rumo ou yaw, rio e pontes).
// Não repete o algoritmo de candidatos: só usa a geometria que o candidato já traz.
//
// GEOMETRIA (plano XZ, unidades da cena)
//   faixa do rio  retângulo orientado: |u| ≤ 6 ao longo do trilho (u) e w de rio.de a rio.ate perpendicular a ele (w), isto é,
//                 de borda a borda da mesa, igual ao `recorte` do terreno e à água de agua.js (X local ±6);
//   pontes        um retângulo por ponte (1 ou 2): 12 de comprimento (u) por 3,92 de largura (|w| ≤ 1,96 = treliças de ponte.js),
//                 cada uma no eixo do próprio trilho. Elas ficam dentro da faixa, mas são reportadas à parte.
//   peça          retângulo alinhado aos eixos, centro (x, z) e meias-medidas (w, h), como `footprint` de layout.js.
// FOLGA (m): `folga(x,z,w,h)` é a distância euclidiana mínima entre a peça e a faixa quando separados (≥ 0) e, quando se sobrepõem,
//   o NEGATIVO da menor translação que os separaria (< 0). Tangência exata → folga 0 → NÃO é sobreposição com margem 0.
//   `sobrepoe(x, z, w, h, margem = 0)` = folga < margem. A margem é uma distância (cantos arredondados, não um quadrado maior):
//   com margem 0,25 a peça tem de ficar a pelo menos 0,25 da água, que é o tick de 0,25 de encaixe.mjs.
// Tolerância numérica: 1e-9 (uma peça tangente por arredondamento continua tangente).

export const FAIXA = Object.freeze({ meiaLargura: 6, meiaLarguraPonte: 1.96, tolerancia: 1e-9 })
const EPS = FAIXA.tolerancia

function numeros(...v) { return v.every(Number.isFinite) }
function eixos(c) {
  if (Array.isArray(c.rumo) && numeros(...c.rumo)) { const n = Math.hypot(c.rumo[0], c.rumo[1]); return [c.rumo[0] / n, c.rumo[1] / n] }
  if (Number.isFinite(c.yaw)) return [-Math.cos(c.yaw), Math.sin(c.yaw)]
  throw new TypeError('candidato sem rumo nem yaw')
}
// retângulo orientado → 4 cantos (sentido anti-horário no plano u,w)
function retangulo(cx, cz, ux, uz, meiaU, wMin, wMax) {
  const nx = -uz, nz = ux
  const p = (u, w) => [cx + ux * u + nx * w, cz + uz * u + nz * w]
  return { cx, cz, ux, uz, nx, nz, meiaU, wMin, wMax, cantos: [p(-meiaU, wMin), p(meiaU, wMin), p(meiaU, wMax), p(-meiaU, wMax)] }
}
// projeção de um conjunto de pontos num eixo
const proj = (pts, ax, az) => { let lo = Infinity, hi = -Infinity; for (const [x, z] of pts) { const d = x * ax + z * az; if (d < lo) lo = d; if (d > hi) hi = d } return [lo, hi] }
function distSegPonto(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2))
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz))
}
// folga assinada entre dois retângulos convexos (listas de cantos): >0 distância, <0 penetração, 0 tangente
function folgaConvexos(A, B, eixosA, eixosB) {
  let pen = Infinity
  for (const [ax, az] of [...eixosA, ...eixosB]) {
    const [a0, a1] = proj(A, ax, az), [b0, b1] = proj(B, ax, az)
    const o = Math.min(a1, b1) - Math.max(a0, b0) // > 0: se sobrepõem neste eixo
    if (o < pen) pen = o
  }
  if (pen > EPS) return -pen // sobrepostos em todos os eixos: penetração mínima
  if (Math.abs(pen) <= EPS) return 0 // tangentes
  // separados: distância mínima entre as bordas
  let d = Infinity
  for (let i = 0; i < 4; i++) {
    for (const q of B) d = Math.min(d, distSegPonto(q[0], q[1], A[i], A[(i + 1) % 4]))
    for (const q of A) d = Math.min(d, distSegPonto(q[0], q[1], B[i], B[(i + 1) % 4]))
  }
  return d
}

export function faixa(candidato) {
  const c = candidato
  if (!c || typeof c !== 'object' || c.ok === false || !numeros(c.x, c.z) || !c.rio || !numeros(...c.rio.de, ...c.rio.ate)) throw new TypeError('faixa(candidato): informe um candidato aceito de encaixe.mjs')
  const [ux, uz] = eixos(c), nx = -uz, nz = ux
  const wDe = (c.rio.de[0] - c.x) * nx + (c.rio.de[1] - c.z) * nz, wAte = (c.rio.ate[0] - c.x) * nx + (c.rio.ate[1] - c.z) * nz
  const wMin = Math.min(wDe, wAte), wMax = Math.max(wDe, wAte)
  const rio = retangulo(c.x, c.z, ux, uz, FAIXA.meiaLargura, wMin, wMax)
  const lista = Array.isArray(c.pontes) && c.pontes.length ? c.pontes : [{ x: c.x, z: c.z, yaw: c.yaw }]
  const pontes = lista.map(p => {
    if (!numeros(p.x, p.z)) throw new TypeError('ponte do candidato sem posição')
    const [px, pz] = Number.isFinite(p.yaw) ? [-Math.cos(p.yaw), Math.sin(p.yaw)] : [ux, uz]
    return retangulo(p.x, p.z, px, pz, FAIXA.meiaLargura, -FAIXA.meiaLarguraPonte, FAIXA.meiaLarguraPonte)
  })
  const pesos = r => [[r.ux, r.uz], [r.nx, r.nz]]
  const pecaEixos = [[1, 0], [0, 1]]
  const cantosPeca = (x, z, w, h) => [[x - w, z - h], [x + w, z - h], [x + w, z + h], [x - w, z + h]]
  const checar = (x, z, w, h) => { if (!numeros(x, z, w, h) || w < 0 || h < 0) throw new RangeError('peça inválida: x, z, w, h finitos e w, h ≥ 0') }
  const contra = (r, x, z, w, h) => folgaConvexos(cantosPeca(x, z, w, h), r.cantos, pecaEixos, pesos(r))
  const folga = (x, z, w, h) => { checar(x, z, w, h); return contra(rio, x, z, w, h) }
  const sobrepoe = (x, z, w, h, margem = 0) => {
    if (!Number.isFinite(margem) || margem < 0) throw new RangeError('margem deve ser um número ≥ 0')
    return folga(x, z, w, h) < margem - EPS
  }
  // quais pontes (índices) a peça encosta, com a mesma margem
  const detalhe = (x, z, w, h, margem = 0) => {
    checar(x, z, w, h)
    const f = folga(x, z, w, h)
    const nasPontes = pontes.map((p, i) => (contra(p, x, z, w, h) < margem - EPS ? i : -1)).filter(i => i >= 0)
    return { sobrepoe: f < margem - EPS, folga: f, noRio: f < margem - EPS, pontes: nasPontes }
  }
  return {
    centro: [c.x, c.z], rumo: [ux, uz], normal: [nx, nz], extensaoW: [wMin, wMax],
    poligono: rio.cantos.map(p => p.slice()), poligonosPontes: pontes.map(p => p.cantos.map(q => q.slice())),
    folga, sobrepoe, detalhe, quantidadePontes: pontes.length
  }
}

// Atalho: índices das peças que a faixa atinge. `items` = [[kind,x,z,turn],…]; `pegada([kind,x,z,turn])` → [w,h] (layout.footprint).
export function pecasAtingidas(f, items, pegada, margem = 0) {
  const out = []
  items.forEach((it, i) => { const [w, h] = pegada(it); if (f.sobrepoe(it[1], it[2], w, h, margem)) out.push(i) })
  return out
}
