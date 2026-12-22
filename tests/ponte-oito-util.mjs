// Utilidades dos testes da circulação em oito: conferências físicas dos veículos (retângulos, continuidade) e exclusividade do trecho comum.
import { criarPonte, passoPonte, pedirOito, comandoPonte, veiculos, corpo, numeroDeVeiculos, sincronia, resumo, agulhas, COMPRIMENTO_VEICULO, LARGURA_VEICULO } from '../src/ponte-oito.mjs'
export { criarPonte, passoPonte, pedirOito, comandoPonte, veiculos, corpo, numeroDeVeiculos, sincronia, resumo, agulhas }

const rect = v => {
  const c = Math.cos(v.rotacaoY), s = Math.sin(v.rotacaoY), hx = COMPRIMENTO_VEICULO / 2, hz = LARGURA_VEICULO / 2
  // eixo longitudinal local: frente = (−cos, sen) como em bridge.js (rotation.y = atan2(v−z, x−u))
  const ax = [-c, s], az = [s, c]
  return { x: v.x, z: v.z, ax, az, hx, hz }
}
function sobrepoe(a, b) {
  for (const e of [a.ax, a.az, b.ax, b.az]) {
    const proj = r => Math.abs(r.hx * (e[0] * r.ax[0] + e[1] * r.ax[1])) + Math.abs(r.hz * (e[0] * r.az[0] + e[1] * r.az[1]))
    const d = Math.abs((b.x - a.x) * e[0] + (b.z - a.z) * e[1])
    if (d >= proj(a) + proj(b) - 1e-9) return false
  }
  return true
}
export function colisoes(S) {
  const R = S.ids.map(id => veiculos(S, id).map(rect)), out = []
  for (let i = 0; i < R[0].length; i++) for (let j = 0; j < R[1].length; j++) if (sobrepoe(R[0][i], R[1][j])) out.push([S.ids[0] + i, S.ids[1] + j])
  return out
}
export function distanciaMinima(S) {
  const V = S.ids.map(id => veiculos(S, id)); let m = Infinity
  for (const a of V[0]) for (const b of V[1]) m = Math.min(m, Math.hypot(a.x - b.x, a.z - b.z))
  return m
}
export const noComum = (S, id) => corpo(S, id).some(iv => iv.k === 'c')
export const poses = S => Object.fromEntries(S.ids.map(id => [id, veiculos(S, id)]))
export function saltos(antes, depois, dt, vmaxKmh = 40) {
  // deslocamento máximo de qualquer veículo em um passo: vmax·dt (m/s → unidades) com folga
  let pior = 0
  for (const id of Object.keys(antes)) antes[id].forEach((a, i) => { const b = depois[id][i]; pior = Math.max(pior, Math.hypot(a.x - b.x, a.z - b.z)) })
  return { pior, limite: vmaxKmh / 3.6 / 3 * dt + 0.02 }
}
export const mesmaVia = (a, b) => a.every((v, i) => Math.abs(v.x - b[i].x) < 1e-9 && Math.abs(v.z - b[i].z) < 1e-9)

// Roda `segundos` com passo `dt`, aplicando acoes(t, S) -> S' em cada instante. Confere em cada passo; devolve estatísticas.
export function rodar(S0, segundos, dt, acoes = null, { vmax = 40, quadrosLentos = null } = {}) {
  let S = S0, ant = poses(S), t = 0
  const st = { colisoes: [], saltos: [], doisNoComum: 0, minDist: Infinity, alertas: 0, ok: true, rotas: [], reservas: [], liberacoes: [], t0: S.t, simultaneo: 0, comumPor: {}, historia: [] }
  while (t < segundos - 1e-9) {
    if (acoes) { const n = acoes(t, S); if (n) S = n }
    const h = quadrosLentos ? quadrosLentos(t) : dt
    S = passoPonte(S, h); t += h
    const p = poses(S), sj = saltos(ant, p, h, vmax)
    if (sj.pior > sj.limite) st.saltos.push({ t, ...sj })
    ant = p
    const c = colisoes(S); if (c.length) st.colisoes.push({ t, c })
    st.minDist = Math.min(st.minDist, distanciaMinima(S))
    if (S.ids.filter(id => noComum(S, id)).length > 1) st.doisNoComum++
    if (S.d.alertas.length) st.alertas = S.d.alertas.length
    const movendo = S.d.trens.filter(x => x.v > 2).length; if (movendo === 2) st.simultaneo += h
    for (const e of S.eventos) { if (e.tipo === 'rota') st.rotas.push(e); if (e.tipo === 'reservou') st.reservas.push(e); if (e.tipo === 'liberou') st.liberacoes.push(e) }
  }
  st.S = S
  return st
}
