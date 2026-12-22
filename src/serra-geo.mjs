// Serra das Pontes · geometria pura (sem DOM, sem three).
// Circuito "osso de cachorro": uma ponte de via única no centro, duas vias paralelas na encosta sul
// (desce até o vale e retorna), duas vias paralelas na encosta norte (sobe até o laço panorâmico).
// Eixos: x leste-oeste, z norte-sul (plano), y altura. Unidade de cena = 3 m.
export const MEDIDAS = Object.freeze({
  ds: 0.5, entreVias: 4.2, raioA: 12, raioB: 16.2, raioU: 10, ponteY: 7, valeY: 1.5, topoY: 14,
  ponteMeia: 14, bitola: 0.31, ferrovia: 3.4
})
const M = MEDIDAS
const ease = e => t => t <= 0 ? 0 : t >= 1 ? 1 : t < e ? t * t / (2 * e * (1 - e)) : t > 1 - e ? 1 - (1 - t) ** 2 / (2 * e * (1 - e)) : (t - e / 2) / (1 - e)
const G = ease(0.14)
const rampa = (x, xa, xb, ya, yb) => ya + (yb - ya) * G((x - xa) / (xb - xa))
// Perfil vertical compartilhado pelas duas vias paralelas de cada encosta (mesma altura no mesmo x).
export const yPerfil = (x, lado) => lado === 'sul' ? rampa(x, -18, -92, M.ponteY, M.valeY) * 1 : rampa(x, 18, 110, M.ponteY, M.topoY)
function yDe(x, peca) {
  if (peca === 'ponteN' || peca === 'ponteS') return M.ponteY
  return (peca === 'vale' || peca === 'S2') ? (x >= -18 ? M.ponteY : x <= -92 ? M.valeY : M.ponteY + (M.valeY - M.ponteY) * G((x + 18) / -74)) : (x <= 18 ? M.ponteY : x >= 110 ? M.topoY : M.ponteY + (M.topoY - M.ponteY) * G((x - 18) / 92))
}

function construir() {
  const raw = []; let x = 0, z = 0, h = 0, peca = ''
  const mark = []
  const add = () => raw.push([x, z, peca])
  const ini = (p, nx, nz, nh) => { peca = p; x = nx; z = nz; h = nh; mark.push([p, raw.length]); add() }
  const reta = d => { const n = Math.max(1, Math.ceil(d / 0.25)); for (let i = 1; i <= n; i++) { x += Math.cos(h) * d / n; z += Math.sin(h) * d / n; add() } }
  const arco = (R, graus) => { // graus > 0: esquerda
    const sgn = Math.sign(graus), a = Math.abs(graus) * Math.PI / 180, n = Math.ceil(a * R / 0.25)
    const cx = x - Math.sin(h) * R * sgn, cz = z + Math.cos(h) * R * sgn
    const a0 = Math.atan2(z - cz, x - cx)
    for (let i = 1; i <= n; i++) { const t = a0 + sgn * a * i / n; x = cx + R * Math.cos(t); z = cz + R * Math.sin(t); add() }
    h += sgn * a
  }
  const esse = (len, lat) => { // desloca lateralmente (lat > 0: esquerda) em len à frente, com tangentes alinhadas
    const n = Math.ceil(len / 0.25), x0 = x, z0 = z, nx = -Math.sin(h), nz = Math.cos(h), fx = Math.cos(h), fz = Math.sin(h)
    for (let i = 1; i <= n; i++) { const t = i / n, l = lat * (1 - Math.cos(Math.PI * t)) / 2; x = x0 + fx * len * t + nx * l; z = z0 + fz * len * t + nz * l; add() }
  }
  const U = M.raioU, A = M.raioA, B = M.raioB
  ini('vale', -96, -10.2, 0); reta(4); esse(38, -15.8); reta(42); arco(A, 90)
  ini('ponteN', 0, -14, Math.PI / 2); reta(28)
  ini('N1', 0, 14, Math.PI / 2); arco(A, -90); reta(106); arco(U, 180)
  ini('N2', 118, 46, Math.PI); reta(8); esse(34, 15.8); reta(59.8); arco(B, 90)
  ini('ponteS', 0, 14, -Math.PI / 2); reta(28)
  ini('S2', 0, -14, -Math.PI / 2); arco(B, -90); reta(79.8); arco(U, -180)
  return { raw, mark }
}

function montar() {
  const { raw, mark } = construir()
  const pts = raw.map(([x, z, p]) => [x, yDe(x, p), z, p])
  // distância 3D acumulada; fecha o circuito
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]))
  const last = pts.length - 1
  const fecha = Math.hypot(pts[0][0] - pts[last][0], pts[0][1] - pts[last][1], pts[0][2] - pts[last][2])
  const total = cum[last] + fecha
  const N = Math.round(total / M.ds), ds = total / N
  const X = new Float64Array(N), Y = new Float64Array(N), Z = new Float64Array(N), P = new Array(N)
  let j = 0
  for (let i = 0; i < N; i++) {
    const s = i * ds
    while (j < last && cum[j + 1] <= s) j++
    const a = pts[j], b = j < last ? pts[j + 1] : pts[0], span = (j < last ? cum[j + 1] : total) - cum[j] || 1, t = (s - cum[j]) / span
    X[i] = a[0] + (b[0] - a[0]) * t; Y[i] = a[1] + (b[1] - a[1]) * t; Z[i] = a[2] + (b[2] - a[2]) * t; P[i] = a[3]
  }
  const pecas = {}
  for (const [nome, idx] of mark) pecas[nome] = Math.round(cum[idx] / ds) % N
  return { N, ds, L: N * ds, X, Y, Z, P, pecas }
}
const base = montar()
export const VIA = base
const { N, ds, L, X, Y, Z } = base
export const COMPRIMENTO = L

const mod = (a, m) => ((a % m) + m) % m
export function amostra(s) {
  const f = mod(s, L) / ds, i = Math.floor(f) % N, k = (i + 1) % N, t = f - Math.floor(f)
  return [X[i] + (X[k] - X[i]) * t, Y[i] + (Y[k] - Y[i]) * t, Z[i] + (Z[k] - Z[i]) * t]
}
export const peca = s => base.P[Math.floor(mod(s, L) / ds) % N]
export function tangente(s, w = 0.75) { // direção unitária 3D
  const a = amostra(s - w), b = amostra(s + w), d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  return [(b[0] - a[0]) / d, (b[1] - a[1]) / d, (b[2] - a[2]) / d]
}
export const inclinacao = s => { const t = tangente(s); return t[1] / Math.hypot(t[0], t[2]) }
export function curvatura(s, w = 2) { // planta, 1/raio (positivo = esquerda)
  const a = tangente(s - w), b = tangente(s + w)
  let d = Math.atan2(b[2], b[0]) - Math.atan2(a[2], a[0])
  d = Math.atan2(Math.sin(d), Math.cos(d))
  return d / (2 * w)
}
export const raioMin = () => { let m = Infinity; for (let s = 0; s < L; s += 1) { const c = Math.abs(curvatura(s)); if (c > 1e-6) m = Math.min(m, 1 / c) } return m }
// Veículo: posição/orientação pela posição real dos dois truques (3D), em arco `centro`.
export function pose(centro, meio = 1.57) {
  const r = amostra(centro - meio), f = amostra(centro + meio)
  const dx = f[0] - r[0], dy = f[1] - r[1], dz = f[2] - r[2], h = Math.hypot(dx, dz)
  return { x: (r[0] + f[0]) / 2, y: (r[1] + f[1]) / 2, z: (r[2] + f[2]) / 2, yaw: Math.atan2(dz, -dx), pitch: Math.atan2(dy, h), rear: r, front: f }
}

// Estações de referência no circuito (arcos de cabeça).
const arcoDe = nome => base.pecas[nome] * ds
export const JUNCAO = (() => {
  const sN = arcoDe('ponteN'), sS = arcoDe('ponteS')
  return Object.freeze({ entradaN: sN, saidaN: sN + 28, entradaS: sS, saidaS: sS + 28, ponte: 28 })
})()
// Zonas de reserva exclusiva (arcos). Passe 1: norte (sul→norte). Passe 2: sul.
function foul() { return 27 } // trecho dos ramos a menos de ~3,2 do tronco comum
export const FOUL = foul()
export const PASSES = Object.freeze([
  Object.freeze({ id: 1, nome: 'Subida', sinal: mod(JUNCAO.entradaN - FOUL - 4, L), parada: mod(JUNCAO.entradaN - FOUL - 6, L), entrada: mod(JUNCAO.entradaN - FOUL, L), saida: mod(JUNCAO.saidaN + FOUL, L), agulhaEntrada: JUNCAO.entradaN, agulhaSaida: JUNCAO.saidaN }),
  Object.freeze({ id: 2, nome: 'Descida', sinal: mod(JUNCAO.entradaS - FOUL - 4, L), parada: mod(JUNCAO.entradaS - FOUL - 6, L), entrada: mod(JUNCAO.entradaS - FOUL, L), saida: mod(JUNCAO.saidaS + FOUL, L), agulhaEntrada: JUNCAO.entradaS, agulhaSaida: JUNCAO.saidaS })
])
// Plataforma do expresso na reta da via de subida (encosta sul), do lado oposto à via de descida.
// A cabeça do Expresso para em `parada`; o piso cobre toda a composição (cabeça − comprimento) e a cobertura fica acima de qualquer veículo.
export const ESTACAO = Object.freeze({ parada: mod(JUNCAO.entradaN - FOUL - 7, L), comprimento: 24, folgaLateral: 1.9, larguraPiso: 2.0, alturaPiso: 0.4, alturaCobertura: 2.75 })
// Volume envolvente dos veículos (locomotivas e vagões dos dois trens): meia largura e altura acima do trilho, meio comprimento.
export const VOLUME_VEICULO = Object.freeze({ meiaLargura: 0.75, altura: 2.4, meioComprimento: 2.75 })
const norm = v => { const m = Math.hypot(...v); return v.map(c => c / m) }
// Peça = caixa orientada {id, cor, c:[x,y,z], t:along, n:lateral(horizontal), u:cima, a, l, h (meias medidas)}.
export function caixaOrientada(id, cor, c, t, a, l, h) {
  const hz = Math.hypot(t[0], t[2]), n = [-t[2] / hz, 0, t[0] / hz], u = norm([n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]])
  return { id, cor, c, t, n, u, a, l, h }
}
export function pecasEstacao() {
  const E = ESTACAO, pecas = [], s0 = E.parada - E.comprimento, passo = 4, nseg = Math.ceil(E.comprimento / passo), seg = E.comprimento / nseg
  const lat = E.folgaLateral + E.larguraPiso / 2
  for (let i = 0; i < nseg; i++) {
    const sc = s0 + (i + 0.5) * seg, c0 = amostra(sc), t = tangente(sc, seg / 2), hz = Math.hypot(t[0], t[2]), n = [-t[2] / hz, 0, t[0] / hz]
    pecas.push(caixaOrientada('piso', 0xc9c2b2, [c0[0] + n[0] * lat, c0[1] + E.alturaPiso / 2, c0[2] + n[2] * lat], t, seg / 2, E.larguraPiso / 2, E.alturaPiso / 2))
    const latT = E.folgaLateral + E.larguraPiso + 1.3
    pecas.push(caixaOrientada('cobertura', 0xa23b2e, [c0[0] + n[0] * (E.folgaLateral + 1.7) * 1 + n[0] * 0, c0[1] + E.alturaCobertura, c0[2] + n[2] * (E.folgaLateral + 1.7)], t, seg / 2, 1.7, 0.08))
    void latT
  }
  const nposts = Math.floor(E.comprimento / 8) + 1
  for (let i = 0; i < nposts; i++) {
    const sc = s0 + i * (E.comprimento / (nposts - 1)), c0 = amostra(sc), t = tangente(sc), hz = Math.hypot(t[0], t[2]), n = [-t[2] / hz, 0, t[0] / hz], lp = E.folgaLateral + E.larguraPiso - 0.2
    pecas.push(caixaOrientada('pilar', 0x7a5a3a, [c0[0] + n[0] * lp, c0[1] + (E.alturaCobertura - 0.4) / 2, c0[2] + n[2] * lp], t, 0.09, 0.09, (E.alturaCobertura + 0.4) / 2))
  }
  // Mirante no laço do alto (centro da volta em U): fora da passagem, assentado no perfil da via.
  const my = yPerfil(118, 'norte') - 0.3, T = [1, 0, 0]
  pecas.push(caixaOrientada('mirante-piso', 0xd9d0b8, [118, my + 0.25, 36], T, 3.5, 3.5, 0.25))
  for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) pecas.push(caixaOrientada('mirante-pilar', 0x7a5a3a, [118 + a, my + 1.6, 36 + b], T, 0.15, 0.15, 1.25))
  pecas.push(caixaOrientada('mirante-cobertura', 0xa23b2e, [118, my + 3.0, 36], T, 4, 4, 0.15))
  return pecas
}
// Distância de um ponto à caixa orientada (0 = dentro/tocando).
export function distanciaCaixa(p, b) {
  const d = [p[0] - b.c[0], p[1] - b.c[1], p[2] - b.c[2]], dot = (u) => d[0] * u[0] + d[1] * u[1] + d[2] * u[2]
  const q = [Math.max(0, Math.abs(dot(b.t)) - b.a), Math.max(0, Math.abs(dot(b.n)) - b.l), Math.max(0, Math.abs(dot(b.u)) - b.h)]
  return Math.hypot(...q)
}
// Menor folga entre o volume de um veículo centrado em `centro` (arco) e as peças.
export function folgaVeiculo(centro, pecas, v = VOLUME_VEICULO) {
  const P = pose(centro), t = tangente(centro), hz = Math.hypot(t[0], t[2]), n = [-t[2] / hz, 0, t[0] / hz]
  let m = Infinity
  for (let a = -v.meioComprimento; a <= v.meioComprimento + 1e-9; a += v.meioComprimento / 3) for (const l of [-v.meiaLargura, 0, v.meiaLargura]) for (const h of [0, v.altura / 2, v.altura]) {
    const pt = [P.x + t[0] * a + n[0] * l, P.y + t[1] * a + h, P.z + t[2] * a + n[2] * l]
    for (const b of pecas) m = Math.min(m, distanciaCaixa(pt, b))
  }
  return m
}

// --- Terreno -------------------------------------------------------------------------------
export const MUNDO = Object.freeze({ x0: -135, x1: 140, z0: -75, z1: 75, passo: 2 })
const sstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const ruido = (x, z) => 0.6 * Math.sin(x * 0.11 + z * 0.07) + 0.4 * Math.sin(x * 0.23 - z * 0.19 + 1.3) + 0.25 * Math.sin(x * 0.51 + z * 0.43)
export const leitoCentral = x => 2.6 * Math.sin(x / 19) + 1.2 * Math.sin(x / 7.3 + 1)
// Platôs da V2: áreas aplainadas para a vila, a fazenda e a cidade. {x, z, r (raio plano), y, b (largura do talude)}
export const PLATOS = Object.freeze([
  Object.freeze({ id: 'vila', x: 47, z: 11.5, r: 7.2, y: 3.6, b: 5 }),
  Object.freeze({ id: 'cidade', x: 62, z: -25, r: 10.5, y: 9.2, b: 9 }),
  Object.freeze({ id: 'fazenda', x: -58, z: 37, r: 8.5, y: 12.4, b: 7 }),
  Object.freeze({ id: 'mina', x: -96, z: -20.2, r: 5.2, y: 1.45, b: 3 })
])
export function terrenoNatural(x, z) {
  const d = Math.abs(z), Hr = 22 + 4 * Math.sin(x / 37) + 2 * Math.cos(x / 23)
  const f = Math.pow(Math.max(0, d - 6) / 44, 0.9)
  let h = Hr * Math.min(1.25, f) + ruido(x, z) * (0.4 + f) * 0.8
  h *= sstep(-140, -90, x) * 0.3 + 0.7
  const dc = Math.abs(z - leitoCentral(x))
  h -= 0.6 * (1 - sstep(1.2, 3.4, dc)) * (1 - sstep(8, 14, d))
  for (const p of PLATOS) {
    const q = Math.hypot(x - p.x, z - p.z)
    if (q < p.r + p.b) h = p.y + (h - p.y) * sstep(p.r, p.r + p.b, q)
  }
  return Math.max(h, -0.6)
}
// Pontos do leito para escavar/aterrar (somente trechos fora da ponte).
let hash
function indice() {
  if (hash) return hash
  const cel = 8; hash = { cel, mapa: new Map() }
  for (let i = 0; i < N; i += 2) {
    if (base.P[i].startsWith('ponte') && Math.abs(Z[i]) < 12.5) continue
    const k = Math.floor(X[i] / cel) + ',' + Math.floor(Z[i] / cel)
    ;(hash.mapa.get(k) ?? hash.mapa.set(k, []).get(k)).push(i)
  }
  return hash
}
export function leito(x, z, raio = 16) { // {d, y} do ponto de leito mais próximo
  const { cel, mapa } = indice(), cx = Math.floor(x / cel), cz = Math.floor(z / cel), r = Math.ceil(raio / cel)
  let bd = Infinity, by = 0
  for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (const i of mapa.get((cx + a) + ',' + (cz + b)) ?? []) {
    const d = Math.hypot(x - X[i], z - Z[i]); if (d < bd) { bd = d; by = Y[i] }
  }
  return { d: bd, y: by }
}
export const PLANO = 4.6 // meia largura plana do leito
export function alturaTerreno(x, z) {
  const nat = terrenoNatural(x, z), l = leito(x, z)
  if (!isFinite(l.d)) return nat
  const bed = l.y - 0.07, dh = Math.abs(nat - bed), faixa = Math.max(5, dh * 1.7)
  const t = sstep(PLANO, PLANO + faixa, l.d)
  return bed + (nat - bed) * t
}
export function grade() {
  const { x0, x1, z0, z1, passo } = MUNDO, nx = Math.round((x1 - x0) / passo) + 1, nz = Math.round((z1 - z0) / passo) + 1
  const h = new Float32Array(nx * nz)
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = alturaTerreno(x0 + i * passo, z0 + j * passo)
  return { nx, nz, h, x0, z0, passo }
}
