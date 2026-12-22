// Água, margens, pedras e vegetação do Riacho seguindo o curso real (curso.mjs). Só 'three'; sem DOM nem texturas nem reflexos.
// criarRiacho(curso, { leve = false }) → { grupo, atualizar(dt), liberar(), info }
//   grupo: THREE.Group 'riacho' em coordenadas do MUNDO (não gire nem mova), com os filhos 'agua', 'margens', 'pedras', 'vegetacao'.
//   A água e as margens usam as MESMAS amostras do curso (a borda externa das margens é esq/dir, vértice a vértice com terreno.mjs) e
//   seguem sem emenda até o fim do curso, que passa da borda do chão de land.js: não há "prolongamento" separado nem troca de cor.
//   Não há espuma circular: o riacho é cruzado por pontes curtas SEM pilares na água; só a cor mais clara na beira (vértice) sugere raso.
//   Profundidade proporcional: a superfície fica a 0,4 × a largura da água abaixo do chão (3 → −1,2; 4,8 → −1,92 ... ver superficieDe).
//   Correnteza: ondas pequenas que andam ao longo do curso (fase em função do arco s), então acompanham as curvas e não parecem presas ao mundo.
//   Nada alocado por quadro: atualizar() só reescreve os buffers existentes. `leve` (tablet): 2 colunas de água, sem pedras nem plantas,
//   passo de 2 unidades, e as ondas só são recalculadas a cada 1/12 s.
//   Pedras e plantas ficam sempre DENTRO do corredor (nunca no terreno edificável) e fora da zona reta sob as pontes.
// Uso com as pontes: pontes/curta.mjs usa `superficieDe` e `topoMargemEm`.
import * as THREE from 'three'

export const AGUA = Object.freeze({ fracaoProfundidade: 0.4, topoMargem: -0.02, topoSobPonte: -1.0, amplitude: 0.03, passo: 1, passoLeve: 2, passoFora: 4, fadeFora: [20, 40], leveIntervalo: 1 / 12 })
export const superficieDe = larguraAgua => -AGUA.fracaoProfundidade * larguraAgua
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const lcg = s => { let a = (Math.imul(s | 0, 2654435761) ^ 0x51ed270b) >>> 0; return () => ((a = Math.imul(1664525, a) + 1013904223 >>> 0) / 4294967296) }
const TAU = Math.PI * 2

// Topo da margem (no limite do corredor) a `dw` da ponte: baixo debaixo dela, sobe até o chão (como topoEm de agua.js)
export const topoMargemEm = dw => AGUA.topoMargem + (AGUA.topoSobPonte - AGUA.topoMargem) * (1 - suave(1.8, 2.6, Math.abs(dw)))

function estacoes(curso, passoDentro) {
  const a = curso.amostras, out = []
  const dentroIdx = a.map((p, i) => (p.fora ? -1 : i)).filter(i => i >= 0)
  const ini = dentroIdx[0], fim = dentroIdx[dentroIdx.length - 1]
  const lerp = (p, q, t) => ({
    x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t, s: p.s + (q.s - p.s) * t, w: p.w + (q.w - p.w) * t,
    tan: [p.tan[0] + (q.tan[0] - p.tan[0]) * t, p.tan[1] + (q.tan[1] - p.tan[1]) * t],
    aguaEsq: [p.aguaEsq[0] + (q.aguaEsq[0] - p.aguaEsq[0]) * t, p.aguaEsq[1] + (q.aguaEsq[1] - p.aguaEsq[1]) * t],
    aguaDir: [p.aguaDir[0] + (q.aguaDir[0] - p.aguaDir[0]) * t, p.aguaDir[1] + (q.aguaDir[1] - p.aguaDir[1]) * t],
    esq: [p.esq[0] + (q.esq[0] - p.esq[0]) * t, p.esq[1] + (q.esq[1] - p.esq[1]) * t],
    dir: [p.dir[0] + (q.dir[0] - p.dir[0]) * t, p.dir[1] + (q.dir[1] - p.dir[1]) * t], ponte: t < 0.5 ? p.ponte : q.ponte, fora: p.fora && q.fora
  })
  for (let i = 0; i < a.length - 1; i++) {
    const p = a[i], q = a[i + 1], perto = i >= ini - 8 && i < fim + 8 // perto da mesa: passo fino também nas pontas
    const passo = perto ? passoDentro : AGUA.passoFora, n = Math.max(1, Math.ceil((q.s - p.s) / passo - 1e-9))
    for (let k = 0; k < n; k++) out.push(k ? lerp(p, q, k / n) : { ...p })
  }
  out.push({ ...a[a.length - 1] })
  // distância (em arco) até a mesa, para esmaecer as ondas no fim
  const sDentro = a.filter(p => !p.fora).map(p => p.s), s0 = sDentro[0], s1 = sDentro[sDentro.length - 1]
  for (const e of out) e.distFora = e.s < s0 ? s0 - e.s : e.s > s1 ? e.s - s1 : 0
  return out
}

export function criarRiacho(curso, { leve = false } = {}) {
  if (!curso || !curso.ok || !Array.isArray(curso.amostras)) throw new TypeError('curso inválido: use o resultado ok de criarCurso')
  const SUP = superficieDe(curso.larguraAgua), est = estacoes(curso, leve ? AGUA.passoLeve : AGUA.passo), N = est.length
  const grupo = new THREE.Group(); grupo.name = 'riacho'
  const proprios = [] // geometrias, materiais e instâncias a descartar
  const material = (cor, extra = {}) => { const m = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.8, metalness: 0, ...extra }); proprios.push(m); return m }

  // ---------- água: M colunas de vértices entre aguaEsq e aguaDir ----------
  const M = leve ? 2 : 6, nv = N * (M + 1), pos = new Float32Array(nv * 3), cor = new Float32Array(nv * 3), idx = []
  const fase = new Float32Array(nv), lat = new Float32Array(nv), fade = new Float32Array(nv), arco = new Float32Array(nv)
  for (let i = 0; i < N; i++) for (let j = 0; j <= M; j++) {
    const n = i * (M + 1) + j, t = j / M, e = est[i]
    pos[n * 3] = e.aguaEsq[0] + (e.aguaDir[0] - e.aguaEsq[0]) * t; pos[n * 3 + 1] = SUP; pos[n * 3 + 2] = e.aguaEsq[1] + (e.aguaDir[1] - e.aguaEsq[1]) * t
    lat[n] = t * 2 - 1; arco[n] = e.s; fade[n] = 1 - suave(AGUA.fadeFora[0], AGUA.fadeFora[1], e.distFora); fase[n] = lat[n] * 1.7
    if (i < N - 1 && j < M) { const a = n, b = n + M + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) } // normal para cima (conferido nos testes)
  }
  const geoAgua = new THREE.BufferGeometry()
  const atrPos = new THREE.BufferAttribute(pos, 3), atrCor = new THREE.BufferAttribute(cor, 3)
  atrPos.setUsage(THREE.DynamicDrawUsage); atrCor.setUsage(THREE.DynamicDrawUsage)
  geoAgua.setAttribute('position', atrPos); geoAgua.setAttribute('color', atrCor); geoAgua.setIndex(idx); proprios.push(geoAgua)
  const agua = new THREE.Mesh(geoAgua, material(0xffffff, { vertexColors: true, flatShading: true, roughness: 0.35, metalness: 0.05 }))
  agua.name = 'agua'; agua.receiveShadow = true
  // cores: fundo mais escuro no meio (mais fundo), mais claro na beira (raso), crista nas ondas — função contínua, sem emendas
  const fundo = new THREE.Color(0x2c7a97), raso = new THREE.Color(0x4fa0b8), crista = new THREE.Color(0x86c8d8), tmp = new THREE.Color()
  const amp = AGUA.amplitude * (curso.larguraAgua / 3)
  function ondas(t) {
    const p1 = (t * 1.1) % TAU, p2 = (t * 0.7) % TAU
    for (let n = 0; n < nv; n++) {
      const s = arco[n], u = lat[n], profundidade = 1 - u * u
      const h = (0.6 * Math.sin(1.5 * s - p1 + fase[n]) + 0.4 * Math.sin(2.9 * s - p2 - 0.8 * fase[n])) * (0.35 + 0.65 * profundidade)
      pos[n * 3 + 1] = SUP + amp * h * fade[n]
      tmp.copy(raso).lerp(fundo, 0.25 + 0.75 * profundidade).lerp(crista, Math.min(1, Math.max(0, 0.18 + 0.32 * h)) * fade[n])
      cor[n * 3] = tmp.r; cor[n * 3 + 1] = tmp.g; cor[n * 3 + 2] = tmp.b
    }
    atrPos.needsUpdate = true; atrCor.needsUpdate = true
  }

  // ---------- margens: da beira da água (fundo) ao limite do corredor ----------
  const COLS = [-0.25, 0, 0.35, 0.7, 1], mv = [], mc = [], mi = [], lama = new THREE.Color(0x66563f), terra = new THREE.Color(0x799143), cc = new THREE.Color()
  const rr = lcg(curso.semente * 7919 + 13)
  for (const lado of ['aguaEsq', 'aguaDir']) {
    const ext = lado === 'aguaEsq' ? 'esq' : 'dir', base = mv.length / 3
    for (let i = 0; i < N; i++) {
      const e = est[i], dw = e.ponte >= 0 ? e.w - curso.pontes[e.ponte].w : 99, topo = Math.min(AGUA.topoMargem, topoMargemEm(dw))
      COLS.forEach((u, k) => {
        const px = u < 0 ? e[lado][0] + (e.x - e[lado][0]) * (-u) * 2 : e[lado][0] + (e[ext][0] - e[lado][0]) * u
        const pz = u < 0 ? e[lado][1] + (e.z - e[lado][1]) * (-u) * 2 : e[lado][1] + (e[ext][1] - e[lado][1]) * u
        let y = u < 0 ? SUP - 0.25 : SUP + (topo - SUP) * Math.pow(u, 0.7)
        if (k > 0 && k < COLS.length - 1) y += (rr() - 0.5) * 0.04 // relevo irregular, sempre abaixo do topo
        mv.push(px, Math.min(y, topo), pz)
        cc.copy(lama).lerp(terra, Math.min(1, Math.max(0, (u - 0.1) / 0.6))); mc.push(cc.r, cc.g, cc.b)
      })
    }
    const w = COLS.length
    for (let i = 0; i < N - 1; i++) for (let k = 0; k < w - 1; k++) {
      const a = base / 1 + i * w + k, b = a + w, c = a + 1, d = b + 1
      if (lado === 'aguaEsq') mi.push(a, c, b, c, d, b); else mi.push(a, b, c, c, b, d) // faces para cima (conferido nos testes)
    }
  }
  const geoM = new THREE.BufferGeometry()
  geoM.setAttribute('position', new THREE.Float32BufferAttribute(mv, 3)); geoM.setAttribute('color', new THREE.Float32BufferAttribute(mc, 3)); geoM.setIndex(mi)
  geoM.computeVertexNormals(); proprios.push(geoM)
  const margens = new THREE.Mesh(geoM, material(0xffffff, { vertexColors: true, flatShading: true }))
  margens.name = 'margens'; margens.receiveShadow = true

  grupo.add(agua, margens)
  let pedrasN = 0, plantasN = 0
  if (!leve) {
    // ---------- pedras e plantas: só dentro do corredor, só na mesa e longe da zona reta das pontes ----------
    const o = new THREE.Object3D(), c = new THREE.Color()
    const candidatos = est.filter(e => !e.fora && e.distFora === 0 && (e.ponte < 0))
    const dentroMesa = candidatos.filter(e => !curso.pontes.some(p => Math.abs(e.w - p.w) < 3.4))
    const lote = (nome, geo, mat, lista) => {
      const m = new THREE.InstancedMesh(geo, mat, lista.length)
      lista.forEach(({ x, y, z, sx, sy, sz, ry, cor: hex }, i) => { o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(0, ry, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(hex)) })
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingBox(); m.computeBoundingSphere(); m.name = nome
      m.castShadow = true; m.receiveShadow = true; proprios.push(geo, m); return m
    }
    const normalDe = e => [-e.tan[1], e.tan[0]]
    const pedras = [], plantas = []
    const ra = lcg(curso.semente * 104729 + 7)
    const quantasPedras = Math.min(90, Math.round(dentroMesa.length * 0.3)), quantasPlantas = Math.min(160, Math.round(dentroMesa.length * 0.6))
    for (let n = 0; n < quantasPedras && dentroMesa.length; n++) {
      const e = dentroMesa[Math.floor(ra() * dentroMesa.length)], nm = normalDe(e), r = 0.08 + ra() * 0.16, naAgua = ra() < 0.45
      const off = naAgua ? (ra() * 2 - 1) * (curso.meiaAgua - r - 0.05) : (ra() < 0.5 ? -1 : 1) * (curso.meiaAgua + 0.1 + ra() * (curso.larguraMargem - 0.35 - r))
      const x = e.x + nm[0] * off, z = e.z + nm[1] * off
      const y = naAgua ? SUP + r * 0.15 : SUP + (AGUA.topoMargem - SUP) * Math.pow(Math.min(1, (Math.abs(off) - curso.meiaAgua) / curso.larguraMargem), 0.7) + r * 0.2
      const g = 0.42 + ra() * 0.2
      pedras.push({ x, y, z, sx: r * (1 + ra() * 0.5), sy: r * 0.65, sz: r * (1 + ra() * 0.5), ry: ra() * TAU, cor: new THREE.Color(g, g * 0.98, g * 0.94).getHex() })
    }
    for (let n = 0; n < quantasPlantas && dentroMesa.length; n++) {
      const e = dentroMesa[Math.floor(ra() * dentroMesa.length)], nm = normalDe(e), h = 0.18 + ra() * 0.25, rad = 0.05 + ra() * 0.05
      const off = (ra() < 0.5 ? -1 : 1) * (curso.meiaAgua + 0.15 + ra() * Math.max(0.05, curso.larguraMargem - 0.4))
      const x = e.x + nm[0] * off, z = e.z + nm[1] * off
      const y = SUP + (AGUA.topoMargem - SUP) * Math.pow(Math.min(1, (Math.abs(off) - curso.meiaAgua) / curso.larguraMargem), 0.7)
      plantas.push({ x, y: y + h / 2, z, sx: rad, sy: h, sz: rad, ry: ra() * TAU, cor: new THREE.Color().setHSL(0.24 + ra() * 0.05, 0.45, 0.28 + ra() * 0.1).getHex() })
    }
    if (pedras.length) { const m = lote('pedras', new THREE.DodecahedronGeometry(1, 0), material(0xffffff, { flatShading: true }), pedras); grupo.add(m); pedrasN = pedras.length }
    if (plantas.length) { const m = lote('vegetacao', new THREE.ConeGeometry(1, 1, 5), material(0xffffff, { flatShading: true }), plantas); grupo.add(m); plantasN = plantas.length }
  }

  ondas(0)
  let tempo = 0, desde = 0, liberado = false
  const triangulos = idx.length / 3 + mi.length / 3
  return {
    grupo,
    atualizar(dt) {
      if (liberado || !(dt > 0)) return
      tempo += dt
      if (leve) { desde += dt; if (desde < AGUA.leveIntervalo) return; desde = 0 }
      ondas(tempo)
    },
    liberar() {
      if (liberado) return
      liberado = true
      for (const r of proprios) r.dispose()
      grupo.removeFromParent(); grupo.clear()
    },
    info: { leve, estacoes: N, colunasDeAgua: M + 1, vertices: nv + mv.length / 3, triangulos, pedras: pedrasN, plantas: plantasN, superficie: SUP }
  }
}
