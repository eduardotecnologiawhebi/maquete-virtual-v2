// Ocupação do Riacho: colisão EXATA de peças (retângulos alinhados aos eixos, como layout.footprint) com o curso real e as pontes
// curtas, e o plano de realocação compatível com mover.mjs. Funções puras, sem DOM nem Three.js. Não altera as entradas.
//
// Modelo de colisão
//   • O corredor é a vizinhança de raio `meia` do eixo (polilinha de curso.amostras): peça e corredor se tocam se a distância do
//     retângulo ao eixo for < meia. Como o raio de curvatura do eixo é ≥ meia + 0,6 (curso.mjs), isto é exato, em reta e em curva.
//   • folga(curso, x, z, w, h) = distância do retângulo ao eixo − meia: ≥ 0 separado, < 0 sobreposto. Se o eixo atravessa o retângulo
//     o valor é −meia (limite inferior; mover.mjs só precisa do sinal). Tangente (folga 0) NÃO é sobreposição com margem 0.
//   • Pontes: retângulo orientado no eixo do trilho, comprimento (largura + 1,6) × 3,92. Ele passa 0,8 do corredor em cada ponta
//     (encontros); o resto da ponte já está no corredor. `detalhe` informa quais pontes a peça encosta.
//   • Fora das pontes NÃO há reserva: a faixa seca de 12 do rio largo volta a ser terreno edificável.
import { footprint, relocate, conflict } from './layout.js'

export const MARGENS = Object.freeze({ afetadas: 0, destino: 0.25 }) // as mesmas de mover.mjs
const EPS = 1e-9
const num = (...v) => v.every(Number.isFinite)
const checar = (x, z, w, h) => { if (!num(x, z, w, h) || w < 0 || h < 0) throw new RangeError('peça inválida: x, z, w, h finitos e w, h ≥ 0') }

// ---- índice espacial (grade de 6 un.) por curso; guardado num WeakMap, o curso não é alterado ----
const CELULA = 6, cache = new WeakMap()
function indice(curso) {
  let g = cache.get(curso)
  if (g) return g
  const a = curso.amostras, mapa = new Map()
  const chave = (i, j) => i * 100003 + j
  for (let k = 0; k < a.length - 1; k++) {
    const p = a[k], q = a[k + 1]
    for (let i = Math.floor(Math.min(p.x, q.x) / CELULA); i <= Math.floor(Math.max(p.x, q.x) / CELULA); i++)
      for (let j = Math.floor(Math.min(p.z, q.z) / CELULA); j <= Math.floor(Math.max(p.z, q.z) / CELULA); j++) {
        const c = chave(i, j); if (!mapa.has(c)) mapa.set(c, []); mapa.get(c).push(k)
      }
  }
  g = { mapa, chave, pontes: curso.pontes.map(pontaCantos) }
  cache.set(curso, g)
  return g
}
function pontaCantos(p) {
  const ux = -Math.cos(p.yaw), uz = Math.sin(p.yaw), nx = -uz, nz = ux, a = p.comprimento / 2, b = p.largura / 2
  const q = (u, v) => [p.x + ux * u + nx * v, p.z + uz * u + nz * v]
  return { cantos: [q(-a, -b), q(a, -b), q(a, b), q(-a, b)], eixos: [[ux, uz], [nx, nz]] }
}

// distância de um segmento a um retângulo centrado (0 se ele o atravessa)
function distSegRet(p, q, x, z, w, h) {
  const dx = q.x - p.x, dz = q.z - p.z
  let t0 = 0, t1 = 1, entra = true // Liang–Barsky: o segmento entra no retângulo?
  for (const [d, lo, hi] of [[dx, x - w - p.x, x + w - p.x], [dz, z - h - p.z, z + h - p.z]]) {
    if (Math.abs(d) < 1e-12) { if (lo > 0 || hi < 0) { entra = false; break } continue }
    let a = lo / d, b = hi / d; if (a > b) [a, b] = [b, a]
    t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { entra = false; break }
  }
  if (entra) return 0
  const dp = (u, v) => Math.hypot(Math.max(0, Math.abs(u - x) - w), Math.max(0, Math.abs(v - z) - h))
  let d = Math.min(dp(p.x, p.z), dp(q.x, q.z))
  const l2 = dx * dx + dz * dz
  for (const [cx, cz] of [[x - w, z - h], [x + w, z - h], [x + w, z + h], [x - w, z + h]]) {
    const t = l2 ? Math.max(0, Math.min(1, ((cx - p.x) * dx + (cz - p.z) * dz) / l2)) : 0
    d = Math.min(d, Math.hypot(cx - p.x - t * dx, cz - p.z - t * dz))
  }
  return d
}

// distância do retângulo ao eixo, com o teto `alem` (para parar cedo): devolve Infinity se > alem
function distanciaAoEixoRet(curso, x, z, w, h, alem) {
  const g = indice(curso), a = curso.amostras, visto = new Set()
  let d = Infinity
  const r = alem + 0
  for (let i = Math.floor((x - w - r) / CELULA); i <= Math.floor((x + w + r) / CELULA); i++)
    for (let j = Math.floor((z - h - r) / CELULA); j <= Math.floor((z + h + r) / CELULA); j++) {
      const lista = g.mapa.get(g.chave(i, j)); if (!lista) continue
      for (const k of lista) {
        if (visto.has(k)) continue; visto.add(k)
        const v = distSegRet(a[k], a[k + 1], x, z, w, h); if (v < d) d = v
        if (d === 0) return 0
      }
    }
  return d
}

export function folga(curso, x, z, w, h) {
  checar(x, z, w, h)
  for (const r of [4, 16, 64, 256]) { const d = distanciaAoEixoRet(curso, x, z, w, h, r); if (d <= r) return d - curso.meia } // exato quando d ≤ r
  return semGrade(curso, x, z, w, h) - curso.meia
}
function semGrade(curso, x, z, w, h) { let d = Infinity; const a = curso.amostras; for (let k = 0; k < a.length - 1; k++) d = Math.min(d, distSegRet(a[k], a[k + 1], x, z, w, h)); return d }

// versão rápida para decidir "toca?": só procura até meia + margem
export function sobrepoe(curso, x, z, w, h, margem = 0) {
  checar(x, z, w, h)
  if (!Number.isFinite(margem) || margem < 0) throw new RangeError('margem deve ser um número ≥ 0')
  const limite = curso.meia + margem - EPS
  if (distanciaAoEixoRet(curso, x, z, w, h, curso.meia + margem + 1) < limite) return true
  return pontasDeEncontro(curso, x, z, w, h) < margem - EPS
}

// folga das pontes (retângulos orientados) contra a peça; ≥ 0 separado, < 0 sobreposto
function folgaConvexos(A, B, eixosA, eixosB) {
  let pen = Infinity
  const proj = (pts, ax, az) => { let lo = Infinity, hi = -Infinity; for (const [x, z] of pts) { const d = x * ax + z * az; if (d < lo) lo = d; if (d > hi) hi = d } return [lo, hi] }
  for (const [ax, az] of [...eixosA, ...eixosB]) { const [a0, a1] = proj(A, ax, az), [b0, b1] = proj(B, ax, az); pen = Math.min(pen, Math.min(a1, b1) - Math.max(a0, b0)) }
  if (pen > EPS) return -pen
  if (Math.abs(pen) <= EPS) return 0
  const seg = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2)) : 0; return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz) }
  let d = Infinity
  for (let i = 0; i < 4; i++) { for (const q of B) d = Math.min(d, seg(q[0], q[1], A[i], A[(i + 1) % 4])); for (const q of A) d = Math.min(d, seg(q[0], q[1], B[i], B[(i + 1) % 4])) }
  return d
}
function folgaDaPonte(curso, i, x, z, w, h) {
  const p = indice(curso).pontes[i]
  return folgaConvexos([[x - w, z - h], [x + w, z - h], [x + w, z + h], [x - w, z + h]], p.cantos, [[1, 0], [0, 1]], p.eixos)
}
const pontasDeEncontro = (curso, x, z, w, h) => Math.min(Infinity, ...curso.pontes.map((_, i) => folgaDaPonte(curso, i, x, z, w, h)))

// Quem a peça toca: { sobrepoe, folga, noCorredor, pontes:[i], folgaPonte }
export function detalhe(curso, x, z, w, h, margem = 0) {
  checar(x, z, w, h)
  const f = folga(curso, x, z, w, h), pontes = curso.pontes.map((_, i) => (folgaDaPonte(curso, i, x, z, w, h) < margem - EPS ? i : -1)).filter(i => i >= 0)
  return { sobrepoe: f < margem - EPS || pontes.length > 0, folga: f, noCorredor: f < margem - EPS, pontes }
}

// peça [kind,x,z,turn] → toca? (usa a pegada de layout.js, com a orientação da peça)
export const pecaToca = (curso, item, margem = 0) => { const [w, h] = footprint(item); return sobrepoe(curso, item[1], item[2], w, h, margem) }
export const pecasAtingidas = (curso, items, margem = MARGENS.afetadas) => items.map((it, i) => (pecaToca(curso, it, margem) ? i : -1)).filter(i => i >= 0)

// Pista que também conflita com o riacho (a original não é alterada), para layout.relocate / layout.conflict
export function pistaComRiacho(track, curso, margem = MARGENS.destino) {
  return { ...track, touches: (x, z, w, h, m) => track.touches(x, z, w, h, m) || sobrepoe(curso, x, z, w, h, margem) }
}

// Conflito de UMA peça ao arrastar: '' ou o motivo (as regras do jogo + "Sobre o riacho")
export function conflitoComRiacho(curso, item, items, skip, track, margem = 0) {
  const base = conflict(item, items, skip, track)
  if (base) return base
  return pecaToca(curso, item, margem) ? 'Sobre o riacho' : ''
}

function validar(track, items, curso) {
  if (!track || typeof track.touches !== 'function' || !track.board) throw new TypeError('track inválido')
  if (!Array.isArray(items) || !items.every(it => Array.isArray(it) && it.length >= 4 && it.slice(0, 4).every(Number.isFinite))) throw new TypeError('items deve ser uma lista de [kind, x, z, turn]')
  if (!curso || !curso.ok || !Array.isArray(curso.amostras) || !curso.amostras.length || !Number.isFinite(curso.meia)) throw new TypeError('curso inválido: use o resultado ok de criarCurso')
}

// Mesmo contrato de mover.planejar: { ok, afetadas, movimentos:[{indice,kind,turn,de,para,distancia}], novas|null, semMudanca, motivo? }
// Só as peças afetadas mudam; nada é excluído e as entradas ficam intactas. É a PRÉVIA: aplicar = usar `novas`.
export function planejarRiacho(track, items, curso, { margemAfetadas = MARGENS.afetadas, margemDestino = MARGENS.destino } = {}) {
  validar(track, items, curso)
  const afetadas = pecasAtingidas(curso, items, margemAfetadas)
  if (!afetadas.length) return { ok: true, afetadas, movimentos: [], novas: items.map(it => it.slice()), semMudanca: true }
  const novas = relocate(items, pistaComRiacho(track, curso, margemDestino), afetadas)
  if (!novas) return { ok: false, afetadas, movimentos: [], novas: null, motivo: `Não há espaço livre para ${afetadas.length} ${afetadas.length === 1 ? 'peça' : 'peças'} fora do riacho.` }
  const movimentos = afetadas.map(i => ({ indice: i, kind: items[i][0], turn: items[i][3], de: [items[i][1], items[i][2]], para: [novas[i][1], novas[i][2]], distancia: Math.hypot(novas[i][1] - items[i][1], novas[i][2] - items[i][2]) }))
  return { ok: true, afetadas, movimentos, novas, semMudanca: false }
}
export const reposicionarRiacho = (track, items, curso, opcoes) => { const p = planejarRiacho(track, items, curso, opcoes); return p.ok ? p.novas : null }

// Custo ao arrastar: arrasta a peça `indice` por `passos` posições ao longo de um segmento da mesa e mede (ms por posição)
export function custoArrasto(track, items, curso, { indice = 0, passos = 400, de = null, ate = null } = {}) {
  validar(track, items, curso)
  const b = track.board, a = de || [-b.x + 2, -b.z + 2], z = ate || [b.x - 2, b.z - 2], item = items[indice]
  const medir = f => { const t = performance.now(); let n = 0; for (let k = 0; k < passos; k++) { const f1 = k / (passos - 1); if (f([item[0], a[0] + (z[0] - a[0]) * f1, a[1] + (z[1] - a[1]) * f1, item[3]])) n++ } return { ms: performance.now() - t, positivos: n } }
  const base = medir(it => conflict(it, items, indice, track)), novo = medir(it => conflitoComRiacho(curso, it, items, indice, track))
  return { passos, msPorPosicaoJogo: base.ms / passos, msPorPosicaoComRiacho: novo.ms / passos, acrescimoMs: (novo.ms - base.ms) / passos, bloqueadasJogo: base.positivos, bloqueadasComRiacho: novo.positivos }
}
