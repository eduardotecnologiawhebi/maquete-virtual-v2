// Rio para a cena da ponte: água com ondulações, margens irregulares, espuma, pedras e vegetação.
// Só 'three'; sem DOM, sem texturas, sem reflexos em tempo real. Nada é alocado a cada quadro:
// atualizar() só reescreve buffers e matrizes que já existem.
//
// Faixa X ±6 (o rio corre ao longo de Z, a ponte o cruza em X), Z ±40, superfície da água em Y −2,5.
// As margens sobem até Y −0,02 em X ±6 (nunca passam de Y 0), onde a terra do cenário (topo em Y 0) continua.
// Sob a ponte (|Z| < 2,6) a margem fica reta e baixa (topo em Y −1), para não entrar no tabuleiro nem nos pilares
// da ponte (X ±3,9). Pedras, vegetação e espuma não entram em |Z| < 2,3 fora das espumas dos pilares.
// Grupos filhos: 'agua', 'margens', 'espuma', 'pedras', 'vegetacao'.
import * as THREE from 'three'

export const RIO = Object.freeze({
  meiaLargura: 6, meiaLength: 40, superficie: -2.5, amplitude: 0.035, topoMargem: -0.02,
  livreSobPonte: 2.6, // |Z| abaixo disto: margem reta e baixa, sem pedras nem plantas
  pilares: Object.freeze([[-3.9, -1], [-3.9, 1], [3.9, -1], [3.9, 1]]) // colunas da ponte (X, Z), raio 0,3
})
const Z = RIO.meiaLength, XM = RIO.meiaLargura, SUP = RIO.superficie
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
// mantém o objeto dentro da faixa X ±6, com `folga` de meia largura
const lim = (x, folga) => Math.sign(x) * Math.min(Math.abs(x), XM - folga)
const semente = s => () => ((s = Math.imul(1664525, s) + 1013904223 >>> 0) / 4294967296)

// Posição da borda da água em cada margem (X > 0 para sign 1, X < 0 para −1): irregular, reta sob a ponte.
export function bordaX(z, sign) {
  const irregular = 0.42 * Math.sin(0.7 * z + sign * 1.3) + 0.22 * Math.sin(1.9 * z + sign * 0.4) + 0.12 * Math.sin(4.3 * z + 2 * sign)
  return 5 + irregular * suave(RIO.livreSobPonte, 4.2, Math.abs(z))
}
// Topo da margem em X = ±6 em cada Z: alto (−0,02) fora da ponte e baixo (−1) debaixo dela.
export const topoEm = z => RIO.topoMargem - 0.98 * (1 - suave(1.8, RIO.livreSobPonte, Math.abs(z)))
// Altura da margem para um ponto (x, z) entre a borda e X = ±6.
export function alturaMargem(x, z, sign) {
  const e = bordaX(z, sign), u = Math.min(1, Math.max(0, (Math.abs(x) - e) / (XM - e)))
  return -2.52 + (topoEm(z) + 2.52) * Math.pow(u, 0.7)
}

const material = (cor, extra = {}) => new THREE.MeshStandardMaterial({ color: cor, roughness: 0.8, metalness: 0, ...extra })
const _o = new THREE.Object3D() // reaproveitado em atualizar()

function instancias(geo, mat, lista, nome) {
  const m = new THREE.InstancedMesh(geo, mat, lista.length)
  const c = new THREE.Color()
  lista.forEach(({ x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0, cor }, i) => {
    _o.position.set(x, y, z); _o.scale.set(sx, sy, sz); _o.rotation.set(rx, ry, rz); _o.updateMatrix()
    m.setMatrixAt(i, _o.matrix); m.setColorAt(i, c.set(cor))
  })
  m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true
  m.computeBoundingBox(); m.computeBoundingSphere(); m.name = nome
  return m
}

export function criarRio() {
  const al = semente(2026)
  const grupo = new THREE.Group(); grupo.name = 'rio'

  // ---------- Água: grade com ondas e cor por vértice, atualizadas no lugar ----------
  const NX = 24, NZ = 160, nv = (NX + 1) * (NZ + 1)
  const pos = new Float32Array(nv * 3), cor = new Float32Array(nv * 3), idx = []
  const gx = new Float32Array(nv), gz = new Float32Array(nv), gRaso = new Float32Array(nv) // gRaso: 1 junto à margem (rasa), 0 no leito fundo
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const n = j * (NX + 1) + i, x = -XM + 2 * XM * i / NX, z = -Z + 2 * Z * j / NZ
    gx[n] = x; gz[n] = z; pos.set([x, SUP, z], n * 3)
    gRaso[n] = 1 - suave(0.3, 2.4, bordaX(z, Math.sign(x) || 1) - Math.abs(x)) // distância à borda: perto = rasa, longe = fundo
    if (i < NX && j < NZ) idx.push(n, n + NX + 1, n + 1, n + 1, n + NX + 1, n + NX + 2)
  }
  const geoAgua = new THREE.BufferGeometry()
  const atrPos = new THREE.BufferAttribute(pos, 3), atrCor = new THREE.BufferAttribute(cor, 3)
  atrPos.setUsage(THREE.DynamicDrawUsage); atrCor.setUsage(THREE.DynamicDrawUsage)
  geoAgua.setAttribute('position', atrPos); geoAgua.setAttribute('color', atrCor); geoAgua.setIndex(idx)
  const agua = new THREE.Mesh(geoAgua, material(0xffffff, { vertexColors: true, flatShading: true, roughness: 0.35, metalness: 0.05 }))
  agua.name = 'agua'; agua.receiveShadow = true
  const fundo0 = new THREE.Color(0x1f6f8f), crista0 = new THREE.Color(0x7fc4d4), raso0 = new THREE.Color(0x7fbcb0), fundo = fundo0.clone(), crista = crista0.clone(), raso = raso0.clone(), tmp = new THREE.Color()
  const TAU = Math.PI * 2
  function ondas(t) {
    // fases reduzidas a [0, 2π): o resultado é periódico, então fica estável mesmo com t enorme
    const p1 = (t * 1.3) % TAU, p2 = (t * 0.9) % TAU, p3 = (t * 2.1) % TAU
    for (let n = 0; n < nv; n++) {
      const x = gx[n], z = gz[n]
      const h = 0.45 * Math.sin(0.8 * z + 0.9 * x - p1) + 0.35 * Math.sin(1.7 * z - 0.6 * x - p2) + 0.2 * Math.sin(3.1 * x + 2.3 * z + p3)
      pos[n * 3 + 1] = SUP + RIO.amplitude * h
      // leito fundo no centro e margem rasa e clara junto à borda; fios de correnteza (alongados em Z, deslizando para +Z) nas cristas
      const fio = 0.12 * Math.sin(5.2 * x + 0.5 * Math.sin(0.35 * z - p1)) * Math.cos(0.45 * z - 2.2 * t)
      tmp.copy(fundo).lerp(raso, gRaso[n] * 0.85).lerp(crista, Math.min(1, Math.max(0, 0.5 + 0.5 * (h + fio)) * (0.55 + 0.45 * gRaso[n]) * 0.9))
      cor[n * 3] = tmp.r; cor[n * 3 + 1] = tmp.g; cor[n * 3 + 2] = tmp.b
    }
    atrPos.needsUpdate = true; atrCor.needsUpdate = true
  }

  // ---------- Margens ----------
  const mv = [], mc = [], mi = []
  const COLS = [-0.45, 0, 0.3, 0.6, 1]
  const lama = new THREE.Color(0x66563f), terra = new THREE.Color(0x799143), cc = new THREE.Color()
  for (const sign of [-1, 1]) {
    const base = mv.length / 3
    for (let j = 0; j <= NZ; j++) {
      const z = -Z + 2 * Z * j / NZ, e = bordaX(z, sign)
      COLS.forEach((u, k) => {
        const x = sign * (u < 0 ? e + u : e + (XM - e) * u)
        let y = u < 0 ? -2.75 : alturaMargem(x, z, sign)
        if (k > 0 && k < COLS.length - 1) y += (al() - 0.5) * 0.06 // relevo irregular
        mv.push(x, Math.min(y, RIO.topoMargem), z)
        cc.copy(lama).lerp(terra, Math.min(1, Math.max(0, (u - 0.1) / 0.6)))
        if (u >= 0 && u < 0.35) cc.multiplyScalar(0.72 + 0.28 * (u / 0.35)) // barro molhado junto à linha d'água
        mc.push(cc.r, cc.g, cc.b)
      })
    }
    const w = COLS.length
    for (let j = 0; j < NZ; j++) for (let k = 0; k < w - 1; k++) {
      const a = base / 1 + j * w + k, b = a + w, c = a + 1, d = b + 1
      if (sign > 0) mi.push(a, c, b, c, d, b); else mi.push(a, b, c, c, b, d)
    }
  }
  const geoM = new THREE.BufferGeometry()
  geoM.setAttribute('position', new THREE.Float32BufferAttribute(mv, 3)); geoM.setAttribute('color', new THREE.Float32BufferAttribute(mc, 3)); geoM.setIndex(mi)
  geoM.computeVertexNormals()
  const margens = new THREE.Mesh(geoM, material(0xffffff, { vertexColors: true, flatShading: true }))
  margens.name = 'margens'; margens.receiveShadow = true

  // ---------- Pedras ----------
  const lPedras = []
  const livreDaPonte = z => Math.abs(z) >= 2.3 + 0.6
  for (let n = 0; n < 70; n++) {
    const sign = n % 2 ? 1 : -1, z = (al() * 2 - 1) * (Z - 1)
    if (!livreDaPonte(z)) continue
    const e = bordaX(z, sign), noAgua = al() < 0.4
    const r = 0.12 + al() * 0.28, sx = r * (1 + al() * 0.5), sz = r * (1 + al() * 0.5)
    const x = lim(sign * (noAgua ? e - 0.15 - al() * 0.5 : e + 0.05 + al() * 0.7), Math.max(sx, sz) * 1.45 + 0.02)
    const y = noAgua ? SUP + r * 0.15 : alturaMargem(x, z, sign) + r * 0.2
    const g = 0.42 + al() * 0.2
    lPedras.push({ x, y, z, sx, sy: r * 0.65, sz, ry: al() * 6.28, cor: new THREE.Color(g, g * 0.98, g * 0.94) })
  }
  const pedras = instancias(new THREE.DodecahedronGeometry(1, 0), material(0xffffff, { flatShading: true }), lPedras, 'pedras')
  pedras.castShadow = true; pedras.receiveShadow = true

  // ---------- Espuma: manchas na borda e anéis em volta das colunas dos pilares ----------
  const plano = new THREE.CircleGeometry(1, 10); plano.rotateX(-Math.PI / 2)
  const anel = new THREE.RingGeometry(0.4, 0.68, 20); anel.rotateX(-Math.PI / 2)
  const manchas = []
  for (let n = 0; n < 150; n++) {
    const sign = n % 2 ? 1 : -1, z = (al() * 2 - 1) * (Z - 0.5)
    if (Math.abs(z) < 2.3) continue
    const x = sign * (bordaX(z, sign) - 0.02 - al() * 0.35)
    manchas.push({ x, y: SUP + 0.012, z, base: 0.1 + al() * 0.16, fase: al() * TAU, deriva: 0.03 + al() * 0.06 })
  }
  const espumaMat = material(0xf2f8fa, { roughness: 0.9, emissive: 0x9ab4bb, emissiveIntensity: 0.25 })
  const espumaBorda = instancias(plano, espumaMat, manchas.map(m => ({ x: m.x, y: m.y, z: m.z, sx: m.base, sy: 1, sz: m.base * 1.6, cor: 0xffffff })), 'espuma-borda')
  const aneis = instancias(anel, espumaMat, RIO.pilares.map(([x, z]) => ({ x, y: SUP + 0.014, z, sx: 1, sy: 1, sz: 1, cor: 0xffffff })), 'espuma-pilares')
  // espuma localizada junto às pedras que estão dentro d'água (obstáculos reais): um anel achatado por pedra, do tamanho dela
  const dentro = lPedras.filter(p => p.y < SUP + 0.3)
  const espumaPedras = instancias(anel, espumaMat, dentro.map(p => ({ x: p.x, y: SUP + 0.016, z: p.z, sx: Math.max(p.sx, p.sz) * 2.1, sy: 1, sz: Math.max(p.sx, p.sz) * 2.1, cor: 0xffffff })), 'espuma-pedras')
  const espuma = new THREE.Group(); espuma.name = 'espuma'; espuma.add(espumaBorda, aneis, espumaPedras)
  function animarEspuma(t) {
    const p = (t * 1.4) % TAU
    for (let i = 0; i < manchas.length; i++) {
      const m = manchas[i], s = 0.82 + 0.28 * Math.sin(p + m.fase)
      _o.position.set(m.x, m.y, m.z + m.deriva * Math.sin(p * 0.7 + m.fase)); _o.scale.set(m.base * s, 1, m.base * 1.6 * s); _o.rotation.set(0, 0, 0); _o.updateMatrix()
      espumaBorda.setMatrixAt(i, _o.matrix)
    }
    for (let i = 0; i < RIO.pilares.length; i++) {
      const s = 1 + 0.12 * Math.sin(p + i), [x, z] = RIO.pilares[i]
      _o.position.set(x, SUP + 0.014, z); _o.scale.set(s, 1, s); _o.rotation.set(0, 0, 0); _o.updateMatrix()
      aneis.setMatrixAt(i, _o.matrix)
    }
    espumaBorda.instanceMatrix.needsUpdate = true; aneis.instanceMatrix.needsUpdate = true
  }

  // ---------- Vegetação: juncos junto d'água, arbustos e tufos na margem ----------
  const juncos = [], arbustos = [], tufos = []
  const verdes = [0x4d7a35, 0x5f8a3c, 0x3d6a30, 0x6b8f3a]
  for (let n = 0; n < 260; n++) {
    const sign = n % 2 ? 1 : -1, z = (al() * 2 - 1) * (Z - 1)
    if (!livreDaPonte(z)) continue
    const e = bordaX(z, sign), x = lim(sign * (e + 0.02 + al() * 0.45), 0.32), h = 0.35 + al() * 0.55
    juncos.push({ x, y: alturaMargem(x, z, sign) + h / 2 - 0.03, z, sx: 0.035 + al() * 0.03, sy: h, sz: 0.035, rz: (al() - 0.5) * 0.25, rx: (al() - 0.5) * 0.25, cor: verdes[n % 4] })
  }
  for (let n = 0; n < 60; n++) {
    const sign = n % 2 ? 1 : -1, z = (al() * 2 - 1) * (Z - 1)
    if (!livreDaPonte(z)) continue
    const e = bordaX(z, sign), r = 0.2 + al() * 0.22, x = lim(sign * (e + 0.5 + al() * (XM - e - 0.9)), r * 1.8 + 0.02)
    arbustos.push({ x, y: alturaMargem(x, z, sign) + r * 0.45, z, sx: r * 1.2, sy: r * 0.8, sz: r, ry: al() * 6.28, cor: verdes[(n >> 1) % 4] })
    for (let k = 0; k < 3; k++) {
      const tx = lim(x + (al() - 0.5) * 0.7 * sign, 0.25), tz = z + (al() - 0.5) * 0.7
      if (Math.abs(tz) < 2.3) continue
      tufos.push({ x: tx, y: alturaMargem(tx, tz, sign) + 0.06, z: tz, sx: 0.07, sy: 0.16 + al() * 0.12, sz: 0.07, ry: al() * 3, cor: verdes[k] })
    }
  }
  const vMat = material(0xffffff, { flatShading: true })
  const veg = new THREE.Group(); veg.name = 'vegetacao'
  const mJuncos = instancias(new THREE.ConeGeometry(1, 1, 4), vMat, juncos, 'juncos')
  const mArbustos = instancias(new THREE.DodecahedronGeometry(1, 0), vMat, arbustos, 'arbustos')
  const mTufos = instancias(new THREE.ConeGeometry(1, 1, 5), vMat, tufos, 'tufos')
  for (const m of [mArbustos]) { m.castShadow = true; m.receiveShadow = true }
  veg.add(mJuncos, mArbustos, mTufos)

  grupo.add(agua, margens, espuma, pedras, veg)
  let ultimo = NaN
  // Horário: à noite a água fica mais escura e a espuma menos clara, sem brilho próprio (nada de água neon)
  const TONS = { dia: 1, tarde: 0.88, noite: 0.5 }
  let horaAtual = 'dia'
  function definirHora(h) {
    if (h === horaAtual) return
    horaAtual = h
    const k = TONS[h] ?? 1
    fundo.copy(fundo0).multiplyScalar(k); crista.copy(crista0).multiplyScalar(k); raso.copy(raso0).multiplyScalar(k)
    espumaMat.emissiveIntensity = 0.25 * k; espumaMat.color.setScalar(0.55 + 0.45 * k); ultimo = NaN
  }
  function atualizar(segundos) {
    const t = Number.isFinite(segundos) ? segundos : 0
    if (t === ultimo) return
    ultimo = t
    ondas(t); animarEspuma(t)
  }
  atualizar(0)
  return { grupo, atualizar, definirHora }
}
