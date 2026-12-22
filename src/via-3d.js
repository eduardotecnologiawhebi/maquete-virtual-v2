// Via férrea detalhada compartilhada pelos mapas novos (Serra das Pontes e Dois trens na ponte).
// Reproduz o desenho de `track` em land.js: um dormente a cada 0,25 u, placas de fixação sob os trilhos, perfil de aço com base escura,
// alma e topo claro, juntas com fresta e talas no espaçamento original (JOINT_SPACING ≈ 1,407 u) e lastro de brita em perfil trapezoidal.
// Diferenças deliberadas: os trilhos são fitas contínuas (sem frestas nas curvas e sem flutuar nas rampas) e tudo acompanha a inclinação 3D.
// Só three, sem DOM: roda em Node nos testes. Nada é criado por quadro.
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Medidas de land.js (unidade de cena = 3 m). `topo` é a altura de contato das rodas sobre o nível da via.
export const DIM = Object.freeze({
  passo: 0.25, junta: 1.407, meiaBitola: 0.31,
  dormente: Object.freeze({along: 0.112, across: 1.124, h: 0.066, y: 0.076}),
  placa: Object.freeze({along: 0.084, across: 0.156, h: 0.025, y: 0.112}),
  trilho: Object.freeze({pe: [0.04, 0.105, 0.115], alma: [0.018, 0.115, 0.1615], topo: [0.025, 0.1615, 0.1765]}),
  tala: Object.freeze({along: 0.164, across: 0.072, h: 0.036, y: 0.142}),
  fresta: Object.freeze({along: 0.015, across: 0.05, h: 0.006, y: 0.1765}),
  topo: 0.1765,
  lastro: Object.freeze({perfil: Object.freeze([[-1.25, -0.075], [-0.72, 0], [-0.62, 0.061], [0.62, 0.061], [0.72, 0], [1.25, -0.075]]), repeticao: 0.75})
})
export const COR = Object.freeze({
  // tons que multiplicam a textura de madeira: o resultado médio fica próximo dos marrons de land.js (0x594130, 0x47372d, 0x6b5240)
  dormentes: [0xd0c0b0, 0xb8a898, 0xe0d0c0, 0xc8b8a8, 0xa89888], dormentesClaros: [0xffffff, 0xe6dcd0, 0xd0c0b0, 0xf0e6da, 0xc4b4a4], placa: 0x342e2c, tala: 0x543e2f, fresta: 0x1d1a17,
  pe: 0x342e2c, alma: 0x6a5446, topo: 0xb2afa8
})
const COLUNAS = 11 // arestas visíveis do perfil do trilho (a face inferior fica oculta)

// Perfil I do trilho: pontos (lateral, altura) no sentido anti-horário visto de frente para a ponta do trilho.
export function perfilTrilho(d = DIM.trilho) {
  const [wp, yp0, yp1] = d.pe, [wa, , ya1] = d.alma, [wt, yt0, yt1] = d.topo
  return [[-wp, yp0], [wp, yp0], [wp, yp1], [wa, yp1], [wa, yt0], [wt, yt0], [wt, yt1], [-wt, yt1], [-wt, yt0], [-wa, yt0], [-wa, yp1], [-wp, yp1]]
}
function corAresta(k, c) { // k = índice da aresta (0 = base, ignorada)
  if (k <= 2 || k >= 10) return c.pe
  if (k === 3 || k === 4 || k === 8 || k === 9) return c.alma
  return c.topo
}

const semente = s => () => ((s = Math.imul(1664525, s) + 1013904223 >>> 0) / 4294967296)
const cor = new T.Color()

// Normaliza uma faixa: pontos {x,y,z,tx,ty,tz} (tangente unitária 3D), com opções por ponto { via:false } e { lastro:false } e { tab:true }.
// Retorna a base ortonormal direita (lateral, cima, frente) e a lateral horizontal.
function quadro(p) {
  const h = Math.hypot(p.tx, p.tz) || 1
  const nx = -p.tz / h, nz = p.tx / h // lateral (horizontal)
  const fx = p.tx, fy = p.ty, fz = p.tz
  // cima = lateral × frente
  const ux = 0 * fz - nz * fy, uy = nz * fx - nx * fz, uz = nx * fy - 0 * fx
  const l = Math.hypot(ux, uy, uz) || 1
  return {nx, nz, ux: ux / l, uy: uy / l, uz: uz / l, fx, fy, fz}
}
const m4 = new T.Matrix4(), mo = new T.Object3D(), ez = new T.Vector3(), ex = new T.Vector3(), ey = new T.Vector3()
// Instância orientada: centro (deslocado lateral `lat` e vertical `alt` no quadro do ponto), escala (lateral, altura, frente).
function instancia(p, q, lat, alt, sx, sy, sz, yaw = 0, avanco = 0) {
  ex.set(-q.nx, 0, -q.nz); ey.set(q.ux, q.uy, q.uz); ez.set(q.fx, q.fy, q.fz)
  m4.makeBasis(ex, ey, ez)
  if (yaw) m4.multiply(new T.Matrix4().makeRotationY(yaw))
  m4.scale(new T.Vector3(sx, sy, sz))
  m4.setPosition(p.x - q.nx * lat + q.ux * alt + q.fx * avanco, p.y + q.uy * alt + q.fy * avanco, p.z - q.nz * lat + q.uz * alt + q.fz * avanco)
  return m4.clone()
}
function interpolar(a, b, t) {
  const r = {}; for (const k of ['x', 'y', 'z', 'tx', 'ty', 'tz']) r[k] = a[k] + (b[k] - a[k]) * t
  const l = Math.hypot(r.tx, r.ty, r.tz) || 1; r.tx /= l; r.ty /= l; r.tz /= l
  return r
}
// Trechos contíguos de uma faixa em que `ok(ponto)` vale (índices inclusivos).
function trechos(pontos, ok) {
  const out = []; let ini = -1
  pontos.forEach((p, i) => { if (ok(p)) { if (ini < 0) ini = i } else if (ini >= 0) { out.push([ini, i - 1]); ini = -1 } })
  if (ini >= 0) out.push([ini, pontos.length - 1])
  return out
}
function dividir(lista, n) { const t = Math.max(1, Math.ceil(lista.length / n)), out = []; for (let i = 0; i < lista.length; i += t) out.push(lista.slice(i, i + t)); return out }

// Fita contínua do trilho em torno de `lado` (±meiaBitola) ao longo de pontos[a..b], de `cada` em `cada` amostras.
function fitaTrilho(pontos, a, b, lado, cada, dim) {
  const perfil = perfilTrilho(dim.trilho), idx = [], pos = [], col = [], estacoes = []
  for (let i = a; i <= b; i += cada) estacoes.push(i)
  if (estacoes[estacoes.length - 1] !== b) estacoes.push(b)
  const c = COR
  estacoes.forEach(i => {
    const p = pontos[i], q = quadro(p)
    for (let k = 1; k <= COLUNAS; k++) for (const j of [k, (k + 1) % perfil.length]) {
      const [u, v] = perfil[j], lat = lado * dim.meiaBitola + u
      pos.push(p.x - q.nx * lat + q.ux * v, p.y + q.uy * v, p.z - q.nz * lat + q.uz * v)
      cor.set(corAresta(k, c)); col.push(cor.r, cor.g, cor.b)
    }
  })
  const por = COLUNAS * 2
  for (let s = 0; s < estacoes.length - 1; s++) for (let k = 0; k < COLUNAS; k++) {
    const A = s * por + k * 2, B = A + 1, C = (s + 1) * por + k * 2, D = C + 1
    idx.push(A, C, B, B, C, D)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx)
  g.computeVertexNormals()
  // as faces devem apontar para fora do perfil: confere a do topo (aresta 6) e inverte tudo se estiver para baixo
  const n = g.attributes.normal, topo = 5 * 2
  if (n.getY(topo) < 0) { for (let q = 0; q < idx.length; q += 3) { const t = idx[q + 1]; idx[q + 1] = idx[q + 2]; idx[q + 2] = t } g.setIndex(idx); g.computeVertexNormals() }
  return g
}

// Um ou dois trilhos (`lados` = ±1 ou lista) em uma só malha.
export function geometriaTrilho(pontos, a, b, lados = [-1, 1], cada = 1, dim = DIM) {
  const l = Array.isArray(lados) ? lados : [lados]
  return l.length === 1 ? fitaTrilho(pontos, a, b, l[0], cada, dim) : mergeGeometries(l.map(x => fitaTrilho(pontos, a, b, x, cada, dim)))
}

// Lastro: fita de brita em perfil trapezoidal com UV contínuo (repetição por unidade de cena).
export function geometriaLastro(pontos, a, b, perfil = DIM.lastro.perfil, rep = DIM.lastro.repeticao) {
  const pos = [], uv = [], idx = [], np = perfil.length
  let acc = 0
  for (let i = a; i <= b; i++) {
    const p = pontos[i], q = quadro(p)
    if (i > a) acc += Math.hypot(p.x - pontos[i - 1].x, p.y - pontos[i - 1].y, p.z - pontos[i - 1].z)
    perfil.forEach(([lat, alt]) => { pos.push(p.x - q.nx * lat, p.y + alt, p.z - q.nz * lat); uv.push(lat * rep, acc * rep) })
  }
  const n = b - a + 1
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < np - 1; k++) { const A = i * np + k, B = A + 1, C = (i + 1) * np + k, D = C + 1; idx.push(A, C, B, B, C, D) }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
  const nn = g.attributes.normal, m = Math.floor(np / 2)
  if (nn.getY(m) < 0) { for (let q = 0; q < idx.length; q += 3) { const t = idx[q + 1]; idx[q + 1] = idx[q + 2]; idx[q + 2] = t } g.setIndex(idx); g.computeVertexNormals() }
  return g
}

// Dormentes (variação de tom, comprimento e esconderijo sutil), placas e juntas de uma faixa. Retorna listas de [matriz, cor].
export function instanciasFaixa(f, rand, dim = DIM, tintes = COR.dormentes) {
  const dorm = [], det = [], pts = f.pontos, passo = f.passo ?? dim.passo
  for (const [a, b] of trechos(pts, p => p.via !== false)) {
    for (let i = a; i <= b; i++) {
      if (pts[i].dorm === false) continue // ponto de fechamento da volta: o dormente do início já existe
      const p = pts[i], q = quadro(p), tab = !!p.tab
      const d = dim.dormente, len = d.across + 0.1 * rand() + (rand() - 0.5) * 0.04, dl = (rand() - 0.5) * 0.04
      // sobre o tabuleiro o dormente é mais alto: apoia no tabuleiro e mantém o mesmo topo
      const h = tab ? d.h + 0.045 : d.h, alt = tab ? d.y - 0.0225 : d.y
      dorm.push([instancia(p, q, dl, alt, len, h, d.along, (rand() - 0.5) * 0.035), tintes[Math.floor(rand() * tintes.length)]])
      for (const lado of [-1, 1]) det.push([instancia(p, q, lado * dim.meiaBitola, dim.placa.y, dim.placa.across, dim.placa.h, dim.placa.along), COR.placa])
    }
    // juntas: um par por espaçamento, na posição fracionária entre amostras
    const nJ = f.juntas ?? Math.max(1, Math.round(((b - a) * passo) / dim.junta)), sp = ((b - a) * passo) / nJ
    for (let j = 0; j < nJ; j++) {
      const t = (j * sp) / passo, i = Math.min(b - 1, a + Math.floor(t)), p = interpolar(pts[i], pts[i + 1], t - Math.floor(t)), q = quadro(p)
      for (const lado of [-1, 1]) {
        det.push([instancia(p, q, lado * dim.meiaBitola, dim.fresta.y, dim.fresta.across, dim.fresta.h, dim.fresta.along), COR.fresta])
        det.push([instancia(p, q, lado * dim.meiaBitola, dim.tala.y, dim.tala.across, dim.tala.h, dim.tala.along), COR.tala])
      }
    }
  }
  return {dorm, det}
}

function malhaInstanciada(lista, geo, mat, nome, sombra = false) {
  const m = new T.InstancedMesh(geo, mat, Math.max(1, lista.length))
  lista.forEach(([mx, hex], i) => { m.setMatrixAt(i, mx); m.setColorAt(i, cor.set(hex)) })
  m.count = lista.length; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true
  m.receiveShadow = true; m.castShadow = sombra; m.name = nome; m.computeBoundingSphere()
  return m
}

// Constrói a via inteira. `faixas`: [{pontos, passo?, juntas?, lastro: boolean}]. Retorna {grupo, detalhes, estat}.
//  detalhes: malhas de placas/juntas (o perfil Leve as oculta; os dormentes e os trilhos continuam).
//  materiais: {madeira, brita} (texturas já criadas) opcionais.
export function construirVia3D(faixas, {tex = {}, semente: sem = 5, pedacos = 8, cada = 1, sombraTrilho = false, tintes = COR.dormentes} = {}) {
  const grupo = new T.Group(), detalhes = [], rand = semente(sem)
  const caixa = new T.BoxGeometry(1, 1, 1)
  const matDorm = new T.MeshStandardMaterial({map: tex.madeira ?? null, roughness: 0.92, metalness: 0}), matDet = new T.MeshStandardMaterial({roughness: 0.62, metalness: 0.2})
  const matTrilho = new T.MeshStandardMaterial({vertexColors: true, roughness: 0.4, metalness: 0.45})
  const matBrita = new T.MeshStandardMaterial({map: tex.brita ?? null, roughness: 1, color: 0xd8d4cc})
  const estat = {dormentes: 0, placas: 0, juntas: 0, trilhoEstacoes: 0, lastroEstacoes: 0, comprimento: 0}
  let sk = 0
  for (const [fi, f] of faixas.entries()) {
    const {dorm, det} = instanciasFaixa(f, rand, DIM, tintes)
    estat.dormentes += dorm.length
    estat.placas += det.filter(d => d[1] === COR.placa).length; estat.juntas += det.filter(d => d[1] === COR.tala).length / 2
    dividir(dorm, pedacos).forEach((l, i) => grupo.add(malhaInstanciada(l, caixa, matDorm, `dormentes-${fi}-${i}`)))
    dividir(det, pedacos).forEach((l, i) => { const m = malhaInstanciada(l, caixa, matDet, `detalhes-${fi}-${i}`); detalhes.push(m); grupo.add(m) })
    for (const [a, b] of trechos(f.pontos, p => p.via !== false)) {
      const parte = Math.max(1, Math.ceil((b - a) / pedacos))
      for (let i0 = a; i0 < b; i0 += parte) {
        const i1 = Math.min(b, i0 + parte), g = geometriaTrilho(f.pontos, i0, i1, [-1, 1], cada)
        const m = new T.Mesh(g, matTrilho); m.name = `trilho-${fi}-${sk++}`; m.userData.estacoes = g.attributes.position.count / (COLUNAS * 2) / 2; m.receiveShadow = true; m.castShadow = sombraTrilho; m.frustumCulled = true
        g.computeBoundingSphere(); grupo.add(m); estat.trilhoEstacoes += m.userData.estacoes * 2
      }
    }
    if (f.lastro) for (const [a, b] of trechos(f.pontos, p => p.via !== false && p.lastro !== false)) {
      const parte = Math.max(2, Math.ceil((b - a) / pedacos))
      for (let i0 = a; i0 < b; i0 += parte) {
        const i1 = Math.min(b, i0 + parte), g = geometriaLastro(f.pontos, i0, i1), m = new T.Mesh(g, matBrita)
        m.receiveShadow = true; m.name = `lastro-${fi}-${sk++}`; g.computeBoundingSphere(); grupo.add(m); estat.lastroEstacoes += i1 - i0 + 1
      }
    }
    estat.comprimento += (f.pontos.length - 1) * (f.passo ?? DIM.passo)
  }
  grupo.name = 'via-detalhada'
  return {grupo, detalhes, estat, materiais: {matDorm, matDet, matTrilho, matBrita}}
}

// Faixa a partir de uma rota plana [x,z,a] (convenção de land.js: o trilho segue (cos a, −sin a)); `corte(d,[x,z,a])` pode marcar {via:false,lastro:false}.
export function faixaDeRota(route, comprimento, {passo = DIM.passo, marcar = () => ({}), fechada = true} = {}) {
  const n = Math.ceil(comprimento / passo - 1e-9), pontos = []
  for (let j = 0; j <= n; j++) {
    const d = Math.min(comprimento, j * comprimento / n), [x, z, a] = route(d)
    pontos.push({x, y: 0, z, tx: Math.cos(a), ty: 0, tz: -Math.sin(a), d, ...marcar(d, [x, z, a], j, n)})
  }
  return {pontos, passo: comprimento / n, fechada}
}
