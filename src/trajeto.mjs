// Geometria dos trajetos do mapa Duas estações: retas e arcos tangentes (filete), perfil vertical suave e peças 3D
// amostradas por DISTÂNCIA REAL percorrida (comprimento da curva em 3D, inclusive rampas). Sem DOM, sem three.
// Unidades: u (1 u = 3 m). Rumo interno φ = atan2(dz, dx) (z cresce para baixo na vista geral); o jogo usa a = π − φ.
export const PI = Math.PI
export const METROS = 3
const mod = (a, n) => ((a % n) + n) % n
const volta = a => mod(a + PI, 2 * PI) - PI

// Polilinha com cantos arredondados por arcos tangentes. `raios[k-1]` é o raio do canto k (1 … n-2). A curvatura é constante por trecho
// (reta ou arco) e o rumo é contínuo: a tangente é exata nas emendas.
export function filete(pts, raios) {
  const n = pts.length
  if (n < 2 || raios.length !== n - 2) throw new RangeError('um raio por canto interno')
  const fi = i => Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0])
  const comp = i => Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
  const giro = [0], tl = [0]
  for (let k = 1; k < n - 1; k++) { const g = volta(fi(k) - fi(k - 1)); giro.push(g); tl.push(raios[k - 1] * Math.tan(Math.abs(g) / 2)) }
  giro.push(0); tl.push(0)
  const el = []; let d = 0
  for (let k = 0; k < n - 1; k++) {
    const h = fi(k), ux = Math.cos(h), uz = Math.sin(h)
    const len = comp(k) - tl[k] - tl[k + 1]
    if (len < -1e-9) throw new RangeError('segmento curto demais no ponto ' + k)
    el.push({ d0: d, len: Math.max(0, len), x0: pts[k][0] + ux * tl[k], z0: pts[k][1] + uz * tl[k], h0: h, kappa: 0 }); d += Math.max(0, len)
    if (k + 1 < n - 1) {
      const g = giro[k + 1], r = raios[k], L = r * Math.abs(g)
      el.push({ d0: d, len: L, x0: pts[k + 1][0] - ux * tl[k + 1], z0: pts[k + 1][1] - uz * tl[k + 1], h0: h, kappa: Math.sign(g) / r, r }); d += L
    }
  }
  const ponto = s => {
    const q = Math.min(Math.max(s, 0), d)
    let a = 0, b = el.length - 1
    while (a < b) { const m = (a + b + 1) >> 1; if (el[m].d0 <= q) a = m; else b = m - 1 }
    const e = el[a], t = q - e.d0
    if (!e.kappa) return [e.x0 + Math.cos(e.h0) * t, e.z0 + Math.sin(e.h0) * t, e.h0]
    const h = e.h0 + e.kappa * t
    return [e.x0 + (Math.sin(h) - Math.sin(e.h0)) / e.kappa, e.z0 - (Math.cos(h) - Math.cos(e.h0)) / e.kappa, h]
  }
  const raioMinimo = Math.min(Infinity, ...raios)
  return { comprimento: d, ponto, elementos: el, raioMinimo }
}

const suave = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (6 * t - 15) + 10) // quíntico: y' e y'' nulos nas pontas
// Perfil vertical: estações [[d, y], …] ordenadas; entre duas estações a transição é suave (C2) e as pontas ficam planas.
export function perfil(estacoes) {
  return d => {
    if (d <= estacoes[0][0]) return estacoes[0][1]
    for (let i = 1; i < estacoes.length; i++) {
      const [d0, y0] = estacoes[i - 1], [d1, y1] = estacoes[i]
      if (d <= d1) return y0 + (y1 - y0) * suave((d - d0) / (d1 - d0))
    }
    return estacoes.at(-1)[1]
  }
}

// Peça 3D a partir de uma polilinha densa de [x, y, z]: reamostra a passo constante de comprimento 3D e oferece amostra(d) em u.
export function pecaDePontos(pts, ds = 0.1) {
  const acc = [0]
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]))
  const total = acc.at(-1), n = Math.max(1, Math.round(total / ds)), passo = total / n
  const X = new Float64Array(n + 1), Y = new Float64Array(n + 1), Z = new Float64Array(n + 1)
  let j = 0
  for (let i = 0; i <= n; i++) {
    const s = i * passo
    while (j < pts.length - 2 && acc[j + 1] < s) j++
    const span = acc[j + 1] - acc[j] || 1, t = Math.min(1, Math.max(0, (s - acc[j]) / span))
    X[i] = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t; Y[i] = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t; Z[i] = pts[j][2] + (pts[j + 1][2] - pts[j][2]) * t
  }
  function amostra(d) {
    const f = Math.min(Math.max(d / passo, 0), n), i = Math.min(n - 1, Math.floor(f)), t = f - i
    return [X[i] + (X[i + 1] - X[i]) * t, Y[i] + (Y[i + 1] - Y[i]) * t, Z[i] + (Z[i + 1] - Z[i]) * t]
  }
  return { comprimento: total, passo, n, X, Y, Z, amostra }
}

// Peça plana a partir de uma rota do jogo [x, z, a] entre as distâncias d0 e d1 (u).
export function pecaDeRota(rota, d0, d1, ds = 0.05) {
  const n = Math.max(2, Math.ceil((d1 - d0) / ds)), pts = []
  for (let i = 0; i <= n; i++) { const [x, z] = rota(d0 + (d1 - d0) * i / n); pts.push([x, 0, z]) }
  return pecaDePontos(pts, 0.1)
}

// Trajeto longo: sai tangente da diagonal nordeste (volta de leste), passa sobre a linha baixa a oeste, contorna o rio e volta a leste pela
// faixa interna ao sul do lago, juntando-se tangente à linha principal depois da saída do túnel. Veja ultrapassagens.mjs para os parâmetros.
export function trajetoLongo(base, cfg) {
  const rumo = u => { const [x, z, a] = base.route(u); return [x, z, PI - a] }
  const [xa, za, fa] = rumo(cfg.uA), [xb, zb, fb] = rumo(cfg.uB)
  const ultimo = cfg.cantos.at(-1)
  const cfim = [xb - Math.cos(fb) * cfg.tFim, zb - Math.sin(fb) * cfg.tFim]
  const giroFim = Math.abs(volta(fb - Math.atan2(cfim[1] - ultimo[1], cfim[0] - ultimo[0])))
  const raioFim = cfg.tFim / Math.tan(giroFim / 2) // o arco termina exatamente em B
  const pts = [[xa, za], [xa + Math.cos(fa) * cfg.t1, za + Math.sin(fa) * cfg.t1], ...cfg.cantos, cfim, [xb, zb]]
  const raios = [...cfg.raios, raioFim]
  const f = filete(pts, raios)
  const H = cfg.altura, e = cfg.estacoes(f), y = perfil(e)
  const dens = []
  const passo = 0.05, n = Math.ceil(f.comprimento / passo)
  for (let i = 0; i <= n; i++) { const d = f.comprimento * i / n, [x, z] = f.ponto(d); dens.push([x, y(d), z]) }
  const peca = pecaDePontos(dens, 0.1)
  // distância horizontal → distância 3D (para mapear as estações do perfil nas amostras reais)
  return { filete: f, perfil: y, altura: H, estacoes: e, pontosCanto: pts, raios, peca, comprimentoU: peca.comprimento, horizontalU: f.comprimento }
}

// Menor raio de curvatura (u) numa polilinha 3D, pela variação do rumo entre amostras distantes `h` u.
export function raioMinimoPolilinha(pecaOuFn, comprimento, h = 1.2) {
  const am = typeof pecaOuFn === 'function' ? pecaOuFn : d => pecaOuFn.amostra(d)
  let menor = Infinity
  for (let d = h; d <= comprimento - h; d += 0.25) {
    const a = am(d - h), b = am(d), c = am(d + h)
    const t1 = Math.atan2(b[2] - a[2], b[0] - a[0]), t2 = Math.atan2(c[2] - b[2], c[0] - b[0])
    const k = Math.abs(volta(t2 - t1)) / h
    if (k > 1e-6) menor = Math.min(menor, 1 / k)
  }
  return menor
}

// Inclinação (rampa, razão y/horizontal) máxima e variação máxima da inclinação por u (transição vertical).
export function perfisDaPeca(peca, h = 0.8) {
  let maxI = 0, maxV = 0, anterior = null
  for (let d = h; d <= peca.comprimento - h; d += 0.25) {
    const a = peca.amostra(d - h), b = peca.amostra(d + h), hor = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1
    const i = (b[1] - a[1]) / hor
    maxI = Math.max(maxI, Math.abs(i))
    if (anterior !== null) maxV = Math.max(maxV, Math.abs(i - anterior) / 0.25)
    anterior = i
  }
  return { inclinacaoMax: maxI, variacaoMax: maxV }
}
