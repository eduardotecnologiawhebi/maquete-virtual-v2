// Curso do Riacho: curva suave e determinística de borda a borda, passando por baixo de cada ponte (1 ou 2) de um candidato de
// encaixe.mjs. Funções puras, sem DOM, Three.js nem globais do Node. Tudo em COORDENADAS DO MUNDO (plano XZ, 1 unidade = 3 m).
//
// CONTRATO (as tarefas 2 a 8 dependem disto)
//   criarCurso(track, candidato, { largura = 5, curva = 1, semente = 1 }) → { ok:true, ...curso } ou { ok:false, motivo, detalhe }
//     largura  largura TOTAL do corredor (água + margens), 4 a 6; água = 60 % (3 em 5), cada margem = (largura − água)/2
//     curva    0 = reta, 1 = suave, 2 = forte (duas curvas por trecho livre). Outro valor → RangeError
//     semente  inteiro: muda o sentido e o desenho das curvas, sempre igual para a mesma semente
//   curso = {
//     ok, versao: 1, largura, larguraAgua, larguraMargem, meia (= largura/2), meiaAgua, curva (pedida), variante 'reta'|'suave'|'forte',
//     semente, candidato: {index, tick, tipo}, fluxo: [tx, tz] (sentido do rio no centro da 1ª ponte), 
//     amostras: [{ x, z, esq:[x,z], dir:[x,z], aguaEsq:[x,z], aguaDir:[x,z], tan:[tx,tz], s, w, ponte, fora }],
//         x,z = eixo do rio; esq/dir = bordas do CORREDOR (a meia largura do eixo, perpendiculares ao rumo): esquerda e direita de
//         quem desce o rio, com esquerda = (−tz, tx); aguaEsq/aguaDir = bordas da ÁGUA; tan = rumo unitário; s = comprimento de arco
//         desde a 1ª amostra; w = coordenada ao longo da linha-base (perpendicular ao trilho da 1ª ponte); ponte = índice da ponte
//         cuja zona reta (|w − wPonte| ≤ 3) contém a amostra, ou −1; fora = true além do retângulo da mesa (prolongamento visual).
//         A 1ª e a última amostra ficam FORA do chão de land.js (passam da borda), então o corredor sai do solo nas duas pontas.
//     pontes: [{ index, tick, x, z, yaw, rotacaoY (= yaw + π, como bridge.js), comprimento, largura (3,92), vao (= largura do corredor),
//                w, sentido:[tx,tz] }]  comprimento = largura + 2 × encontro (0,8): a ponte CURTA, no eixo do trilho
//     poligonos: { corredor, agua, margemEsq, margemDir }   anéis fechados [[x,z],…], sem repetir o 1º ponto, simples (sem cruzamento)
//     chao: { meiaLado } (= 75·scale: o lado de land.js), mesa: { x, z }, bbox: [xmin, zmin, xmax, zmax],
//     info: { fatorCurva, amplitudeMax, raioMin, folgaViaMin, comprimento, ponteZona (= 3), reducoes }
//   distanciaAoEixo(curso, x, z) → { d, s, i, ponto:[x,z] }: distância euclidiana ao eixo (ponto mais próximo de qualquer segmento)
//   Um ponto está no corredor se d < meia; na água se d < meiaAgua. É EXATO porque o raio de curvatura do eixo é sempre ≥ meia + 0,6.
//
// MODELO. Linha-base = perpendicular ao trilho da 1ª ponte, de borda a borda (rio.de → rio.ate). Em cada ponte o eixo é uma reta
//   de 2 × 3 unidades perpendicular ao trilho dela (tangente exata, mesmo com yaw até 0,05 rad de diferença na 2ª ponte). Entre as
//   zonas retas, um Hermite cúbico liga os pontos e, por cima, uma lombada sin² (valor e inclinação zero nas pontas) dá a curva. Se a curva
//   encosta em outra via, túnel, desvio, ou fecha demais (raio < meia + 0,6), a amplitude cai em degraus (1; 0,8; 0,6; 0,4; 0,25; 0) até caber.
import { ENCAIXE } from './encaixe.mjs'

export const RIACHO = Object.freeze({
  largura: Object.freeze({ min: 4, max: 6, padrao: 5 }), fracaoAgua: 0.6, encontro: 0.8, zonaReta: 3, larguraPonte: 3.92,
  folgaVia: 0.93, // metade da pista (lastro) de track.touches
  trechoMinimo: 6, trechoDuasCurvas: 36, // só trechos livres com ≥ 6 recebem curva; com ≥ 36 e curva forte, duas lombadas alternadas
  raioExtra: 0.6, passo: 0.5, passoFora: 4, fatores: Object.freeze([1, 0.8, 0.6, 0.4, 0.25, 0]),
  amplitude: Object.freeze([0, 1.6, 3.2]), // amplitude máxima da lombada por variante (unidades), limitada a uma fração do trecho
  fracaoTrecho: Object.freeze([0, 0.1, 0.2])
})
const VARIANTES = ['reta', 'suave', 'forte']
const lcg = s => { let a = (Math.imul(s | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => ((a = Math.imul(1664525, a) + 1013904223 >>> 0) / 4294967296) }
const suave3 = t => t * t * (3 - 2 * t)
const norm = ([a, b]) => { const n = Math.hypot(a, b) || 1; return [a / n, b / n] }
const rumoDoYaw = yaw => [-Math.cos(yaw), Math.sin(yaw)]

function validar(track, c, { largura, curva, semente }) {
  if (!track || !track.board || typeof track.touches !== 'function') throw new TypeError('track inválido')
  if (!c || c.ok === false || !Array.isArray(c.rumo) || !c.rio || !Array.isArray(c.pontes) || !c.pontes.length || c.pontes.length > 2) throw new TypeError('candidato aceito de encaixe.mjs (1 ou 2 pontes) é obrigatório')
  if (c.comprimento !== ENCAIXE.comprimento) throw new RangeError('candidato com comprimento inesperado')
  if (!Number.isFinite(largura) || largura < RIACHO.largura.min || largura > RIACHO.largura.max) throw new RangeError(`largura deve estar entre ${RIACHO.largura.min} e ${RIACHO.largura.max}`)
  if (![0, 1, 2].includes(curva)) throw new RangeError('curva deve ser 0 (reta), 1 (suave) ou 2 (forte)')
  if (!Number.isInteger(semente)) throw new RangeError('semente deve ser um inteiro')
}

// Segmento de uma reta que sai de (px,pz) na direção (dx,dz) até sair do quadrado de meia lado H → parâmetro t (≥ 0)
function saidaDoQuadrado(px, pz, dx, dz, H) {
  let t = Infinity
  for (const [p, d] of [[px, dx], [pz, dz]]) if (Math.abs(d) > 1e-12) t = Math.min(t, (Math.sign(d) * H - p) / d)
  return Math.max(0, t)
}

export function criarCurso(track, candidato, opcoes = {}) {
  const { largura = RIACHO.largura.padrao, curva = 1, semente = 1 } = opcoes
  validar(track, candidato, { largura, curva, semente })
  const b = track.base || track, board = b.board
  const [ux, uz] = norm(candidato.rumo), nx = -uz, nz = ux, cx = candidato.x, cz = candidato.z
  const dentro = (px, pz) => [(px - cx) * ux + (pz - cz) * uz, (px - cx) * nx + (pz - cz) * nz] // [u, w]
  const w0 = dentro(...candidato.rio.de)[1], w1 = dentro(...candidato.rio.ate)[1]
  const lo = Math.min(w0, w1), hi = Math.max(w0, w1)
  if (!(hi - lo > 1)) return { ok: false, motivo: 'linha', detalhe: 'linha do rio degenerada' }
  const H = 75 * board.scale // lado do chão de land.js (150·scale) pela metade
  const meia = largura / 2, larguraAgua = +(largura * RIACHO.fracaoAgua).toFixed(4), meiaAgua = larguraAgua / 2, Z0 = RIACHO.zonaReta

  // pontes: ponto, tangente perpendicular ao trilho dela, orientada no sentido +n
  const pontes = candidato.pontes.map(p => {
    const [px, pz] = rumoDoYaw(p.yaw), q = [-pz, px], sinal = Math.sign(q[0] * nx + q[1] * nz) || 1
    const t = [q[0] * sinal, q[1] * sinal], [u, w] = dentro(p.x, p.z), a = t[0] * ux + t[1] * uz, bb = t[0] * nx + t[1] * nz
    return { index: p.index, tick: p.tick, x: p.x, z: p.z, yaw: p.yaw, u, w, m: a / bb, sentido: t, p }
  }).sort((p, q) => p.w - q.w)

  // base u_b(w) e livres (trechos onde cabe a lombada)
  const ub = w => {
    const p0 = pontes[0], pn = pontes[pontes.length - 1]
    if (w <= p0.w + Z0) return p0.u + p0.m * (w - p0.w)
    if (w >= pn.w - Z0 && pontes.length === 1) return p0.u + p0.m * (w - p0.w)
    if (w >= pn.w - Z0) { if (w >= pn.w + Z0 || true) return pn.u + pn.m * (w - pn.w) }
    // entre as duas zonas retas: Hermite
    const a = p0.w + Z0, c = pn.w - Z0, va = p0.u + p0.m * Z0, vc = pn.u - pn.m * Z0, L = c - a, t = (w - a) / L
    const h00 = 2 * t ** 3 - 3 * t ** 2 + 1, h10 = t ** 3 - 2 * t ** 2 + t, h01 = -2 * t ** 3 + 3 * t ** 2, h11 = t ** 3 - t ** 2
    return h00 * va + h10 * L * p0.m + h01 * vc + h11 * L * pn.m
  }
  const livres = []
  let ini = lo
  for (const p of pontes) { if (p.w - Z0 - ini > 1) livres.push([ini, p.w - Z0]); ini = p.w + Z0 }
  if (hi - ini > 1) livres.push([ini, hi])
  const curvavel = i => livres[i][1] - livres[i][0] >= RIACHO.trechoMinimo

  const rnd = lcg(semente)
  const sorteio = livres.map((_, i) => ({ sinal: (i + (rnd() < 0.5 ? 0 : 1)) % 2 ? 1 : -1, forca: 0.75 + 0.25 * rnd(), warp: 0.85 + 0.4 * rnd() }))
  const pegaLivre = w => { for (let i = 0; i < livres.length; i++) if (w > livres[i][0] && w < livres[i][1]) return i; return -1 }
  const lombada = (w, i, fator) => {
    const [a, c] = livres[i], L = c - a, t = (w - a) / L, s = sorteio[i]
    const amp = Math.min(RIACHO.amplitude[curva], RIACHO.fracaoTrecho[curva] * L) * s.forca * fator
    const tw = Math.pow(t, s.warp), e = Math.sin(Math.PI * tw) ** 2
    return s.sinal * amp * (L >= RIACHO.trechoDuasCurvas && curva === 2 ? e * Math.sin(2 * Math.PI * tw) * 1.6 : e)
  }
  const centro = (w, fator) => {
    const i = pegaLivre(w), u = ub(w) + (i >= 0 && curvavel(i) && fator > 0 && curva > 0 ? lombada(w, i, fator) : 0)
    return [cx + ux * u + nx * w, cz + uz * u + nz * w]
  }

  // índices de w amostrados: passo fino dentro da mesa, grosso nas pontas; pontas até passar do chão
  const wsDe = (fator) => {
    const ws = []
    for (let w = lo; w < hi - 1e-9; w += RIACHO.passo) ws.push(w)
    ws.push(hi)
    // zonas retas e pontos de apoio das pontes entram sempre
    for (const p of pontes) for (const d of [-Z0, 0, Z0]) { const w = p.w + d; if (w > lo && w < hi) ws.push(w) }
    ws.sort((a, c) => a - c)
    const ordem = ws.filter((w, k) => k === 0 || w - ws[k - 1] > 1e-6)
    // prolongamentos (retas) até depois da borda do chão
    const cauda = sinal => {
      const w = sinal < 0 ? lo : hi, p = centro(w, fator), q = centro(w + sinal * 0.01, fator), d = norm([q[0] - p[0], q[1] - p[1]])
      const t = saidaDoQuadrado(p[0], p[1], d[0], d[1], H) + largura, out = []
      for (let s = RIACHO.passoFora; s < t; s += RIACHO.passoFora) out.push([w + sinal * s * Math.abs(d[0] * nx + d[1] * nz), s, p, d])
      out.push([w + sinal * t * Math.abs(d[0] * nx + d[1] * nz), t, p, d])
      return out
    }
    return { ordem, cauda }
  }
  const reta = (p, d, t) => [p[0] + d[0] * t, p[1] + d[1] * t]

  function construir(fator) {
    const { ordem, cauda } = wsDe(fator), pontos = [], wsAmostra = [], tangentes = []
    const cDe = cauda(-1), cAte = cauda(1), E = 1e-4
    for (let k = cDe.length - 1; k >= 0; k--) { const [, s, p, d] = cDe[k]; pontos.push(reta(p, d, s)); wsAmostra.push(cDe[k][0]); tangentes.push([-d[0], -d[1]]) }
    for (const w of ordem) { // tangente analítica (diferença centrada curtíssima) no sentido de w crescente
      const a = centro(w - E, fator), c = centro(w + E, fator)
      pontos.push(centro(w, fator)); wsAmostra.push(w); tangentes.push(norm([c[0] - a[0], c[1] - a[1]]))
    }
    for (const [w, s, p, d] of cAte) { pontos.push(reta(p, d, s)); wsAmostra.push(w); tangentes.push(d) }
    const n = pontos.length, amostras = []
    let s = 0
    for (let i = 0; i < n; i++) {
      if (i) s += Math.hypot(pontos[i][0] - pontos[i - 1][0], pontos[i][1] - pontos[i - 1][1])
      const t = tangentes[i], e = [-t[1], t[0]]
      const [x, z] = pontos[i], w = wsAmostra[i]
      const ponte = pontes.findIndex(p => Math.abs(w - p.w) <= Z0 + 1e-6)
      amostras.push({
        x, z, esq: [x + e[0] * meia, z + e[1] * meia], dir: [x - e[0] * meia, z - e[1] * meia],
        aguaEsq: [x + e[0] * meiaAgua, z + e[1] * meiaAgua], aguaDir: [x - e[0] * meiaAgua, z - e[1] * meiaAgua],
        tan: t, s, w, ponte, fora: Math.abs(x) > board.x + 1e-9 || Math.abs(z) > board.z + 1e-9
      })
    }
    return amostras
  }

  // ---- verificação de um traçado: raio de curvatura e folga das outras vias ----
  const viaPts = [...b.path, ...(track.siding?.path || [])]
  const tunel = b.tunnel
  const naPonte = (q) => pontes.some(p => {
    const [px, pz] = rumoDoYaw(p.yaw), du = (q[0] - p.x) * px + (q[1] - p.z) * pz, dw = (q[0] - p.x) * -pz + (q[1] - p.z) * px
    return Math.abs(dw) <= 1.0 && Math.abs(du) <= largura / 2 + RIACHO.encontro + 4
  })
  function avaliar(amostras) {
    let raioMin = Infinity, folgaMin = Infinity
    for (let i = 1; i < amostras.length - 1; i++) {
      const a = amostras[i - 1], c = amostras[i], d = amostras[i + 1]
      const ang = Math.acos(Math.max(-1, Math.min(1, a.tan[0] * d.tan[0] + a.tan[1] * d.tan[1])))
      const arco = (d.s - a.s) / 2 * 2
      if (ang > 1e-6) { raioMin = Math.min(raioMin, arco / ang); }
      void c
    }
    // distância de cada ponto de via ao eixo (só os que podem estar perto)
    for (const q of viaPts) {
      if (Math.abs(q[0]) > board.x + 4 || Math.abs(q[1]) > board.z + 4 || naPonte(q)) continue
      let d = Infinity
      for (let i = 0; i < amostras.length - 1; i++) {
        const a = amostras[i], c = amostras[i + 1]
        if (Math.min(a.x, c.x) - 12 > q[0] || Math.max(a.x, c.x) + 12 < q[0] || Math.min(a.z, c.z) - 12 > q[1] || Math.max(a.z, c.z) + 12 < q[1]) continue
        const dx = c.x - a.x, dz = c.z - a.z, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((q[0] - a.x) * dx + (q[1] - a.z) * dz) / l2)) : 0
        d = Math.min(d, Math.hypot(q[0] - a.x - t * dx, q[1] - a.z - t * dz))
      }
      folgaMin = Math.min(folgaMin, d - meia - RIACHO.folgaVia)
    }
    let tunelOk = true
    if (tunel) for (let i = 0; i < amostras.length && tunelOk; i++) if (tunel.overlaps(amostras[i].x, amostras[i].z, meia, meia, 0.3)) tunelOk = false
    return { raioMin, folgaMin, tunelOk, ok: raioMin >= meia + RIACHO.raioExtra && folgaMin >= 0 && tunelOk }
  }

  const fatores = curva === 0 ? [0] : RIACHO.fatores
  let escolhido = null, ultimo = null
  const reducoes = []
  for (const f of fatores) {
    const am = construir(f), av = avaliar(am)
    ultimo = { am, av, f }
    if (av.ok) { escolhido = ultimo; break }
    reducoes.push({ fator: f, raioMin: +av.raioMin.toFixed(2), folgaMin: +av.folgaMin.toFixed(2), tunel: av.tunelOk })
  }
  if (!escolhido) return { ok: false, motivo: 'via', detalhe: 'nem o traçado reto cabe sem tocar outra via ou o túnel', reducoes }
  const { am: amostras, av, f } = escolhido

  // ---- polígonos ----
  const anel = (a, c) => [...amostras.map(p => p[a].slice()), ...amostras.map(p => p[c].slice()).reverse()]
  const poligonos = { corredor: anel('dir', 'esq'), agua: anel('aguaDir', 'aguaEsq'), margemEsq: anel('aguaEsq', 'esq'), margemDir: anel('dir', 'aguaDir') }
  const xs = amostras.flatMap(p => [p.esq[0], p.dir[0]]), zs = amostras.flatMap(p => [p.esq[1], p.dir[1]])
  const comprimentoPonte = +(largura + 2 * RIACHO.encontro).toFixed(4)
  const saidaPontes = pontes.map(p => ({ index: p.index, tick: p.tick, x: p.x, z: p.z, yaw: p.yaw, rotacaoY: p.yaw + Math.PI, comprimento: comprimentoPonte, largura: RIACHO.larguraPonte, vao: largura, w: p.w, sentido: p.sentido }))
  const amplitudeMax = livres.length ? Math.max(0, ...livres.map((_, i) => !curvavel(i) ? 0 : Math.min(RIACHO.amplitude[curva], RIACHO.fracaoTrecho[curva] * (livres[i][1] - livres[i][0])) * f)) : 0
  return {
    ok: true, versao: 1, largura, larguraAgua, larguraMargem: (largura - larguraAgua) / 2, meia, meiaAgua, curva, variante: VARIANTES[curva], semente,
    candidato: { index: candidato.index, tick: candidato.tick, tipo: candidato.tipo }, fluxo: pontes[0].sentido.slice(),
    amostras, pontes: saidaPontes, poligonos, chao: { meiaLado: H }, mesa: { x: board.x, z: board.z },
    bbox: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)],
    info: { fatorCurva: f, amplitudeMax: +amplitudeMax.toFixed(3), raioMin: Number.isFinite(av.raioMin) ? +av.raioMin.toFixed(3) : null, folgaViaMin: Number.isFinite(av.folgaMin) ? +av.folgaMin.toFixed(3) : null,
      comprimento: +amostras[amostras.length - 1].s.toFixed(3), ponteZona: Z0, reducoes }
  }
}

export function distanciaAoEixo(curso, x, z) {
  const a = curso.amostras
  let melhor = { d: Infinity, s: 0, i: 0, ponto: [a[0].x, a[0].z] }
  for (let i = 0; i < a.length - 1; i++) {
    const p = a[i], q = a[i + 1], dx = q.x - p.x, dz = q.z - p.z, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / l2)) : 0
    const px = p.x + t * dx, pz = p.z + t * dz, d = Math.hypot(x - px, z - pz)
    if (d < melhor.d) melhor = { d, s: p.s + t * (q.s - p.s), i, ponto: [px, pz] }
  }
  return melhor
}
