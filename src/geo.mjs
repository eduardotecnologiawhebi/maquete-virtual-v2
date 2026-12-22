// Geometria auxiliar dos mapas: amostragem de rotas, distância a uma polilinha, zonas de compartilhamento. Sem DOM, sem Three.js.
// Unidades: unidades da cena (1 unidade = 3 m), salvo onde o nome diz metros.
export const METROS = 3
export const mod = (a, n) => ((a % n) + n) % n
export const arredonda = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d

// Pontos [x, z] de uma rota fechada a cada `passo` unidades (passo ajustado para fechar a volta sem emenda).
export function amostrar(rota, volta, passo = 0.2) {
  const n = Math.ceil(volta / passo), pts = []
  for (let i = 0; i < n; i++) { const p = rota(i * volta / n); pts.push([p[0], p[1]]) }
  return pts
}

// Índice espacial simples para a distância de um ponto à polilinha amostrada (erro ≤ passo/2).
export function indiceDePontos(pts, celula = 4) {
  const g = new Map(), k = (a, b) => a * 4096 + b
  for (const p of pts) { const a = Math.floor(p[0] / celula), b = Math.floor(p[1] / celula), c = k(a, b); if (!g.has(c)) g.set(c, []); g.get(c).push(p) }
  return {
    distancia(x, z, max = 8) {
      let m = Infinity; const r = Math.ceil(max / celula), a0 = Math.floor(x / celula), b0 = Math.floor(z / celula)
      for (let a = a0 - r; a <= a0 + r; a++) for (let b = b0 - r; b <= b0 + r; b++) { const l = g.get(k(a, b)); if (l) for (const p of l) { const d = Math.hypot(p[0] - x, p[1] - z); if (d < m) m = d } }
      return m
    }
  }
}

// Trechos circulares [inicio, inicio+comp) (em unidades da rota) onde `dentro(u)` é verdadeiro, numa volta de comprimento `volta`.
export function trechosOnde(volta, dentro, passo = 0.1) {
  const n = Math.round(volta / passo), v = Array.from({ length: n }, (_, i) => dentro(i * volta / n))
  if (v.every(Boolean)) return [{ inicio: 0, comp: volta }]
  if (!v.some(Boolean)) return []
  const f = v.findIndex(x => !x), runs = []
  let ini = -1
  for (let k = 1; k <= n; k++) {
    const i = (f + k) % n, on = v[i]
    if (on && ini < 0) ini = i
    if ((!on || k === n) && ini >= 0) { const fim = on ? i + 1 : i; runs.push({ inicio: ini * volta / n, comp: mod(fim - ini, n) * volta / n || volta }); ini = -1 }
  }
  return runs
}

// Retângulo [cantos] de uma peça a partir de x, z, rotacaoY e meias medidas (comprimento ao longo do eixo longitudinal local X).
export function retangulo(x, z, rotacaoY, meioC, meioL) {
  const fx = -Math.cos(rotacaoY), fz = Math.sin(rotacaoY), nx = -fz, nz = fx
  return [[x - fx * meioC - nx * meioL, z - fz * meioC - nz * meioL], [x + fx * meioC - nx * meioL, z + fz * meioC - nz * meioL], [x + fx * meioC + nx * meioL, z + fz * meioC + nz * meioL], [x - fx * meioC + nx * meioL, z - fz * meioC + nz * meioL]]
}

// Rota derivada de uma função de posição [x, z]: devolve [x, z, rotacaoY] com a convenção do jogo (frente = (−cos a, sen a)).
export function comRotacao(posicao) {
  return u => {
    const [x, z] = posicao(u), [x1, z1] = posicao(u + 0.05), [x0, z0] = posicao(u - 0.05)
    return [x, z, Math.atan2(z1 - z0, -(x1 - x0))]
  }
}

// PRNG determinístico (mulberry32)
export function aleatorio(semente) {
  let a = semente >>> 0
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
