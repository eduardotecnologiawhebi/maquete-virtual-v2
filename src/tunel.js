// Túnel ferroviário com montanha baixa, em baixo-poli, no estilo da maquete.
// Módulo independente: só depende de 'three'. Sem DOM, luzes, câmera, trilhos ou animação.
//
// Sistema de coordenadas (origem no centro do chão, sem rotação):
//   X = eixo da linha reta (comprimento 12), Y = altura (chão em 0), Z = lateral.
//   A superfície dos trilhos fica em Y = 0,18 (o módulo não desenha trilhos).
//   Passagem livre garantida: X de -6 a +6, Z de -1 a +1, Y de 0 a 2,65.
import * as THREE from 'three'

export const TUNEL = Object.freeze({
  comprimento: 12, // X de -6 a +6
  larguraMax: 8, // Z de -4 a +4
  alturaMax: 6.5, // Y de 0 a 6,5
  superficieTrilhos: 0.18,
  livre: Object.freeze({ x: 6, z: 1, y: 2.65 })
})

// Geometria da boca e do forro interno (arco de meio círculo sobre paredes retas).
const X_FACE = 5.4 // plano da fachada de cada boca
const X_FORRO = 5.65 // o forro interno vai até a face externa das aduelas
const R_INT = 1.3 // raio interno do arco (meia largura do túnel)
const Y_ARCO = 2.2 // altura do centro do arco (fim das paredes retas)
const R_FURO = 1.5 // raio do furo na fachada (escondido atrás das aduelas)
const R_EXT = 1.7 // raio externo das aduelas
const MONTE_Z = 4 // meia largura da montanha

const suave = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
// Gerador pseudoaleatório com semente fixa: o mesmo túnel sempre sai igual.
const semente = s => () => ((s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296)
function ruido2(seed) {
  const hash = (i, j) => {
    let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed, 1442695041)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
  return (x, z) => {
    const i = Math.floor(x), j = Math.floor(z), u = suave(0, 1, x - i), v = suave(0, 1, z - j)
    const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  }
}

// Malha de triângulos soltos, com cor por triângulo e orientação garantida.
function malha() {
  const pos = [], col = []
  return {
    // `para`: vetor para onde a face deve olhar, ou função (centro) => vetor.
    tri(a, b, c, cor, para) {
      let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
      let vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      const len = Math.hypot(nx, ny, nz)
      if (len < 1e-12) return // triângulo degenerado
      const alvo = typeof para === 'function'
        ? para([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3])
        : para
      if (nx * alvo[0] + ny * alvo[1] + nz * alvo[2] < 0) { [b, c] = [c, b]; nx = -nx; ny = -ny; nz = -nz }
      const rgb = (typeof cor === 'function' ? cor(ny / len) : cor).toArray()
      pos.push(...a, ...b, ...c)
      col.push(...rgb, ...rgb, ...rgb)
    },
    geometria() {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
      g.computeVertexNormals() // sem índice: uma normal por face (visual facetado)
      g.computeBoundingBox(); g.computeBoundingSphere()
      return g
    }
  }
}

export function criarTunel() {
  const rand = semente(7319)
  const ruido = ruido2(2025)
  // Cor com variação sutil de matiz, saturação e luminosidade.
  const tom = (hex, dh = .02, ds = .06, dl = .05) =>
    new THREE.Color(hex).offsetHSL((rand() - .5) * dh, (rand() - .5) * ds, (rand() - .5) * dl)

  // Materiais padrão do Three.js (um para malhas com cor por vértice, um para instâncias).
  const matMalha = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, metalness: .02 })
  const matInst = new THREE.MeshStandardMaterial({ roughness: .78, metalness: .05, flatShading: true })

  // ---------- Altura da montanha ----------
  // Sempre acima de ~4,3 sobre a linha (o teto do túnel chega a 3,5) e 0 nas bordas laterais.
  const altura = (x, z) => {
    const ax = Math.min(1, Math.abs(x) / X_FACE), az = Math.min(1, Math.abs(z) / MONTE_Z)
    // a base ondula: o expoente muda ao longo da linha, mas vale 0 em Z = ±4 (az = 1)
    const azw = Math.pow(az, 1 + (ruido(x * .6 + 31, 2.2) - .5) * .9)
    const perfil = Math.cos(azw * Math.PI / 2)
    const f = .55 * ruido(x * .45, z * .45) + .3 * ruido(x * .9 + 7.3, z * .9 + 3.1) + .15 * ruido(x * 1.9 + 1.7, z * 1.9 + 9.2)
    const cumeada = (ruido(x * .5 + 11, 3.3) - .5) * 1.3 // a crista sobe e desce ao longo da linha
    let v = (5.4 - 1.1 * ax * ax) * perfil + (f - .5) * 2.2 * perfil + cumeada * perfil + (ruido(x * 1.1 + 20, z * 1.1 + 4) - .5) * 1.8 * Math.sin(azw * Math.PI)
    const piso = (4.55 + (f - .5) * .5) * (1 - suave(1.9, 2.5 + ruido(x * .7 + 50, 1.1) * .9, Math.abs(z)))
    v = Math.max(v, piso)
    if (v > 5) v = 5 + (v - 5) * .5 // achata os picos para respeitar o teto
    return Math.max(0, v)
  }

  const NX = 40, NZ = 36
  const xs = Array.from({ length: NX + 1 }, (_, i) => -X_FACE + i * 2 * X_FACE / NX)
  const zs = Array.from({ length: NZ + 1 }, (_, j) => -MONTE_Z + j * 2 * MONTE_Z / NZ)
  const H = xs.map(x => zs.map(z => altura(x, z)))

  const pedra = new THREE.Color(), verde = new THREE.Color()
  const corTerreno = (ny, y, x, z) => {
    pedra.setHSL(.12 + (rand() - .5) * .03, .05 + (rand() - .5) * .03, .42 + (rand() - .5) * .07)
    verde.setHSL(.24 + (rand() - .5) * .03, .42 + (rand() - .5) * .08, .33 + (rand() - .5) * .06)
    // verde nas partes suaves e em manchas; pedra nua nas partes íngremes e nos picos
    const mancha = (ruido(x * 1.4 + 4, z * 1.4 + 8) - .5) * .8
    const peso = Math.min(1, Math.max(0, suave(.28, .66, ny) * (1 - .2 * suave(3, 5.5, y)) + mancha))
    return pedra.clone().lerp(verde, peso)
  }

  // ---------- Montanha + fachadas (uma só malha) ----------
  const monte = malha()
  const cima = [0, 1, 0]
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const p = (a, b) => [xs[a], H[a][b], zs[b]]
    const q00 = p(i, j), q10 = p(i + 1, j), q01 = p(i, j + 1), q11 = p(i + 1, j + 1)
    const media = (H[i][j] + H[i + 1][j] + H[i][j + 1] + H[i + 1][j + 1]) / 4
    const mx = (xs[i] + xs[i + 1]) / 2, mz = (zs[j] + zs[j + 1]) / 2
    const cor = ny => corTerreno(ny, media, mx, mz)
    if ((i + j) % 2) { monte.tri(q00, q10, q11, cor, cima); monte.tri(q00, q11, q01, cor, cima) }
    else { monte.tri(q00, q10, q01, cor, cima); monte.tri(q10, q11, q01, cor, cima) }
  }

  // Fachada: parede vertical em X = ±X_FACE, do chão até a borda da montanha, com o furo do arco.
  const topoBorda = (sx, z) => {
    const col = H[sx > 0 ? NX : 0]
    let j = 0
    while (j < NZ - 1 && z > zs[j + 1]) j++
    const t = (z - zs[j]) / (zs[j + 1] - zs[j])
    return col[j] + (col[j + 1] - col[j]) * t
  }
  const ARCO_PASSOS = 16
  const zArco = Array.from({ length: ARCO_PASSOS + 1 }, (_, k) => R_FURO * Math.cos(Math.PI - k * Math.PI / ARCO_PASSOS))
  const zFachada = [...zs, ...zArco].sort((a, b) => a - b).filter((z, i, v) => i === 0 || z - v[i - 1] > 1e-9)
  const colunas = [] // {z, base}; em z = ±R_FURO há duas colunas (parede reta do furo)
  for (const z of zFachada) {
    if (Math.abs(Math.abs(z) - R_FURO) < 1e-9) {
      if (z < 0) colunas.push({ z, base: 0 }, { z, base: Y_ARCO })
      else colunas.push({ z, base: Y_ARCO }, { z, base: 0 })
    } else if (Math.abs(z) < R_FURO) colunas.push({ z, base: Y_ARCO + Math.sqrt(R_FURO * R_FURO - z * z) })
    else colunas.push({ z, base: 0 })
  }
  const concreto = new THREE.Color()
  for (const sx of [-1, 1]) {
    const x = sx * X_FACE, fora = [sx, 0, 0]
    for (let k = 0; k < colunas.length - 1; k++) {
      const a = colunas[k], b = colunas[k + 1]
      if (b.z - a.z < 1e-9) continue
      const ta = topoBorda(sx, a.z), tb = topoBorda(sx, b.z)
      if (ta <= a.base + 1e-6 || tb <= b.base + 1e-6) continue
      const FAIXAS = 3
      for (let r = 0; r < FAIXAS; r++) {
        const f0 = r / FAIXAS, f1 = (r + 1) / FAIXAS
        const A0 = [x, a.base + (ta - a.base) * f0, a.z], A1 = [x, a.base + (ta - a.base) * f1, a.z]
        const B0 = [x, b.base + (tb - b.base) * f0, b.z], B1 = [x, b.base + (tb - b.base) * f1, b.z]
        concreto.setHSL(.11 + (rand() - .5) * .02, .09 + (rand() - .5) * .03, .5 + (rand() - .5) * .05)
        if (r === FAIXAS - 1) concreto.lerp(verde.setHSL(.24, .35, .32), .35) // musgo perto do topo
        const cor = concreto.clone()
        monte.tri(A0, B0, B1, cor, fora); monte.tri(A0, B1, A1, cor, fora)
      }
    }
  }
  const mMonte = new THREE.Mesh(monte.geometria(), matMalha)
  mMonte.name = 'monte'; mMonte.castShadow = true; mMonte.receiveShadow = true

  // ---------- Instâncias ----------
  const caixa = new THREE.BoxGeometry(1, 1, 1)
  const cone = new THREE.ConeGeometry(1, 1, 7)
  const bola = new THREE.DodecahedronGeometry(1)
  const tronco = new THREE.CylinderGeometry(1, 1, 1, 6)
  const aux = new THREE.Object3D()
  const instancias = (geo, lista, nome, sombra = true) => {
    const m = new THREE.InstancedMesh(geo, matInst, lista.length)
    lista.forEach(([pos, esc, rot, cor], i) => {
      aux.position.set(...pos); aux.scale.set(...esc); aux.rotation.set(rot[0], rot[1], rot[2], 'YXZ')
      aux.updateMatrix(); m.setMatrixAt(i, aux.matrix); m.setColorAt(i, cor)
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.computeBoundingBox(); m.computeBoundingSphere()
    m.name = nome; m.castShadow = sombra; m.receiveShadow = true
    return m
  }

  // Bocas de pedra: aduelas do arco, ombreiras, cornija e muros laterais (exterior).
  const pedras = []
  const NADUELAS = 15 // ímpar: a do meio é a pedra-chave
  for (const sx of [-1, 1]) {
    const cx = sx * X_FACE
    for (let k = 0; k < NADUELAS; k++) {
      const theta = Math.PI * (k + .5) / NADUELAS
      const chave = k === (NADUELAS - 1) / 2
      const raio = chave ? 1.55 : 1.5
      const largura = Math.PI * raio / NADUELAS * (chave ? 1.18 : .93)
      pedras.push([
        [cx, Y_ARCO + raio * Math.sin(theta), raio * Math.cos(theta)],
        [chave ? .58 : .5, chave ? .5 : .4, largura],
        [Math.PI / 2 - theta, 0, 0],
        chave ? tom(0xc9bf9c, .02, .05, .04) : tom(0xa7a08c, .03, .08, .09)
      ])
    }
    for (const sz of [-1, 1]) {
      for (let n = 0; n < 3; n++) { // ombreiras: três blocos empilhados de cada lado
        const h = Y_ARCO / 3
        pedras.push([[cx + (rand() - .5) * .04, h * (n + .5), sz * 1.5], [.5 + rand() * .04, h * .985, .4], [0, 0, 0], tom(0xa39c88, .03, .08, .09)])
      }
      // muro lateral em degraus, descendo para fora da boca
      const degraus = [[5.5, .3, 3.2], [5.73, .2, 2.3], [5.88, .16, 1.5]] // x do centro, comprimento, altura (tudo até X = 6)
      for (const [dx, comp, alto] of degraus) {
        const wx = sx * dx
        pedras.push([[wx, alto / 2, sz * 2.15], [comp, alto, .4], [0, 0, 0], tom(0x9b9482, .03, .08, .08)])
        pedras.push([[wx, alto + .04, sz * 2.15], [comp + .04, .08, .48], [0, 0, 0], tom(0x7f7a6c, .02, .06, .05)])
      }
    }
    // cornija sobre o arco
    pedras.push([[cx, 4.0, 0], [.62, .14, 3.9], [0, 0, 0], tom(0x8a8474, .02, .06, .05)])
  }
  const mPedras = instancias(caixa, pedras, 'bocas')

  // Vegetação e rochas soltas sobre a montanha e ao redor, com semente fixa.
  const alvos = [] // posições já usadas, para espaçar
  const livre = (x, z, folga) => alvos.every(([ax, az, ar]) => Math.hypot(x - ax, z - az) > ar + folga)
  const inclinacao = (x, z) => {
    const e = .15
    const gx = (altura(x + e, z) - altura(x - e, z)) / (2 * e), gz = (altura(x, z + e) - altura(x, z - e)) / (2 * e)
    return 1 / Math.sqrt(1 + gx * gx + gz * gz) // = normal.y
  }
  const TETO_ARVORE = 6.42
  const pinhos = [], redondas = [], galhos = [], folhas = [], rochas = []
  const ramos = [0x23452f, 0x2d5837, 0x355e36, 0x3b6843]
  const copas = [0x384621, 0x526d24, 0x769439, 0x5b7a2c]
  for (let tent = 0; tent < 420 && pinhos.length + redondas.length < 78; tent++) {
    const x = (rand() * 2 - 1) * 5.2, z = (rand() * 2 - 1) * 3.85
    const y = altura(x, z)
    if (y < .15 || inclinacao(x, z) < .5) continue
    const tipoPinho = rand() < .5
    const base = tipoPinho ? 1.05 : .85 // altura da árvore com escala 1
    const escala = Math.min(.75 + rand() * .75, (TETO_ARVORE - y) / base)
    if (escala < .45) continue
    const raio = (tipoPinho ? .36 : .3) * escala
    if (!livre(x, z, .02) || Math.abs(z) > 3.7 - raio) continue
    alvos.push([x, z, raio])
    const giro = rand() * 6.28, s = escala, yb = y - .1 // afunda um pouco na superfície
    galhos.push([[x, yb + .13 * s + .05, z], [.035 * s, .26 * s, .035 * s], [0, 0, 0], tom(0x5a4130, .03, .1, .06)])
    if (tipoPinho) {
      pinhos.push([[x, yb + .5 * s, z], [.38 * s, .55 * s, .38 * s], [0, giro, 0], tom(ramos[tent % 4], .03, .1, .06)])
      pinhos.push([[x, yb + .85 * s, z], [.27 * s, .45 * s, .27 * s], [0, giro, 0], tom(ramos[(tent + 1) % 4], .03, .1, .06)])
    } else {
      redondas.push([[x, yb + .55 * s, z], [.3 * s, .26 * s, .3 * s], [rand(), giro, rand() * .3], tom(copas[tent % 4], .04, .1, .07)])
      redondas.push([[x + (rand() - .5) * .12 * s, yb + .72 * s, z + (rand() - .5) * .12 * s], [.2 * s, .18 * s, .2 * s], [rand(), giro, 0], tom(copas[(tent + 2) % 4], .04, .1, .07)])
    }
  }
  // arbustos baixos e rochas, inclusive nas laterais e à frente das bocas (fora da passagem)
  for (let tent = 0; tent < 260 && folhas.length < 44; tent++) {
    const x = (rand() * 2 - 1) * 5.6, z = (rand() * 2 - 1) * 3.6
    const noMonte = Math.abs(x) <= 5.2
    if (!noMonte && Math.abs(z) < 2.7) continue // diante das bocas: só longe dos trilhos e dos muros
    const y = noMonte ? altura(x, z) : 0
    if (noMonte && (y > 1.6 || y < .05)) continue
    const r = .1 + rand() * .1
    if (!livre(x, z, .0)) continue
    alvos.push([x, z, r])
    folhas.push([[x, Math.max(y + r * .35, r * .8), z], [r * 1.25, r * .8, r * 1.25], [0, rand() * 6, 0], tom([0x4a6a26, 0x5b7a2c, 0x6f8c34][tent % 3], .04, .1, .08)])
  }
  for (let tent = 0; tent < 220 && rochas.length < 26; tent++) {
    const x = (rand() * 2 - 1) * 5.5, z = (rand() * 2 - 1) * 3.5
    const noMonte = Math.abs(x) <= 5.2
    if (!noMonte && Math.abs(z) < 2.7) continue
    const y = noMonte ? altura(x, z) : 0
    if (y > 3.2) continue
    const r = .07 + rand() * .17
    if (!livre(x, z, -.02)) continue
    alvos.push([x, z, r * .8])
    rochas.push([[x, Math.max(y + r * .15, r * .65), z], [r * (1 + rand() * .5), r * .65, r * (1 + rand() * .5)], [0, rand() * 6, 0], tom(0x8d877a, .03, .08, .12)])
  }
  const mTroncos = instancias(tronco, galhos, 'troncos')
  const mPinhos = instancias(cone, pinhos, 'pinheiros')
  const mCopas = instancias(bola, [...redondas, ...folhas], 'copas-e-arbustos')
  const mRochas = instancias(bola, rochas, 'rochas')

  // ---------- Interior: forro escuro e nervuras (aduelas internas) ----------
  const forro = malha()
  const perfil = [[-R_INT, 0]]
  for (let k = 0; k <= 16; k++) {
    const th = Math.PI - k * Math.PI / 16
    perfil.push([R_INT * Math.cos(th), Y_ARCO + R_INT * Math.sin(th)])
  }
  perfil.push([R_INT, 0])
  const FATIAS = 8
  for (let f = 0; f < FATIAS; f++) {
    const x0 = -X_FORRO + f * 2 * X_FORRO / FATIAS, x1 = x0 + 2 * X_FORRO / FATIAS
    for (let k = 0; k < perfil.length - 1; k++) {
      const [z0, y0] = perfil[k], [z1, y1] = perfil[k + 1]
      const cor = new THREE.Color().setHSL(.09 + (rand() - .5) * .02, .07, .13 + (rand() - .5) * .035)
      const paraEixo = c => [0, 1.6 - c[1], -c[2]] // aponta para o eixo da linha (faces voltadas para dentro)
      const a = [x0, y0, z0], b = [x1, y0, z0], c = [x1, y1, z1], d = [x0, y1, z1]
      forro.tri(a, b, c, cor, paraEixo); forro.tri(a, c, d, cor, paraEixo)
    }
  }
  const mForro = new THREE.Mesh(forro.geometria(), matMalha)
  mForro.name = 'forro'; mForro.receiveShadow = true

  const nervuras = []
  const R_NERV = R_INT - .035 // espessura 0,07: fica a 0,07 do forro, fora da passagem livre
  for (const nx of [-4.8, -2.4, 0, 2.4, 4.8]) {
    for (let k = 0; k < 16; k++) {
      const theta = Math.PI * (k + .5) / 16
      nervuras.push([
        [nx, Y_ARCO + R_NERV * Math.sin(theta), R_NERV * Math.cos(theta)],
        [.22, .07, Math.PI * R_INT / 16 * 1.04],
        [Math.PI / 2 - theta, 0, 0],
        tom(0x3a3733, .02, .05, .03)
      ])
    }
    for (const sz of [-1, 1]) nervuras.push([[nx, Y_ARCO / 2, sz * R_NERV], [.22, Y_ARCO, .07], [0, 0, 0], tom(0x3a3733, .02, .05, .03)])
  }
  const mNervuras = instancias(caixa, nervuras, 'nervuras', false)

  // ---------- Montagem ----------
  const exterior = new THREE.Group(); exterior.name = 'exterior'
  exterior.add(mMonte, mPedras, mTroncos, mPinhos, mCopas, mRochas)
  const interior = new THREE.Group(); interior.name = 'interior'
  interior.add(mForro, mNervuras)
  const grupo = new THREE.Group(); grupo.name = 'tunel'
  grupo.add(exterior, interior)
  return grupo
}
