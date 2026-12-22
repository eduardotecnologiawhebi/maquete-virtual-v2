// Grande Entroncamento · geometria pura (sem three, sem DOM): vias, alturas, relevo, túnel e lugares.
// 1 unidade = 3 m. X para leste, Z para o sul, Y para cima. Rumo em radianos: (cos, sin) em (x, z).
const PI = Math.PI, H = PI / 2
export const PASSO = .25
const mod = (a, m) => ((a % m) + m) % m
const lim = (v, a, b) => Math.min(b, Math.max(a, v))
export const suave = (a, b, v) => { const t = lim((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

// ---- Traçado: curva mais curta entre duas poses (arcos e reta, raio mínimo R) -----------------------------------
function dubins([x0, z0, a0], [x1, z1, a1], R) {
  const dx = (x1 - x0) / R, dz = (z1 - z0) / R, D = Math.hypot(dx, dz), th = Math.atan2(dz, dx), a = mod(a0 - th, 2 * PI), b = mod(a1 - th, 2 * PI)
  const sa = Math.sin(a), sb = Math.sin(b), ca = Math.cos(a), cb = Math.cos(b), cab = Math.cos(a - b), ops = []
  const poe = (t, p, q, tipo) => { if ([t, p, q].every(Number.isFinite)) ops.push([t, p, q, tipo]) }
  { const p2 = 2 + D * D - 2 * cab + 2 * D * (sa - sb); if (p2 >= -1e-9) { const g = Math.atan2(cb - ca, D + sa - sb); poe(mod(-a + g, 2 * PI), Math.sqrt(Math.max(0, p2)), mod(b - g, 2 * PI), 'LSL') } }
  { const p2 = 2 + D * D - 2 * cab + 2 * D * (sb - sa); if (p2 >= -1e-9) { const g = Math.atan2(ca - cb, D - sa + sb); poe(mod(a - g, 2 * PI), Math.sqrt(Math.max(0, p2)), mod(-b + g, 2 * PI), 'RSR') } }
  { const p2 = -2 + D * D + 2 * cab + 2 * D * (sa + sb); if (p2 >= 0) { const p = Math.sqrt(p2), g = Math.atan2(-ca - cb, D + sa + sb) - Math.atan2(-2, p); poe(mod(-a + g, 2 * PI), p, mod(-mod(b, 2 * PI) + g, 2 * PI), 'LSR') } }
  { const p2 = D * D - 2 + 2 * cab - 2 * D * (sa + sb); if (p2 >= 0) { const p = Math.sqrt(p2), g = Math.atan2(ca + cb, D - sa - sb) - Math.atan2(2, p); poe(mod(a - g, 2 * PI), p, mod(b - g, 2 * PI), 'RSL') } }
  for (const o of ops) if (o[1] < .03) { if (o[3] === 'RSR') { o[0] = mod(a - b, 2 * PI); o[2] = 0 } else if (o[3] === 'LSL') { o[0] = mod(b - a, 2 * PI); o[2] = 0 } }
  for (const o of ops) for (const i of [0, 2]) if (o[i] > 2 * PI - .02) o[i] = 0
  return ops.sort((p, q) => p[0] + p[1] + p[2] - q[0] - q[1] - q[2])[0]
}
// poses: [x, z, rumo, y, raio?]. Devolve pontos a cada PASSO com altura suave por comprimento.
export function linha(poses) {
  const bruto = [], marcos = [0]
  let s = 0, p = [...poses[0]]
  const anda = (t, k, R) => { // k: +1 esquerda, −1 direita, 0 reta; t em unidades
    const n = Math.max(1, Math.ceil(t / .05))
    for (let i = 0; i < n; i++) { const d = t / n, a = p[2] + (k ? k * d / R / 2 : 0); p[0] += Math.cos(a) * d; p[1] += Math.sin(a) * d; if (k) p[2] += k * d / R; s += d; bruto.push([s, p[0], p[1]]) }
  }
  bruto.push([0, p[0], p[1]])
  for (let i = 1; i < poses.length; i++) {
    const R = poses[i][4] ?? 12, [t, q, u, tipo] = dubins(p, poses[i], R), g = c => c === 'L' ? 1 : -1
    if (t > 1e-6) anda(t * R, g(tipo[0]), R); if (q > 1e-6) anda(q * R, 0, R); if (u > 1e-6) anda(u * R, g(tipo[2]), R)
    p = [...poses[i]]; marcos.push(s)
  }
  const L = s, n = Math.max(2, Math.round(L / PASSO)), out = []
  let j = 0, m = 0
  for (let i = 0; i <= n; i++) {
    const q = Math.min(L, i * L / n); while (j < bruto.length - 2 && bruto[j + 1][0] < q) j++
    while (m < marcos.length - 2 && marcos[m + 1] < q) m++
    const a = bruto[j], b = bruto[j + 1], f = b[0] > a[0] ? (q - a[0]) / (b[0] - a[0]) : 0, y0 = poses[m][3] ?? 0, y1 = poses[m + 1][3] ?? 0
    out.push([a[1] + (b[1] - a[1]) * f, y0 + (y1 - y0) * lim((q - marcos[m]) / Math.max(1e-6, marcos[m + 1] - marcos[m]), 0, 1), a[2] + (b[2] - a[2]) * f])
  }
  // alivia as quebras de rampa
  for (let k = 0; k < 24; k++) for (let i = 1; i < out.length - 1; i++) out[i][1] = (out[i - 1][1] + 2 * out[i][1] + out[i + 1][1]) / 4
  return { pontos: out, comprimento: L, marcos }
}
// ---- Trechos (blocos). Cada um vai de um aparelho de via a outro, no sentido da circulação ----------------------
const OZ = 36, IZ = 33.4, OX = 62, IX = 59.4, RO = 15, RI = 12.4, AX = 44
export const ESPACO = Object.freeze({ OZ, IZ, OX, IX, O2: 39.6, I2: 29.8, AX })
export const J1 = Object.freeze([IX, 8, -H]), J2 = Object.freeze([-IX, 19, H])
const T = (nome, poses, extra = {}) => Object.freeze({ nome, ...linha(poses), ...extra })
export const TRECHOS = Object.freeze({
  // linha externa: sul → oeste → norte → leste
  O1: T('Central · via 1', [[AX, OZ, PI], [-AX, OZ, PI]], { foul: 17 }),
  O2: T('Central · via 2', [[AX, OZ, PI], [27, 39.6, PI, 0, 16], [-27, 39.6, PI], [-AX, OZ, PI, 0, 16]], { foul: 17 }),
  OO: T('Curva oeste', [[-AX, OZ, PI], [-OX + RO, OZ, PI], [-OX, OZ - RO, -H, 0, RO], [-OX, -OZ + RO, -H], [-OX + RO, -OZ, 0, 0, RO], [-22, -OZ, 0]]),
  ON: T('Vale Verde', [[-22, -OZ, 0], [22, -OZ, 0]]),
  OL: T('Curva leste', [[22, -OZ, 0], [OX - RO, -OZ, 0], [OX, -OZ + RO, H, 0, RO], [OX, OZ - RO, H], [OX - RO, OZ, PI, 0, RO], [AX, OZ, PI]]),
  // linha interna: sul → leste → norte → oeste
  I1: T('Central · via 3', [[-AX, IZ, 0], [AX, IZ, 0]], { foul: 17 }),
  I2: T('Central · via 4', [[-AX, IZ, 0], [-27, 29.8, 0, 0, 16], [27, 29.8, 0], [AX, IZ, 0, 0, 16]], { foul: 17 }),
  IL: T('Subida leste', [[AX, IZ, 0], [IX - RI, IZ, 0], [IX, IZ - RI, -H, 0, RI], J1]),
  IN: T('Reta norte', [J1, [IX, -IZ + RI, -H], [IX - RI, -IZ, PI, 0, RI], [4, -IZ, PI]]),
  IP: T('Curva do rio', [[4, -IZ, PI], [-IX + RI, -IZ, PI], [-IX, -IZ + RI, H, 0, RI], J2], { foul: 10 }),
  IO: T('Junção oeste', [J2, [-IX, IZ - RI, H], [-IX + RI, IZ, 0, 0, RI], [-AX, IZ, 0]]),
  // linha da serra: ponte do lago, laço sobre si mesma, estação do alto, túnel e descida
  S1: T('Ponte do lago', [J1, [42, -6, PI, .75, 13], [-2, -6, PI, 1.55]]),
  S2: T('Laço', [[-2, -6, PI, 1.55], [-12.5, 4.5, H, 2.3, 10.5], [-2, 15, 0, 3.0, 10.5], [8.5, 4.5, -H, 3.65, 10.5], [8.5, -9, -H, 4.35]]),
  S3: T('Alto da Serra', [[8.5, -9, -H, 4.35], [-3.5, -21, PI, 4.4, 12], [-36, -21, PI, 4.4]], { foul: 1.5 }),
  S4: T('Túnel e descida', [[-36, -21, PI, 4.4], [-47, -10, H, 2.95, 11], [-47, -2, H, 2.2], [...J2, 0, 11]], { foul: 10 })
})
// Pátio leste, fora da linha dupla: puxador ao sul, feixe de quatro vias ao norte
const PX = 66.6, PD = 2.7
const pat = k => linha([[PX + PD * 1.5, 50, -H], [PX + PD * 1.5, 24, -H], [PX + PD * k, 6, -H, 0, 14], [PX + PD * k, -31, -H]])
export const PATIO = Object.freeze([0, 1, 2, 3].map(k => Object.freeze({ nome: 'Pátio ' + (k + 1), x: PX + PD * k, ...pat(k) })))
export const LIGACAO = Object.freeze(linha([[OX, 30 - 14, -H], [PX, -6, -H, 0, 16]])) // ligação do pátio com a linha externa
// Depósito: girador e rotunda
export const GIRADOR = Object.freeze({ x: -29, z: 14.5, raio: 3.7, saida: 4.1, vaga: 12.4, vagas: Object.freeze([-2.62, -2.22, -1.82, -1.42, -1.02].map(a => a)), acesso: .52 })
export const ACESSO = Object.freeze(linha([[GIRADOR.x + 3.8 * Math.cos(.52), GIRADOR.z + 3.8 * Math.sin(.52), .52], [-14, 21.8, .1, 0, 14], [-9, 21.8, 0]]))

// ---- Consulta por arco ----------------------------------------------------------------------------------------
export function ponto(t, s) {
  const P = t.pontos, n = P.length - 1, u = lim(s / t.comprimento, 0, 1) * n, i = Math.min(n - 1, Math.floor(u)), f = u - i, a = P[i], b = P[i + 1]
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
}
export function rumo(t, s) { const a = ponto(t, Math.max(0, s - .4)), b = ponto(t, Math.min(t.comprimento, s + .4)), h = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1; return [(b[0] - a[0]) / h, (b[1] - a[1]) / h, (b[2] - a[2]) / h] }

// ---- Relevo ---------------------------------------------------------------------------------------------------
export const MUNDO = Object.freeze({ x0: -78, x1: 92, z0: -60, z1: 62, agua: -.62 })
const RIO = [[27, -10], [29, -20], [33, -31], [36, -40], [34, -50], [38, -66]]
export const LAGO = Object.freeze({ x: 26, z: -8, rx: 12.5, rz: 7.2 })
const h2 = (x, y) => { let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296 }
export const ruido = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v }
const morro = (x, z, cx, cz, rx, rz, alt) => { const q = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2; return q > 9 ? 0 : alt * Math.exp(-q) }
export function margem(x, z) { // distância até a água (negativa dentro)
  const e = Math.hypot((x - LAGO.x) / LAGO.rx, (z - LAGO.z) / LAGO.rz); let d = (e - 1) * 7.5 + (ruido(x * .3, z * .3) - .5) * 1.4
  for (let i = 0; i < RIO.length - 1; i++) { const [ax, az] = RIO[i], [bx, bz] = RIO[i + 1], t = lim(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1); d = Math.min(d, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) - 2.5 - (ruido(x * .35, z * .35) - .5) * 1.3) }
  return d
}
export function natural(x, z) {
  let h = -.02 + ruido(x * .09, z * .09) * .22
  h += morro(x, z, -2, 4.5, 6.2, 6.2, 3.4)                                          // morro dentro do laço
  h += morro(x, z, -17, -19.5, 21, 5.6, 4.2) + morro(x, z, -45.5, -16, 8.6, 7.6, 10.6) // crista da estação do alto e do túnel
  h += morro(x, z, -28, -9.5, 8.5, 5.5, 4.8) 
  const norte = Math.max(0, -z - 41), oeste = Math.max(0, -x - 67), leste = Math.max(0, x - 84), sul = Math.max(0, z - 55), rug = .55 + .9 * ruido(x * .06 + 9, z * .06)
  h += (norte ** 1.25 * .42 + oeste ** 1.2 * .5 + leste ** 1.2 * .4 + sul ** 1.2 * .22) * rug
  const m = margem(x, z)
  if (m < 4.2) { const f = suave(4.2, -.3, m); h = h * (1 - f) + (-.35 - 1.5 * suave(.4, -3, m)) * f }
  return h
}
// Túnel: faixa do trecho S4 em que o morro cobre a via
export const TUNEL = Object.freeze({ trecho: 'S4', de: 3.2, ate: 21.5 })
// Onde a via vai sobre viaduto em vez de aterro
const EM_PONTE = { S1: [[30, 61]], S2: [[37, 67]], S3: [[0, 14]], S4: [[29, 41]] }
export const ehPonte = (id, s) => (EM_PONTE[id] ?? []).some(([a, b]) => s >= a && s <= b)
const emTunel = (id, s) => id === TUNEL.trecho && s > TUNEL.de && s < TUNEL.ate
const CEL = 4, malha = new Map(), chave = (i, j) => i * 4096 + j
{
  const poe = (P, id, L) => { for (let i = 0; i < P.length; i += 2) { const [x, y, z] = P[i], s = i / (P.length - 1) * L, k = chave(Math.floor(x / CEL) + 100, Math.floor(z / CEL) + 100); if (!malha.has(k)) malha.set(k, []); malha.get(k).push([x, y, z, ehPonte(id, s) || (margem(x, z) < 1.6 && id !== 'S2') ? 1 : emTunel(id, s) ? 2 : 0, id[0] === 'S' ? 1.9 : .95]) } }
  for (const [id, t] of Object.entries(TRECHOS)) poe(t.pontos, id, t.comprimento)
  PATIO.forEach((t, i) => poe(t.pontos, 'P' + i, t.comprimento)); poe(LIGACAO.pontos, 'L', LIGACAO.comprimento); poe(ACESSO.pontos, 'A', ACESSO.comprimento)
}
// Via mais próxima até 8 u: {d, y, tipo}. tipo 0 no chão, 1 em ponte, 2 em túnel.
export function viaPerto(x, z, raio = 8, tipos = 7) {
  let d2 = raio * raio, r = null; const n = Math.ceil(raio / CEL), ci = Math.floor(x / CEL) + 100, cj = Math.floor(z / CEL) + 100
  for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { const l = malha.get(chave(i, j)); if (l) for (const p of l) { if (!(tipos & 1 << p[3])) continue; const q = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (q < d2) { d2 = q; r = p } } }
  return r ? { d: Math.sqrt(d2), y: r[1], tipo: r[3] } : null
}
// Platôs nivelados para construções: [x, z, raio, y]
export const PLATOS = Object.freeze([[GIRADOR.x, GIRADOR.z, 14.5, -.06], [-2, 4.5, 4.4, 3.35], [-21, -24.6, 5.2, 4.36]])
export function altura(x, z) {
  let h = natural(x, z)
  for (const [px, pz, r, y] of PLATOS) { const q = Math.hypot(x - px, z - pz); if (q < r + 4) h = h + (y - h) * suave(r + 4, r, q) }
  const n = Math.ceil(9 / CEL), ci = Math.floor(x / CEL) + 100, cj = Math.floor(z / CEL) + 100
  let lo = -99, hi = 99
  for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { const l = malha.get(chave(i, j)); if (l) for (const p of l) {
    if (p[3] === 2) continue
    const d = Math.hypot(p[0] - x, p[2] - z); if (d > 9) continue
    const b = p[1] - .1, q = Math.max(0, d - 1.45)
    hi = Math.min(hi, p[3] === 1 ? b - .5 + q * 1.1 : b + q * p[4])
    if (p[3] === 0) lo = Math.max(lo, b - q * .8)
  } }
  return Math.min(Math.max(h, lo), hi)
}
