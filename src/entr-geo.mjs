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
const pose = (a, x, z, r, R, d) => { let q; if (d < 0 && R < 0) return null; const [t, m, u, tipo] = dubins(a, [x, z, r], R), g = c => c === 'L' ? 1 : -1, L = (t + m + u) * R, alvo = d < 0 ? L + d : d; q = [...a]; let s = 0
  for (const [n, k] of [[t * R, g(tipo[0])], [m * R, 0], [u * R, g(tipo[2])]]) { const w = Math.min(n, Math.max(0, alvo - s)), N = Math.max(1, Math.ceil(w / .02)); for (let i = 0; i < N; i++) { const e = w / N, b = q[2] + k * e / R / 2; q[0] += Math.cos(b) * e; q[1] += Math.sin(b) * e; q[2] += k * e / R } s += n }
  return [q[0], q[1], q[2]] }
const OZ = 36, IZ = 33.4, OX = 62, IX = 59.4, RO = 15, RI = 12.4, AX = 44
export const ESPACO = Object.freeze({ OZ, IZ, OX, IX, O2: 39.6, I2: 29.8, AX })
export const J1 = Object.freeze([IX, 8, -H]), J2 = Object.freeze([-IX, 19, H])
const T = (nome, poses, extra = {}) => Object.freeze({ nome, ...linha(poses), ...extra })
export const GIRADOR = Object.freeze({ x: -29, z: 14.5, raio: 3.7, saida: 4.1, vaga: 12.4, vagas: Object.freeze([-2.62, -2.22, -1.82, -1.42, -1.02]), entra: -1.035, sai: .87 })
const gira = (a, r) => [GIRADOR.x + Math.cos(a) * r, GIRADOR.z + Math.sin(a) * r]
const X1 = 69.3, PD = 2.7, PZ = 24 // via 1 do pátio, distância entre vias e ponto em que o pátio encontra a saída
export const TRECHOS = Object.freeze({
  // linha externa: sul → oeste → norte → leste
  OJ: T('Entrada da Central', [[47, OZ, PI], [AX, OZ, PI]]),
  O1: T('Central · via 1', [[AX, OZ, PI], [-AX, OZ, PI]], { foul: 17 }),
  O2: T('Central · via 2', [[AX, OZ, PI], [27, 39.6, PI, 0, 16], [-27, 39.6, PI], [-AX, OZ, PI, 0, 16]], { foul: 17 }),
  OO: T('Curva oeste', [[-AX, OZ, PI], [-OX + RO, OZ, PI], [-OX, OZ - RO, -H, 0, RO], [-OX, 0, -H]]),
  OP: T('Reta oeste', [[-OX, 0, -H], [-OX, -OZ + RO, -H], [-OX + RO, -OZ, 0, 0, RO], [-22, -OZ, 0]]),
  ON: T('Vale Verde', [[-22, -OZ, 0], [22, -OZ, 0]]),
  OM: T('Ponte do rio', [[22, -OZ, 0], [47, -OZ, 0]]),
  OL: T('Curva leste', [[47, -OZ, 0], [OX, -OZ + RO, H, 0, RO], [OX, OZ - RO, H], [47, OZ, PI, 0, RO]], { foul: 11 }),
  // pátio leste: entra pelo norte, sai pelo sul
  YN: T('Entrada do pátio', [[47, -OZ, 0], [X1 - 15, -OZ, 0], [X1, -OZ + 15, H, 0, 15]]),
  P1: T('Pátio · via 1', [[X1, -21, H], [X1, PZ, H]], { foul: 1.2 }),
  P2: T('Pátio · via 2', [[X1 + PD, -31, H], [X1 + PD, 5.7, H], [X1, 18, H, 0, 14], [X1, PZ, H]], { foul: 1.2 }),
  YS: T('Saída do pátio', [[X1, PZ, H], [X1 - 12, OZ, PI, 0, 12], [47, OZ, PI]], { foul: 11 }),
  // linha interna: sul → leste → norte → oeste
  I1: T('Central · via 3', [[-47, IZ, 0], [AX, IZ, 0]], { foul: 17 }),
  I2: T('Central · via 4', [[-47, IZ, 0], [-AX, IZ, 0], [-27, 29.8, 0, 0, 16], [27, 29.8, 0], [AX, IZ, 0, 0, 16]], { foul: 17 }),
  IL: T('Subida leste', [[AX, IZ, 0], [IX - RI, IZ, 0], [IX, IZ - RI, -H, 0, RI], J1]),
  IN: T('Reta norte', [J1, [IX, -IZ + RI, -H], [IX - RI, -IZ, PI, 0, RI], [4, -IZ, PI]]),
  IP: T('Curva do rio', [[4, -IZ, PI], [-IX + RI, -IZ, PI], [-IX, -IZ + RI, H, 0, RI], J2], { foul: 10 }),
  IO: T('Junção oeste', [J2, [-IX, IZ - RI, H], [-IX + RI, IZ, 0, 0, RI]]),
  // depósito: sai do girador para a via 4 da Central; volta por trás, pela junção oeste
  DS: T('Saída do depósito', [[...gira(GIRADOR.sai, -3), GIRADOR.sai], [...gira(GIRADOR.sai, 4), GIRADOR.sai], [-11, 29.8, 0, 0, 11], [27, 29.8, 0], [AX, IZ, 0, 0, 16]], { foul: 17 }),
  DN: T('Volta ao depósito', [[-47, IZ, 0], [...gira(GIRADOR.entra, -4), GIRADOR.entra, 0, 12], [...gira(GIRADOR.entra, 3), GIRADOR.entra]], { foul: 7.4 }),
  // linha da serra: ponte do lago, laço sobre si mesma, estação do alto, túnel e descida
  S1: T('Ponte do lago', [J1, [...pose(J1, 42, -6, PI, 13, 6.5), 0, 13], [42, -6, PI, .7, 13], [-2, -6, PI, 1.5]]),
  S2: T('Laço', [[-2, -6, PI, 1.5], [-12.5, 4.5, H, 2.15, 10.5], [-2, 15, 0, 2.8, 10.5], [8.5, 4.5, -H, 3.45, 10.5], [8.5, -9, -H, 4.05]]),
  S3: T('Alto da Serra', [[8.5, -9, -H, 4.05], [-3.5, -21, PI, 4.1, 12], [-36, -21, PI, 4.1]], { foul: 1.5 }),
  S4: T('Túnel e descida', [[-36, -21, PI, 4.1], [-47, -10, H, 2.55, 11], [-47, -2, H, 1.82], [...pose([-47, -2, H], ...J2, 11, -6.5), 0, 11], [...J2, 0, 11]], { foul: 10 })
})
// O trecho DS usa a via 4 da Central a partir do meio dela: um exclui o outro.
export const CONFLITO = Object.freeze({ DS: 'I2', I2: 'DS' })
// Manobra no pátio: do fim do puxador (sul) até o fundo da via (norte)
const PUX = 50
export const PATIO = Object.freeze([null, Object.freeze(linha([[X1, PUX, -H], [X1, -21, -H]])), Object.freeze(linha([[X1, PUX, -H], [X1, 18, -H], [X1 + PD, 5.7, -H, 0, 14], [X1 + PD, -31, -H]]))])
export const PUXADOR = PUX - PZ
// Vias que só existem no desenho (ou só parte delas): puxador e vias de estacionamento
const corta = (t, a, b) => { const n = t.pontos.length - 1; return { comprimento: b - a, pontos: t.pontos.slice(Math.round(a / t.comprimento * n), Math.round(b / t.comprimento * n) + 1) } }
export const EXTRAS = Object.freeze({
  LE: linha([[X1, PZ, H], [X1, PUX, H]]),
  P0: linha([[X1, 13, -H], [X1 - PD, .7, -H, 0, 14], [X1 - PD, -19.5, -H]]),
  P3: linha([[X1, PZ, -H], [X1 + 2 * PD, 7.3, -H, 0, 14], [X1 + 2 * PD, -31, -H]])
})
const T2 = TRECHOS
// O que é desenhado: vias principais inteiras e ramais só no trecho próprio
export const VIAS = Object.freeze({
  ...Object.fromEntries(['OJ', 'O1', 'OO', 'OP', 'ON', 'OM', 'OL', 'YN', 'P1', 'YS', 'I1', 'IL', 'IN', 'IP', 'IO', 'S1', 'S2', 'S3', 'S4', 'O2'].map(k => [k, T2[k]])),
  I2: corta(T2.I2, 3, T2.I2.comprimento), P2: corta(T2.P2, 0, T2.P2.comprimento - 6), DN: corta(T2.DN, 0, T2.DN.comprimento - 6.8), DS: corta(T2.DS, 6.8, T2.DS.marcos[2]), ...EXTRAS
})
// Aparelhos de mudança de via: [ramal, ponta do ramal (0 início, 1 fim), vias principais ao lado]
export const DESVIOS = Object.freeze([['O2', 0, ['O1']], ['O2', 1, ['O1']], ['I2', 0, ['I1']], ['I2', 1, ['I1']], ['S1', 0, ['IN']], ['S4', 1, ['IP']], ['YN', 0, ['OL']], ['YS', 1, ['OL']], ['YS', 0, ['LE']], ['P0', 0, ['P1']], ['P2', 1, ['P1']], ['P3', 0, ['P1']], ['DN', 0, ['I1']], ['DS', 1, ['I2']]])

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
  for (const [id, t] of Object.entries(VIAS)) poe(t.pontos, id, t.comprimento)
}
// Via mais próxima até 8 u: {d, y, tipo}. tipo 0 no chão, 1 em ponte, 2 em túnel.
export function viaPerto(x, z, raio = 8, tipos = 7) {
  let d2 = raio * raio, r = null; const n = Math.ceil(raio / CEL), ci = Math.floor(x / CEL) + 100, cj = Math.floor(z / CEL) + 100
  for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { const l = malha.get(chave(i, j)); if (l) for (const p of l) { if (!(tipos & 1 << p[3])) continue; const q = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (q < d2) { d2 = q; r = p } } }
  return r ? { d: Math.sqrt(d2), y: r[1], tipo: r[3] } : null
}
// Platôs nivelados para construções: [x, z, raio, y]
export const PLATOS = Object.freeze([[GIRADOR.x, GIRADOR.z, 14.5, -.06], [-2, 4.5, 4.4, 3.35], [-21, -24.6, 5.2, 4.06]])
let bocasG = null // [ponto, direção para fora] de cada boca
const bocasTunel = () => bocasG ??= [[TUNEL.de, -1], [TUNEL.ate, 1]].map(([s, k]) => { const t = TRECHOS[TUNEL.trecho], p = ponto(t, s), r = rumo(t, s), h = Math.hypot(r[0], r[2]); return [p, [k * r[0] / h, k * r[1] / h, k * r[2] / h]] })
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
  // na frente das bocas do túnel o chão fica plano, na altura do lastro, até os muros de ala
  for (const [q, r] of bocasTunel()) { const dx = x - q[0], dz = z - q[2], a = dx * r[0] + dz * r[2], l = Math.abs(-dx * r[2] + dz * r[0]); if (a > -.6 && a < 9 && l < 8) lo = Math.max(lo, q[1] - .13 + Math.min(0, r[1]) * Math.max(0, a) - Math.max(0, l - 3.0 - .3 * a) * .8 - Math.max(0, a - 3.8) * .7) }
  h = Math.min(Math.max(h, lo), hi)
  // sobre o túnel o morro nunca fica abaixo da abóbada
  const v = viaPerto(x, z, 5.5); if (v && v.tipo === 2) h = Math.max(h, v.y + 3.75 - Math.max(0, v.d - 2.6) * .55)
  return h
}
