// Serra das Pontes · construtores do cenário (terreno, via, pilares da ponte e riacho). Só three: roda em Node nos testes.
// Tudo é construído uma vez ao entrar na rota; nada é recriado por quadro. A geometria física vem de serra-geo.mjs
// e não é alterada: aqui só há malhas, materiais e detalhes visuais.
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as G from './serra-geo.mjs'
import * as V from './serra-visual.mjs'
import {materialTerreno, projetarUV} from './serra-textura.js'
import {construirVia3D, DIM} from './via-3d.js'
import {materialObra, texturaEspuma} from './texturas-obra.js'

const cor = new T.Color()

// ---- Terreno --------------------------------------------------------------------------------------------
// Malha própria de 1 u (a grade física de 2 u continua em G.grade()); pesos de material por vértice.
export function construirTerreno(tex) {
  const {x0, x1, z0, z1} = G.MUNDO, passo = 1, nx = Math.round((x1 - x0) / passo) + 1, nz = Math.round((z1 - z0) / passo) + 1
  const h = new Float32Array(nx * nz)
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = G.alturaTerreno(x0 + i * passo, z0 + j * passo)
  const at = (i, j) => h[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))]
  const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), spl = new Float32Array(nx * nz * 4)
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = x0 + i * passo, z = z0 + j * passo, y = h[k]
    pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z
    const sx = (at(i + 1, j) - at(i - 1, j)) / (2 * passo), sz = (at(i, j + 1) - at(i, j - 1)) / (2 * passo)
    const l = G.leito(x, z, 9), w = V.pesosSolo({
      inclinacao: Math.hypot(sx, sz), y, distLeito: l.d, dNat: y - G.terrenoNatural(x, z), corrego: Math.abs(z - G.leitoCentral(x)),
      n: V.ruido(x, z), nf: V.ruidoFino(x, z)
    })
    // chão batido nos platôs
    for (const p of G.PLATOS) { const q = Math.hypot(x - p.x, z - p.z) / p.r; if (q < 1) { const k = Math.min(1, (1 - q) * 3) * (p.id === 'mina' ? .95 : .30 + .75 * V.ruidoFino(x * 1.3, z * 1.3)); w.terra += w.grama * k; w.grama *= 1 - k } }
    spl.set([w.grama, w.terra, w.rocha, w.brita], k * 4)
    col.set(V.tomSolo(x, z, y), k * 3)
  }
  // Dois índices sobre o mesmo buffer: fino (1 u) e grosso (2 u, a resolução da grade física). O perfil Leve/Equilibrado usa o grosso.
  const indice = salto => {
    const is = [], js = []
    for (let i = 0; i < nx - 1; i += salto) is.push(i); is.push(nx - 1)
    for (let j = 0; j < nz - 1; j += salto) js.push(j); js.push(nz - 1)
    const out = new Uint32Array((is.length - 1) * (js.length - 1) * 6); let o = 0
    for (let b = 0; b < js.length - 1; b++) for (let c = 0; c < is.length - 1; c++) {
      const a = js[b] * nx + is[c], d = js[b + 1] * nx + is[c], e = js[b] * nx + is[c + 1], f = js[b + 1] * nx + is[c + 1]
      out.set([a, d, e, e, d, f], o); o += 6
    }
    return new T.BufferAttribute(out, 1)
  }
  const idxFino = indice(1), idxGrosso = indice(2)
  const idx = idxFino.array
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3)); geo.setAttribute('aSplat', new T.BufferAttribute(spl, 4))
  geo.setIndex(idxFino); geo.computeVertexNormals()
  const m = new T.Mesh(geo, materialTerreno(tex)); m.receiveShadow = true; m.name = 'terreno'
  m.userData.detalheGeometrico = fino => { const alvo = fino ? idxFino : idxGrosso; if (geo.index !== alvo) geo.setIndex(alvo) }
  m.userData.indices = {fino: idxFino, grosso: idxGrosso}
  return m
}

// ---- Via: mesma densidade e perfil de land.js (dormente a cada 0,25 u, placas, juntas, trilho de aço contínuo e lastro de brita) ----------
// Pontos a cada 0,25 u ao longo do percurso 3D; a ponteS (cópia da ponte no sentido contrário) não é desenhada e o lastro não entra no tabuleiro.
export function pontosDaVia() {
  const {ds, N, P, L} = G.VIA, n = Math.round(L / DIM.passo), passo = L / n, pontos = []
  for (let j = 0; j <= n; j++) {
    const s = j * passo, a = G.amostra(s), t = G.tangente(s, 0.5), i = Math.floor(((s % L) + L) % L / ds) % N, tab = V.noTabuleiro(P[i], a[2])
    pontos.push({x: a[0], y: a[1], z: a[2], tx: t[0], ty: t[1], tz: t[2], d: s, via: P[i] !== 'ponteS', tab, lastro: !tab, dorm: j < n})
  }
  return {pontos, passo}
}
export function construirVia(tex) {
  const {pontos, passo} = pontosDaVia()
  const v = construirVia3D([{pontos, passo, lastro: true}], {tex, pedacos: 6, cada: 2})
  v.grupo.name = 'via'; v.grupo.userData.estat = v.estat
  // Perfil Leve: sem placas e talas (dormentes, trilhos e lastro continuam); Equilibrado e Alto mostram tudo.
  v.grupo.userData.detalheVia = ativo => { for (const m of v.detalhes) m.visible = !!ativo }
  return v.grupo
}

// ---- Ponte: encontros e pilares em pedra (mesmas caixas da versão anterior) -------------------------------------------
export function construirPilares() {
  const caixas = []
  for (const z of [-12.8, 12.8]) caixas.push([0, 3.0, z, 4.2, 8, 2.4])
  for (const z of [-6, 0, 6]) for (const x of [-1.5, 1.5]) caixas.push([x, 3.0, z, 0.9, 8, 0.9])
  // cordões salientes (relevo de alvenaria) nos encontros e nas colunas; ficam dentro das mesmas lajes de apoio, abaixo do tabuleiro (y < 6,1)
  for (const z of [-12.8, 12.8]) for (const y of [1.2, 3.6]) caixas.push([0, y, z, 4.34, 0.16, 2.54])
  for (const z of [-6, 0, 6]) for (const x of [-1.5, 1.5]) caixas.push([x, 4.4, z, 1.0, 0.14, 1.0])
  const geos = caixas.map(([x, y, z, w, h, d]) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); return g })
  // alvenaria de pedra com juntas, desgaste e marca de umidade na altura do espelho do riacho (V.NIVEL_AGUA)
  const m = new T.Mesh(mergeGeometries(geos), materialObra({tipo: 'alvenaria', ladrilho: 2.4, roughness: 0.93, cor: 0x9d998d, agua: {y: V.NIVEL_AGUA, faixa: 0.9}}))
  m.castShadow = true; m.receiveShadow = true; m.name = 'pilares'
  return m
}

// Bloco de pedra: icosaedro deslocado por ruído determinístico e "cortado" em planos (topo e base achatados, facetas): lembra rocha fraturada, não esfera.
// Mesma geometria, uma InstancedMesh por conjunto; a textura é a rocha triplanar de materialObra (alvenaria irregular), cor por instância.
const geoPedra = {}
export function geometriaPedra(detalhe = 1) { // detalhe 1: 80 facetas (blocos); 0: 20 facetas (seixos pequenos do riacho)
  if (geoPedra[detalhe]) return geoPedra[detalhe]
  const g = new T.IcosahedronGeometry(1, detalhe), p = g.attributes.position
  const h = (x, y, z) => { let n = Math.imul(Math.round(x * 997), 374761393) ^ Math.imul(Math.round(y * 991), 668265263) ^ Math.imul(Math.round(z * 983), 2147483647); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296 }
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const r = 0.78 + 0.34 * h(x, y, z) // mesmo vértice (mesmas coordenadas) recebe o mesmo deslocamento
    x *= r; y *= r; z *= r
    y = Math.max(-0.62, Math.min(0.5, y)) // base e topo planos (assenta no chão, face de fratura em cima)
    p.setXYZ(i, x, y, z)
  }
  g.computeVertexNormals()
  return geoPedra[detalhe] = g
}
// ---- Riacho: margens rasas e leito mais fundo (cor e transparência por profundidade), ondulação com direção de corrente (+x), reflexo discreto do céu
// (fresnel barato, sem mapa de reflexo) coerente com o horário e espuma localizada junto a obstáculos reais (colunas da ponte e seixos dentro d'água).
const CEU_HORA = {dia: [0.55, 0.7, 0.85], tarde: [0.7, 0.5, 0.38], noite: [0.04, 0.07, 0.14]}
const TOM_ESPUMA = {dia: 0.95, tarde: 0.8, noite: 0.32}
export function construirRiacho(tex) {
  const xs = [], ls = []
  for (let x = -135; x <= 140.01; x += 1.5) xs.push(x)
  for (let l = -4.5; l <= 4.51; l += 0.5) ls.push(l)
  const nl = ls.length, pos = new Float32Array(xs.length * nl * 3), col = new Float32Array(xs.length * nl * 4), uv = new Float32Array(xs.length * nl * 2), alfa = new Float32Array(xs.length * nl), idx = []
  const fundo = new T.Color(0x14506e), meio = new T.Color(0x1f7494), raso = new T.Color(0x86c4ae), areia = new T.Color(0xa8b890), c = new T.Color()
  xs.forEach((x, i) => ls.forEach((lat, j) => {
    const z = G.leitoCentral(x) + lat, depth = V.NIVEL_AGUA - G.alturaTerreno(x, z), k = i * nl + j
    const a = V.sstep(0.0, 0.1, depth) * (0.34 + 0.6 * V.sstep(0.05, 0.7, depth))
    // margem rasa (areia e verde-claro, bem translúcida) -> leito fundo (azul-petróleo mais opaco)
    c.copy(areia).lerp(raso, V.sstep(0.0, 0.22, depth)).lerp(meio, V.sstep(0.18, 0.55, depth)).lerp(fundo, V.sstep(0.5, 1.1, depth))
    pos.set([x, V.NIVEL_AGUA, z], k * 3); col.set([c.r, c.g, c.b, a], k * 4); uv.set([x / 9, lat / 5], k * 2); alfa[k] = a
  }))
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < nl - 1; j++) {
    const a = i * nl + j, b = a + 1, d = a + nl, e = d + 1
    if (alfa[a] + alfa[b] + alfa[d] + alfa[e] > 0.01) idx.push(a, b, d, b, e, d)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 4)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
  geo.setIndex(idx); geo.computeVertexNormals()
  const mat = new T.MeshStandardMaterial({vertexColors: true, map: tex.agua, transparent: true, roughness: 0.32, metalness: 0, depthWrite: false})
  const U = {uT: {value: 0}, uCeu: {value: new T.Vector3(...CEU_HORA.dia)}, uDet: {value: 1}}
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uT;\nuniform vec3 uCeu;\nuniform float uDet;')
      .replace('#include <map_fragment>', `
        // duas camadas da textura escorrendo para +x em velocidades diferentes (direção da corrente); a segunda só no Alto
        vec2 fl = vMapUv + vec2(-uT * 0.045, 0.0);
        vec4 r1 = texture2D(map, fl);
        vec4 r2 = uDet > 0.5 ? texture2D(map, vMapUv * vec2(1.9, 1.4) + vec2(-uT * 0.085, uT * 0.012)) : r1;
        diffuseColor.rgb *= (r1.rgb * 0.55 + r2.rgb * 0.45);`)
      .replace('#include <opaque_fragment>', `
        float fr = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
        outgoingLight += uCeu * fr * 0.22; // reflexo discreto do céu na hora atual (escuro à noite)
        #include <opaque_fragment>`)
  }
  mat.customProgramCacheKey = () => 'serra-riacho-v2'
  const m = new T.Mesh(geo, mat); m.renderOrder = 1; m.name = 'riacho'
  // espuma: anel achatado por obstáculo (alphaMap procedural), no nível da água
  const obst = []
  for (const z of [-6, 0, 6]) for (const x of [-1.5, 1.5]) if (Math.abs(z - G.leitoCentral(x)) < V.meiaLarguraRiacho(x, z < G.leitoCentral(x) ? -1 : 1) + 0.6) obst.push({x, z, r: 1.0})
  for (const p of V.planejarMargens().pedras) if (p.y < V.NIVEL_AGUA + 0.32 && Math.abs(p.z - G.leitoCentral(p.x)) < V.meiaLarguraRiacho(p.x, p.z < G.leitoCentral(p.x) ? -1 : 1) - 0.2) obst.push({x: p.x, z: p.z, r: Math.max(p.sx, p.sz) * 1.5})
  const espumaMat = new T.MeshBasicMaterial({color: 0xffffff, alphaMap: texturaEspuma(), transparent: true, opacity: 0.8, depthWrite: false})
  const anel = new T.PlaneGeometry(1, 1); anel.rotateX(-Math.PI / 2)
  const esp = new T.InstancedMesh(anel, espumaMat, Math.max(1, obst.length)), o = new T.Object3D()
  obst.forEach((b, i) => { o.position.set(b.x, V.NIVEL_AGUA + 0.02, b.z); o.scale.set(b.r * 2.6, 1, b.r * 2.0); o.rotation.set(0, (i * 1.3) % 3.1, 0); o.updateMatrix(); esp.setMatrixAt(i, o.matrix) })
  esp.count = obst.length; esp.instanceMatrix.needsUpdate = true; esp.renderOrder = 2; esp.name = 'espuma-riacho'; esp.frustumCulled = false
  const g = new T.Group(); g.name = 'riacho-grupo'; g.add(m, esp)
  let tAcum = 0, horaAtual = ''
  g.userData = {
    obstaculos: obst, agua: m, espuma: esp,
    detalhe: ativo => { U.uDet.value = ativo ? 1 : 0 },
    atualizar(dt, hora) {
      if (dt > 0) { tAcum = (tAcum + dt) % 1000; U.uT.value = tAcum }
      if (hora !== horaAtual) { horaAtual = hora; U.uCeu.value.set(...(CEU_HORA[hora] ?? CEU_HORA.dia)); espumaMat.color.setScalar(TOM_ESPUMA[hora] ?? 1) }
    }
  }
  return g
}
