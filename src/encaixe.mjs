// Onde encaixar a ponte (e o rio) no circuito. Funções puras, sem DOM nem Three.js.
// Entrada: um `track` de track.js (makeTrack / setMountain / addSiding) e os `items` da maquete [[kind,x,z,turn],...].
// Unidades: unidades da cena (1 unidade = 3 m), ticks de 0,25 unidade ao longo de uma reta (igual a siding.js e mountain.js).
//
// MODELO
//   • A ponte tem 12 unidades de comprimento, no eixo do trilho (ponte.js: X ±6) e fica centrada num `tick` de uma reta.
//     Ela só cabe se os 12 ficarem dentro da reta: 6 ≤ tick/4 ≤ comprimentoDaReta − 6.
//   • O rio é uma FAIXA de 12 de largura (|u| ≤ 6, u = distância ao longo do trilho a partir do centro), perpendicular ao
//     trilho e estendida nos dois sentidos até a borda da mesa (|x| ≤ board.x, |z| ≤ board.z).
//   • Como o circuito é fechado, a faixa cruza o trilho um número PAR de vezes. Cada travessia (um trecho contínuo do circuito
//     dentro da faixa) precisa de uma ponte. Duas travessias em retas paralelas viram um PAR de pontes.
//   • Rejeitado: travessia em curva ("curva"), em reta não paralela ("diagonal"), sobre o desvio ("desvio"), no túnel
//     ("tunel"), mais de duas travessias ("travessias"), reta curta demais ("reta-curta").
// Convenção de ângulo: `yaw` é o mesmo de track.route(d)[2] (rotation.y do modelo); o rumo do trilho no plano é (−cos yaw, sin yaw).

export const ENCAIXE = Object.freeze({ comprimento: 12, meio: 6, ticks: 4, tolerancia: 1e-6, paraleloRad: 0.05 })

// meia-largura e meia-altura de cada peça, na mesma ordem de layout.js (copiado para o módulo não depender do DOM)
const TAMANHOS = [[.46, .46], [.38, .38], [1.3, 1.05], [.92, .92], [1.31, .09], [.15, .15], [6.05, 2.28]]
const pegada = ([kind, , , turn]) => { const t = TAMANHOS[kind]; if (!t) return [0, 0]; return turn % 2 ? [t[1], t[0]] : [t[0], t[1]] }

const base = track => track.base || track
const rumo = yaw => [-Math.cos(yaw), Math.sin(yaw)]
const graus = r => ((r * 180 / Math.PI) % 360 + 360) % 360

// Extremos da linha do rio (centro + t·normal) recortados pela borda da mesa.
function linhaDoRio(cx, cz, yaw, board) {
  const [hx, hz] = rumo(yaw), nx = -hz, nz = hx
  let lo = -Infinity, hi = Infinity
  for (const [c, n, lim] of [[cx, nx, board.x], [cz, nz, board.z]]) {
    if (Math.abs(n) < 1e-12) continue
    const a = (-lim - c) / n, b = (lim - c) / n
    lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b))
  }
  return { de: [cx + nx * lo, cz + nz * lo], ate: [cx + nx * hi, cz + nz * hi], direcao: [nx, nz], largura: ENCAIXE.comprimento, extensao: hi - lo }
}

function acharReta(b, d) {
  const e = ENCAIXE.tolerancia
  return b.straights.find(l => d >= l.start - e && d <= l.start + l.length + e) || null
}

// Avalia UMA posição (reta `index`, `tick`). Devolve {ok:true, ...candidato} ou {ok:false, motivo, detalhe, index, tick}.
export function avaliarPosicao(track, items, index, tick) {
  const b = base(track), { path, length, board } = b, N = path.length
  const reprovar = (motivo, detalhe) => ({ ok: false, motivo, detalhe, index, tick })
  const reta = b.straights.find(l => l.index === index)
  if (!reta) return reprovar('reta', `o segmento ${index} não é uma reta (ou tem comprimento zero)`)
  if (!Number.isInteger(tick)) return reprovar('tick', 'o tick deve ser inteiro (0,25 unidade)')
  const s = tick / ENCAIXE.ticks
  if (s < ENCAIXE.meio - 1e-9 || s > reta.length - ENCAIXE.meio + 1e-9) return reprovar('reta-curta', `a ponte de 12 não cabe: centro a ${s} de uma reta de ${reta.length.toFixed(2)}`)
  const d0 = reta.start + s
  const [cx, cz, yaw] = b.route(d0), [hx, hz] = rumo(yaw), M = ENCAIXE.meio, e = ENCAIXE.tolerancia
  const u = (x, z) => (x - cx) * hx + (z - cz) * hz
  // desvio e túnel dentro da faixa
  if (track.siding && track.siding.path.some(([x, z]) => Math.abs(u(x, z)) <= M + 0.3)) return reprovar('desvio', 'a faixa do rio cruza o desvio: seriam mais de duas vias')
  const tn = b.tunnel
  if (tn) {
    const c = Math.cos(tn.yaw), sn = Math.sin(tn.yaw), a1 = [c, -sn], a2 = [sn, c]
    const meia = Math.abs(hx * a1[0] + hz * a1[1]) * 6 + Math.abs(hx * a2[0] + hz * a2[1]) * 4
    if (Math.abs(u(tn.x, tn.z)) <= M + meia + 0.15) return reprovar('tunel', 'a faixa do rio cruza o túnel')
  }
  // trechos contínuos do circuito dentro da faixa (cíclico)
  const dentro = new Uint8Array(N)
  let algumFora = -1
  for (let i = 0; i < N; i++) { dentro[i] = Math.abs(u(path[i][0], path[i][1])) <= M + e ? 1 : 0; if (!dentro[i]) algumFora = i }
  if (algumFora < 0) return reprovar('travessias', 'o circuito inteiro cabe dentro da faixa')
  const runs = []
  let atual = null
  for (let k = 1; k <= N; k++) {
    const i = (algumFora + k) % N
    if (dentro[i]) { if (!atual) { atual = []; runs.push(atual) } atual.push(i) } else atual = null
  }
  const i0 = Math.round(d0 / length * N) % N
  const propria = runs.find(r => r.includes(i0))
  if (!propria) return reprovar('reta', 'o centro da ponte não está na faixa (circuito inconsistente)')
  const outras = runs.filter(r => r !== propria)
  // a travessia da própria ponte tem de estar inteira na reta
  const dd = i => i * length / N
  const naReta = (run, l) => run.every(i => dd(i) >= l.start - 0.2 && dd(i) <= l.start + l.length + 0.2)
  if (!naReta(propria, reta)) return reprovar('curva', 'a faixa tocaria uma curva ao lado da ponte')
  if (outras.length > 1) return reprovar('travessias', `a faixa cruza o circuito em ${outras.length + 1} lugares: o máximo é duas pontes`)
  const pontes = [{ index, tick, x: cx, z: cz, yaw, s: d0 }]
  const retas = new Set([index])
  let tipo = 'simples'
  if (outras.length === 1) {
    const run = outras[0], r2 = b.straights.find(l => naReta(run, l))
    const meio = run[run.length >> 1]
    if (!r2) return reprovar('curva', 'a segunda travessia do rio cai numa curva')
    const [, , y2] = b.route(r2.start + r2.length / 2)
    const dif = Math.abs(((yaw - y2) % Math.PI + Math.PI * 1.5) % Math.PI - Math.PI / 2)
    if (dif > ENCAIXE.paraleloRad) return reprovar('diagonal', `a segunda travessia é diagonal (${(dif * 180 / Math.PI).toFixed(0)}° de diferença)`)
    // ponto da segunda reta onde a faixa passa pelo centro (u = 0)
    const pa = b.route(r2.start), pb = b.route(r2.start + r2.length), ua = u(pa[0], pa[1]), ub = u(pb[0], pb[1])
    if (Math.abs(ub - ua) < 1e-9) return reprovar('diagonal', 'a segunda reta é perpendicular à faixa')
    const t = Math.max(0, Math.min(1, -ua / (ub - ua))), s2 = r2.length * t
    const tick2 = Math.round(s2 * ENCAIXE.ticks)
    if (tick2 / ENCAIXE.ticks < M - 1e-9 || tick2 / ENCAIXE.ticks > r2.length - M + 1e-9) return reprovar('reta-curta', 'a segunda ponte não cabe na reta oposta')
    const [x2, z2, yaw2] = b.route(r2.start + tick2 / ENCAIXE.ticks)
    if (dentroDoTunelOuDesvio(track, x2, z2, yaw2)) return reprovar('desvio', 'a segunda ponte cairia sobre o desvio ou o túnel')
    pontes.push({ index: r2.index, tick: tick2, x: x2, z: z2, yaw: yaw2, s: r2.start + tick2 / ENCAIXE.ticks })
    retas.add(r2.index); tipo = 'par'
    void meio
  }
  // peças do cenário dentro da água
  const afetadas = []
  ;(items || []).forEach((it, k) => {
    const [w, h] = pegada(it), du = Math.abs(u(it[1], it[2]))
    const meia = Math.abs(hx) * w + Math.abs(hz) * h
    if (du <= M + meia) afetadas.push(k)
  })
  return {
    ok: true, tipo, index, tick, s: d0, x: cx, z: cz, yaw, anguloGraus: graus(Math.PI - yaw), rumo: [hx, hz],
    comprimento: ENCAIXE.comprimento, rio: linhaDoRio(cx, cz, yaw, board), pontes, par: pontes[1] || null,
    retasAfetadas: [...retas].sort((a, c) => a - c), pecasAfetadas: afetadas
  }
}
function dentroDoTunelOuDesvio(track, x, z, yaw) {
  const sd = track.siding
  if (sd && sd.path.some(([a, c]) => Math.hypot(a - x, c - z) < ENCAIXE.meio + 0.3)) return true
  const tn = base(track).tunnel
  if (tn) { void yaw; return Math.hypot(tn.x - x, tn.z - z) < ENCAIXE.meio + 6 }
  return false
}

// Todas as posições avaliadas: {aceitos, rejeitados}. `passo` em ticks (4 = a cada 1 unidade; 1 = todos os ticks).
export function avaliarTodas(track, items = [], { passo = 4 } = {}) {
  if (!Number.isInteger(passo) || passo < 1) throw new RangeError('passo deve ser um inteiro ≥ 1 (ticks)')
  const aceitos = [], rejeitados = []
  for (const l of base(track).straights) {
    const lo = Math.ceil(ENCAIXE.meio * ENCAIXE.ticks - 1e-9), hi = Math.floor((l.length - ENCAIXE.meio) * ENCAIXE.ticks + 1e-9)
    if (hi < lo) { rejeitados.push({ ok: false, motivo: 'reta-curta', detalhe: `reta ${l.index} de ${l.length.toFixed(2)} é menor que 12`, index: l.index, tick: null }); continue }
    for (let t = lo; t <= hi; t += passo) { const r = avaliarPosicao(track, items, l.index, t); (r.ok ? aceitos : rejeitados).push(r) }
  }
  return { aceitos, rejeitados }
}
// Sugestões de centro da ponte (somente as válidas), ordenadas por reta e tick.
export const candidatos = (track, items = [], opcoes) => avaliarTodas(track, items, opcoes).aceitos

// Resumo dos motivos de rejeição: {curva: n, ...}
export function motivos(rejeitados) { const m = {}; for (const r of rejeitados) m[r.motivo] = (m[r.motivo] || 0) + 1; return m }
