// Terreno do Riacho: o chão de land.js sem o corredor sinuoso, e a grama/detalhes sem o que cairia dentro dele. Só 'three'; sem DOM.
// Adapta, em cópias próprias, rodada-5/leito/recortar.mjs (recorte de malha) e rodada-5/vegetacao/filtrar.mjs (filtro de lâminas)
// ao corredor curvo de curso.mjs (coordenadas do mundo). Não altera nada de src/.
//
//   criarSolo(curso, { meiaLado })      → BufferGeometry do chão (quadrado de land.js) MENOS o corredor. Referência exata.
//   recortarSolo(geometry, curso, opc)  → mesma ideia para uma malha qualquer já em coordenadas do mundo (atributos interpolados).
//   filtrarDetalhes(geometry, curso, { margem, tamanhoDoGrupo }) → remove as lâminas (grupos de vértices) que tocam o corredor.
//   regiaoFora(curso, H)                → { esquerda, direita, triangulos } triangulação do quadrado [−H,H]² fora do corredor.
//
// COMO FICA SEM FRESTAS: o quadrado menos o corredor são DOIS polígonos simples (esquerda e direita do rio) cujos vértices são
//   exatamente as amostras `esq` / `dir` do curso mais os cantos do quadrado. Eles são triangulados por "orelhas" sem criar nenhum vértice
//   novo, então cada aresta interna é compartilhada por 2 triângulos e a borda do corredor coincide, vértice a vértice, com a margem do
//   riacho (agua/riacho.mjs usa as mesmas amostras). `recortarSolo` corta cada triângulo da malha pelos triângulos dessa mesma
//   triangulação (convexo × convexo), logo os pedaços vizinhos têm as mesmas pontas em cada aresta (sem T-junções, ver testes).
// UV e normais: o plano de land.js tem UV u = x/L + ½, v = ½ − z/L (L = 2·meiaLado) e normal +Y; `criarSolo` usa exatamente isso.
import * as THREE from 'three'

const EPS = 1e-9
const area2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
const shoelace = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1] } return s / 2 }

// ---------- contorno do quadrado ----------
// pontos do quadrado [−H,H]² no sentido anti-horário (x para a direita, z para cima), parâmetro = comprimento de arco a partir de (−H,−H)
function perimetro(p, H) {
  const [x, z] = p
  if (Math.abs(z + H) < 1e-7) return x + H
  if (Math.abs(x - H) < 1e-7) return 2 * H + (z + H)
  if (Math.abs(z - H) < 1e-7) return 4 * H + (H - x)
  return 6 * H + (H - z)
}
function caminhoNoQuadrado(de, ate, H) { // cantos entre dois pontos da borda, andando no sentido anti-horário (exclui os extremos)
  const L = 8 * H, a = perimetro(de, H), b = perimetro(ate, H), cantos = [[H, -H, 2 * H], [H, H, 4 * H], [-H, H, 6 * H], [-H, -H, 8 * H]]
  const out = []
  const fim = b > a + 1e-9 ? b : b + L
  for (let volta = 0; volta < 2; volta++) for (const [x, z, pc] of cantos) { const tc = pc + volta * L; if (tc > a + 1e-9 && tc < fim - 1e-9) out.push([x, z]) }
  return out
}

// segmento a→b contra o quadrado: devolve [t0, t1] da parte dentro, ou null
function dentroDoQuadrado(a, b, H) {
  let t0 = 0, t1 = 1
  for (const [p, d] of [[a[0], b[0] - a[0]], [a[1], b[1] - a[1]]]) {
    if (Math.abs(d) < 1e-14) { if (Math.abs(p) > H) return null; continue }
    let u = (-H - p) / d, v = (H - p) / d; if (u > v) [u, v] = [v, u]
    t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return null
  }
  return [t0, t1]
}
// polilinha (pontas fora do quadrado) → pontos: entrada, vértices internos, saída
function recortarPolilinha(pts, H) {
  const out = []
  let ultimo = -2
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], r = dentroDoQuadrado(a, b, H)
    if (!r) continue
    if (ultimo >= 0 && i !== ultimo + 1) throw new Error('o corredor sai e volta ao chão: curso incompatível com o quadrado')
    ultimo = i
    out.push([a[0] + (b[0] - a[0]) * r[0], a[1] + (b[1] - a[1]) * r[0]], [a[0] + (b[0] - a[0]) * r[1], a[1] + (b[1] - a[1]) * r[1]])
  }
  return out.filter((p, i) => !i || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 1e-9)
}
// estende as pontas em linha reta para cobrir um quadrado de meio lado H (o curso já passa do chão de land.js)
function estendidas(curso, H) {
  const a = curso.amostras, ini = a[0], fim = a[a.length - 1], D = 4 * H
  const ext = (p, sinal) => [[p.esq[0] + sinal * p.tan[0] * D, p.esq[1] + sinal * p.tan[1] * D], [p.dir[0] + sinal * p.tan[0] * D, p.dir[1] + sinal * p.tan[1] * D]]
  const [e0, d0] = ext(ini, -1), [e1, d1] = ext(fim, 1)
  return { esq: [e0, ...a.map(p => p.esq), e1], dir: [d0, ...a.map(p => p.dir), d1] }
}

// ---------- triangulação por orelhas ----------
function orelhas(poli) {
  const n = poli.length, prev = Array.from({ length: n }, (_, i) => (i + n - 1) % n), next = Array.from({ length: n }, (_, i) => (i + 1) % n)
  const tris = []
  let restam = n, i = 0, semProgresso = 0, degenerados = 0
  const conv = k => area2(poli[prev[k]], poli[k], poli[next[k]])
  const dentroDe = (p, a, b, c) => { // fechado: inclui a borda
    const d1 = area2(a, b, p), d2 = area2(b, c, p), d3 = area2(c, a, p)
    return d1 >= -1e-12 && d2 >= -1e-12 && d3 >= -1e-12
  }
  const igual = (p, q) => Math.abs(p[0] - q[0]) < 1e-12 && Math.abs(p[1] - q[1]) < 1e-12
  while (restam > 3) {
    const p = prev[i], q = next[i], a = poli[p], b = poli[i], c = poli[q]
    let ok = conv(i) > 1e-9
    if (ok) for (let k = next[q]; k !== p; k = next[k]) {
      const v = poli[k]
      if (igual(v, a) || igual(v, b) || igual(v, c)) continue
      if (conv(k) <= 1e-9 && dentroDe(v, a, b, c)) { ok = false; break }
    }
    if (ok) { tris.push([p, i, q]); next[p] = q; prev[q] = p; restam--; i = q; semProgresso = 0 }
    else { i = next[i]; if (++semProgresso > restam) break }
  }
  if (restam > 3) { // sem orelha estrita: o polígono tem colinearidades; termina em leque (pode haver triângulos degenerados, contados)
    let k = i; const ids = []; for (let j = 0; j < restam; j++) { ids.push(k); k = next[k] }
    for (let j = 1; j < ids.length - 1; j++) { tris.push([ids[0], ids[j], ids[j + 1]]); if (Math.abs(area2(poli[ids[0]], poli[ids[j]], poli[ids[j + 1]])) < 1e-9) degenerados++ }
  } else if (restam === 3) { const a = i, b = next[a], c = next[b]; tris.push([a, b, c]); if (Math.abs(area2(poli[a], poli[b], poli[c])) < 1e-9) degenerados++ }
  return { tris, degenerados }
}

// Triangulação do quadrado [−H,H]² fora do corredor. `esquerda`/`direita` são os polígonos (anti-horários); `triangulos` = [{lado, a, b, c}]
const regioes = new WeakMap()
export function regiaoFora(curso, H = curso.chao.meiaLado) {
  if (!curso || !curso.ok || !Array.isArray(curso.amostras)) throw new TypeError('curso inválido')
  if (!Number.isFinite(H) || H <= 0) throw new RangeError('H deve ser positivo')
  const guardado = regioes.get(curso); if (guardado && guardado.H === H) return guardado.r
  const { esq, dir } = estendidas(curso, H)
  const e = recortarPolilinha(esq, H), d = recortarPolilinha(dir, H)
  if (e.length < 2 || d.length < 2) throw new Error('o corredor não atravessa o quadrado')
  // esquerda do fluxo: polilinha esq na ordem do fluxo e depois a borda do quadrado, anti-horário, de volta à entrada
  const esquerda = [...e, ...caminhoNoQuadrado(e[e.length - 1], e[0], H)]
  const direita = [...d.slice().reverse(), ...caminhoNoQuadrado(d[0], d[d.length - 1], H)]
  for (const p of [esquerda, direita]) if (shoelace(p) < 0) p.reverse()
  const triangulos = []; let degenerados = 0
  for (const [lado, poli] of [['esquerda', esquerda], ['direita', direita]]) {
    const r = orelhas(poli); degenerados += r.degenerados
    for (const [i, j, k] of r.tris) triangulos.push({ lado, a: poli[i], b: poli[j], c: poli[k] })
  }
  const r = { H, esquerda, direita, triangulos, degenerados, area: shoelace(esquerda) + shoelace(direita) }
  regioes.set(curso, { H, r })
  return r
}
// área do corredor dentro do quadrado (por diferença: independente da triangulação)
export const areaDoCorredorNoChao = (curso, H = curso.chao.meiaLado) => 4 * H * H - regiaoFora(curso, H).area

// ---------- o chão ----------
export function criarSolo(curso, { meiaLado = curso.chao.meiaLado } = {}) {
  if(curso.lago){
    const h=meiaLado,solo=new THREE.Shape()
    solo.moveTo(-h,-h);solo.lineTo(-h,h);solo.lineTo(h,h);solo.lineTo(h,-h);solo.closePath()
    const borda=curso.poligonos.corredor.map(([x,z])=>new THREE.Vector2(x,-z))
    solo.holes.push(new THREE.Path(borda))
    const g=new THREE.ShapeGeometry(solo),uv=g.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/(2*h)+.5,uv.getY(i)/(2*h)+.5)
    return g.rotateX(-Math.PI/2)
  }
  const r = regiaoFora(curso, meiaLado), L = 2 * meiaLado
  const chave = p => p[0].toFixed(7) + ',' + p[1].toFixed(7), mapa = new Map(), pos = [], uv = [], idx = []
  const vert = p => { const k = chave(p); let i = mapa.get(k); if (i === undefined) { i = pos.length / 3; mapa.set(k, i); pos.push(p[0], 0, p[1]); uv.push(p[0] / L + 0.5, 0.5 - p[1] / L) } return i }
  for (const t of r.triangulos) idx.push(vert(t.a), vert(t.c), vert(t.b)) // anti-horário em XZ → normal +Y
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: pos.length / 3 }, () => [0, 1, 0]).flat(), 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1))
  g.userData = { solo: { area: r.area, areaDoChao: L * L, areaDoCorredor: L * L - r.area, triangulos: idx.length / 3, degenerados: r.degenerados, meiaLado } }
  return g
}

// ---------- recorte de uma malha qualquer ----------
function cortarConvexo(poli, tri) { // poli: vértices [x, z, ...bary]; tri: CCW; mantém o lado esquerdo de cada aresta
  let saida = poli
  for (let e = 0; e < 3 && saida.length; e++) {
    const a = tri[e], b = tri[(e + 1) % 3], entrada = saida
    saida = []
    for (let i = 0; i < entrada.length; i++) {
      const p = entrada[i], q = entrada[(i + 1) % entrada.length]
      const fp = area2(a, b, p), fq = area2(a, b, q)
      if (fp >= -EPS) saida.push(p)
      if ((fp > EPS && fq < -EPS) || (fp < -EPS && fq > EPS)) { const t = fp / (fp - fq); saida.push(p.map((v, k) => v + (q[k] - v) * t)) }
    }
  }
  return saida
}

// funde vértices consecutivos a menos de 1e-6 (ruído numérico dos cortes): evita lâminas de 1e-9 de largura
function fundir(p) {
  const o = []
  for (const q of p) if (!o.length || Math.hypot(q[0] - o[o.length - 1][0], q[1] - o[o.length - 1][1]) > 1e-6) o.push(q)
  while (o.length > 1 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) <= 1e-6) o.pop()
  return o
}

export function recortarSolo(geometry, curso, { meiaLado = null } = {}) {
  if (!geometry || !geometry.isBufferGeometry || !geometry.getAttribute('position') || geometry.getAttribute('position').itemSize !== 3) throw new TypeError('geometry deve ser uma BufferGeometry com position de 3 componentes')
  const pos = geometry.getAttribute('position'), idx = geometry.index, nTri = (idx ? idx.count : pos.count) / 3
  if (!Number.isInteger(nTri)) throw new RangeError('a malha não tem triângulos completos')
  let H = meiaLado
  if (!H) { let m = 0; for (let i = 0; i < pos.count; i++) m = Math.max(m, Math.abs(pos.getX(i)), Math.abs(pos.getZ(i))); H = Math.max(curso.chao.meiaLado, m + 1e-6) }
  const reg = regiaoFora(curso, H), nomes = Object.keys(geometry.attributes), attrs = nomes.map(n => geometry.getAttribute(n))
  const vert = (t, k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k)
  const saida = nomes.map(() => []), novo = []
  let total = 0, areaRestante = 0, areaOriginal = 0, verticais = 0, menor = Infinity
  const grupos = geometry.groups && geometry.groups.length ? geometry.groups : [{ start: 0, count: nTri * 3, materialIndex: 0, __sem: true }]
  const novosGrupos = []
  // índice por caixa dos triângulos da região
  const caixas = reg.triangulos.map(t => [Math.min(t.a[0], t.b[0], t.c[0]), Math.min(t.a[1], t.b[1], t.c[1]), Math.max(t.a[0], t.b[0], t.c[0]), Math.max(t.a[1], t.b[1], t.c[1])])
  for (const g of grupos) {
    const ini = novo.length
    for (let t = g.start / 3; t < (g.start + g.count) / 3; t++) {
      const v = [0, 1, 2].map(k => vert(t, k)), P = v.map(i => [pos.getX(i), pos.getZ(i)]), A2 = area2(P[0], P[1], P[2])
      if (Math.abs(A2) < 1e-12) { verticais++; continue }
      areaOriginal += Math.abs(A2) / 2
      const orient = A2 > 0 ? 1 : -1
      const bx0 = Math.min(P[0][0], P[1][0], P[2][0]), bz0 = Math.min(P[0][1], P[1][1], P[2][1]), bx1 = Math.max(P[0][0], P[1][0], P[2][0]), bz1 = Math.max(P[0][1], P[1][1], P[2][1])
      for (let r = 0; r < reg.triangulos.length; r++) {
        const c = caixas[r]; if (c[2] < bx0 || c[0] > bx1 || c[3] < bz0 || c[1] > bz1) continue
        const R = reg.triangulos[r]
        // vértices do triângulo da malha com coordenadas baricêntricas como "atributos" a interpolar
        const poli = [[P[0][0], P[0][1], 1, 0, 0], [P[1][0], P[1][1], 0, 1, 0], [P[2][0], P[2][1], 0, 0, 1]]
        if (orient < 0) poli.reverse()
        const pedaco = fundir(cortarConvexo(poli, [R.a, R.b, R.c]))
        if (pedaco.length < 3) continue
        const ar = shoelace(pedaco.map(p => [p[0], p[1]]))
        if (Math.abs(ar) < 1e-12) continue
        areaRestante += Math.abs(ar)
        const base = pedaco.map(p => {
          for (let a = 0; a < nomes.length; a++) {
            const at = attrs[a], b0 = p[2], b1 = p[3], b2 = p[4]
            for (let c2 = 0; c2 < at.itemSize; c2++) saida[a].push(b0 * at.getComponent(v[0], c2) + b1 * at.getComponent(v[1], c2) + b2 * at.getComponent(v[2], c2))
          }
          return total++
        })
        // pedaço convexo com possíveis pontos colineares: triangulação por orelhas (um leque geraria triângulos de área zero)
        const tris = base.length === 3 ? [[0, 1, 2]] : orelhas(pedaco).tris
        for (const [i, j, k] of tris) { const A = Math.abs(area2(pedaco[i], pedaco[j], pedaco[k])) / 2; if (A < menor) menor = A;}
        for (const [i, j, k] of tris) novo.push(...(orient > 0 ? [base[i], base[j], base[k]] : [base[i], base[k], base[j]])) // preserva o sentido das faces
      }
    }
    if (!g.__sem) novosGrupos.push({ start: ini, count: novo.length - ini, materialIndex: g.materialIndex })
  }
  const out = new THREE.BufferGeometry()
  nomes.forEach((n, a) => {
    const arr = new Float32Array(saida[a])
    if (n === 'normal') for (let i = 0; i < arr.length; i += 3) { const l = Math.hypot(arr[i], arr[i + 1], arr[i + 2]); if (l > 0) { arr[i] /= l; arr[i + 1] /= l; arr[i + 2] /= l } }
    out.setAttribute(n, new THREE.BufferAttribute(arr, attrs[a].itemSize))
  })
  out.setIndex(total > 65535 ? new THREE.Uint32BufferAttribute(novo, 1) : new THREE.Uint16BufferAttribute(novo, 1))
  for (const ng of novosGrupos) out.addGroup(ng.start, ng.count, ng.materialIndex)
  out.userData = { recorte: { areaRestante, areaRemovida: areaOriginal - areaRestante, areaOriginal, triangulos: novo.length / 3, verticaisIgnorados: verticais, menorTriangulo: menor, meiaLado: H } }
  return out
}

// ---------- grama e detalhes ----------
// Distância ao eixo por grade (células de 4) para testar muitos vértices
function grade(curso) {
  const a = curso.amostras, C = 4, mapa = new Map(), chave = (i, j) => i * 100003 + j
  for (let k = 0; k < a.length - 1; k++) {
    const p = a[k], q = a[k + 1]
    for (let i = Math.floor(Math.min(p.x, q.x) / C); i <= Math.floor(Math.max(p.x, q.x) / C); i++) for (let j = Math.floor(Math.min(p.z, q.z) / C); j <= Math.floor(Math.max(p.z, q.z) / C); j++) { const c = chave(i, j); if (!mapa.has(c)) mapa.set(c, []); mapa.get(c).push(k) }
  }
  return (x, z, raio) => { // true se o ponto está a < raio do eixo
    const r2 = raio * raio
    for (let i = Math.floor((x - raio) / C); i <= Math.floor((x + raio) / C); i++) for (let j = Math.floor((z - raio) / C); j <= Math.floor((z + raio) / C); j++) {
      const l = mapa.get(chave(i, j)); if (!l) continue
      for (const k of l) {
        const p = a[k], q = a[k + 1], dx = q.x - p.x, dz = q.z - p.z, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / l2)) : 0
        const ex = x - p.x - t * dx, ez = z - p.z - t * dz
        if (ex * ex + ez * ez < r2) return true
      }
    }
    return false
  }
}

// Remove lâminas (grupos de `tamanhoDoGrupo` vértices, ou índices) com algum vértice dentro do corredor + margem.
// Em land.js a grama é uma malha sem índice de lâminas de 3 vértices; os tufos `detail.leaf` são caixas indexadas (tamanhoDoGrupo 36).
// Cada lâmina é mantida ou removida INTEIRA, na mesma ordem, com os mesmos tipos de array; grupos de material são recalculados.
// Como as lâminas são bem menores que a largura do corredor (≥ 4), "algum vértice dentro" equivale a tocá-lo.
export function filtrarDetalhes(geometry, curso, { margem = 0, tamanhoDoGrupo = 3 } = {}) {
  if (!geometry || !geometry.isBufferGeometry) throw new TypeError('geometry deve ser uma BufferGeometry')
  const pos = geometry.getAttribute('position')
  if (!pos || pos.itemSize !== 3) throw new TypeError('geometry precisa de position com itemSize 3')
  if (!curso || !curso.ok) throw new TypeError('curso inválido')
  if (!Number.isFinite(margem) || margem < 0) throw new RangeError('margem deve ser um número ≥ 0')
  if (!Number.isInteger(tamanhoDoGrupo) || tamanhoDoGrupo < 1) throw new RangeError('tamanhoDoGrupo deve ser um inteiro ≥ 1')
  const idx = geometry.index, n = idx ? idx.count : pos.count
  if (n % tamanhoDoGrupo) throw new RangeError(`${n} ${idx ? 'índices' : 'vértices'} não é múltiplo de tamanhoDoGrupo (${tamanhoDoGrupo})`)
  const perto = grade(curso), raio = curso.meia + margem, G = n / tamanhoDoGrupo, manter = new Uint8Array(G)
  let mantidas = 0
  for (let g = 0; g < G; g++) {
    let toca = false
    for (let k = 0; k < tamanhoDoGrupo && !toca; k++) { const i = idx ? idx.getX(g * tamanhoDoGrupo + k) : g * tamanhoDoGrupo + k; toca = perto(pos.getX(i), pos.getZ(i), raio) }
    if (!toca) { manter[g] = 1; mantidas++ }
  }
  const saida = new THREE.BufferGeometry()
  const recolher = (a, c) => { // grupos de material sobre a nova ordem
    for (const gr of geometry.groups) {
      let ini = 0, cont = 0
      for (let g = 0; g < G; g++) { const o = g * tamanhoDoGrupo; if (!manter[g]) continue; if (o < gr.start) ini += tamanhoDoGrupo; else if (o < gr.start + gr.count) cont += tamanhoDoGrupo }
      if (cont) saida.addGroup(ini, cont, gr.materialIndex)
    }
    void a; void c
  }
  if (idx) {
    const novo = new idx.array.constructor(mantidas * tamanhoDoGrupo)
    let w = 0
    for (let g = 0; g < G; g++) if (manter[g]) for (let k = 0; k < tamanhoDoGrupo; k++) novo[w++] = idx.array[g * tamanhoDoGrupo + k]
    for (const nome of Object.keys(geometry.attributes)) saida.setAttribute(nome, geometry.getAttribute(nome).clone())
    saida.setIndex(new THREE.BufferAttribute(novo, 1))
  } else {
    for (const nome of Object.keys(geometry.attributes)) {
      const at = geometry.getAttribute(nome), is = at.itemSize, ar = at.array, novo = new ar.constructor(mantidas * tamanhoDoGrupo * is)
      let w = 0
      for (let g = 0; g < G; g++) if (manter[g]) { novo.set(ar.subarray(g * tamanhoDoGrupo * is, (g + 1) * tamanhoDoGrupo * is), w); w += tamanhoDoGrupo * is }
      saida.setAttribute(nome, new THREE.BufferAttribute(novo, is, at.normalized))
    }
  }
  recolher()
  saida.userData = { filtro: { total: G, mantidas, removidas: G - mantidas, tamanhoDoGrupo, margem } }
  return saida
}
