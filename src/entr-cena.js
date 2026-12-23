// Grande Entroncamento · cenário 3D: relevo, água, vias, viadutos, túnel, estações, passarela, depósito, pátio e cidades.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as G from './entr-geo.mjs'
import { criar, instanciar, medidas } from './acervo.js'
import { canvas, logo, train, rng } from './models.js'
import { texturas, materialTerreno } from './serra-textura.js'
import { materialObra } from './texturas-obra.js'
import { construirVia3D, DIM } from './via-3d.js'
import { criarPassagem } from './passagem.js'
import { montanhas } from './montanhas.js'
import { comNeve } from './neve.js'
import { repetida } from './solo.js'
import { criarSinal } from './sinal.js'
import { prepararDesvio, construirDesvios, lastroRamal } from './entr-desvio.js'
import { ROTUNDA } from './entr-sim.mjs'

const PI = Math.PI
const caixa = (w, h, d, x, y, z, ry = 0, rz = 0) => { const g = new T.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); return g }
const malha = (gs, mat, nome, sombra = true) => { const m = new T.Mesh(gs.length > 1 ? mergeGeometries(gs) : gs[0], mat); m.name = nome; m.castShadow = sombra; m.receiveShadow = true; return m }
const cor = (c, r = .85, m = 0) => comNeve(new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, envMapIntensity: .7 }))

// Construções: [modelo, x, z, giro, pintura1, pintura2, y]. Conferidas contra vias e entre si em tests/entroncamento.test.js.
const FILA = (lista, z, giro) => lista.map(([id, x, c1, c2]) => [id, x, z, giro, c1, c2])
export const LUGARES = Object.freeze([
  ['estacao', 0, 26.2, 0],
  // cidade ao sul da Central
  ...FILA([['hospital', -33], ['predio', -25], ['moderna', -18.5], ['matriz', -10.5], ['predio', -3.6, 0xc9b79a, 0x31506b], ['posto', 4.6], ['moderna', 12.6, 0xe5d3b0, 0x7a3b2e], ['predio', 19.8, 0xdfe4e6, 0x2f6a5c], ['barroca', 27], ['casa', 33.6, 0xe9c57a, 0xffffff], ['casa', 38.6, 0x9fc0b4, 0xffffff]], 53.4, PI),
  ...FILA([['casa', -40, 0xc9785a, 0xf3ead8], ['casa', 44.4, 0xe8e2d0, 0x7a8f9a]], 51.4, PI),
  ...FILA([['casa', -44.6, 0xf0ead8, 0x4a7a9a], ['casa', -39.8, 0xe9c57a, 0xffffff], ['casa', -35, 0x9fc0b4, 0xffffff], ['casa', -30.2, 0xc9785a, 0xf3ead8], ['casa', -25.4, 0xe8e2d0, 0x7a8f9a], ['casa', -20.4, 0xd9a5a0, 0xffffff], ['casa', -10.6, 0xe9c57a, 0x3f6a58], ['casa', -5.6, 0xf0ead8, 0x8a3b2e], ['casa', 1.4, 0x9db3c9, 0xffffff], ['casa', 6.4, 0xc9785a, 0xf3ead8], ['casa', 11.4, 0xe8e2d0, 0x4a7a9a], ['casa', 39.6, 0xe9c57a, 0xffffff], ['casa', 44.6, 0x9fc0b4, 0xffffff]], 43.9, 0),
  ...FILA([['casa', -29, 0xe9c57a, 0xffffff], ['casa', -14.6, 0x9db3c9, 0xffffff], ['casa', .9, 0xc9785a, 0xf3ead8], ['casa', 15.8, 0xf0ead8, 0x4a7a9a], ['caixa', 23.6]], 58.4, PI),
  ['gente', -14, 49.8, 2], ['gente', 1, 49.7, 1], ['gente', 16, 49.8, 0], ['gente', -29, 49.6, 1.4],
  ...[-42, -30, -18, -6, 6, 18, 30, 42].map((x, i) => ['poste', x, i % 2 ? 49.3 : 45.5, 0]),
  // vila e agroindústria no miolo leste
  ['silo', 47, 13, PI * .5], ['metalico', 47.6, 18.4, PI * .5], ['metalico', 43.2, 20.6, 0], ['cimenteiro', 37.4, 9.6, 0], ['armazem', 34, 20.4, PI], ['cerca', 24, 23.6, 0], ['cerca', 21.3, 23.6, 0],
  ['casa', 17.4, 10.5, PI * .5, 0xf0ead8, 0x4a7a9a], ['casa', 17.2, 15.4, PI * .5, 0xe9c57a, 0xffffff], ['casa', 22.6, 10.8, -PI * .5, 0xc9785a, 0xf3ead8], ['casa', 22.4, 16.2, -PI * .5, 0x9fc0b4, 0xffffff], ['gente', 20, 13, 1], ['poste', 20, 9.6, 0], ['poste', 20, 17.8, 0], ['caixa', 28.4, 15.2, 0], ['subestacao', 52.6, 2.4, 0],
  // morro do laço e estação do alto
  ['mineradora', -2, 4.6, 0], ['rural', -20, -25.4, 0],
  // depósito
  ['combustivel', -17.6, 20.4, PI * .28], ['caixa', -14.2, 17.4, 0],
  // Vale Verde
  ['rural', -4, -40.4, 0, 0xdfe6d8, 0x3f6a58], ['casa', -13, -43.2, 0, 0xe9c57a, 0xffffff], ['casa', 8, -43.4, 0, 0xf0ead8, 0x4a7a9a], ['poste', -9.4, -40.2, 0], ['gente', 1.6, -40.6, 1],
  // pátio leste
  ['armazem', 79.2, -24, -PI / 2], ['armazem', 79.2, -13, -PI / 2], ['armazem', 79.2, -2, -PI / 2], ['combustivel', 77.6, 9, PI / 2], ['subestacao', 78, 15.6, 0],
  ['outdoor', -32, 28.2, 0], ['outdoor', 30, -39.4, 0], ['outdoor', -65.6, -8, PI / 2], ['outdoor', 34, 42.4, PI], ['outdoor', -8, -9.2, 0]
])
const DE_FORA = ['cancela', 'braco', 'coqueiro', 'pinheiro', 'araucaria', 'arvore', 'arvore2', 'ipe', 'arbusto', 'flor', 'capim', 'pedra', 'pedra2']
export const MODELOS = [...new Set([...LUGARES.map(l => l[0]), ...DE_FORA])]
export const RUA = Object.freeze({ z: 47.4, x0: -47, x1: 50, meia: 1.35 })
export const PASSAGENS = Object.freeze([{ x: 17, z: -34.7, vias: [-36, -33.4], giro: 0 }, { x: -60.7, z: 4, vias: [-1.3, 1.3], giro: PI / 2 }])

function relevo(tex) {
  const { x0, x1, z0, z1 } = G.MUNDO, p = 1, nx = Math.round((x1 - x0) / p) + 1, nz = Math.round((z1 - z0) / p) + 1, h = new Float32Array(nx * nz)
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = G.altura(x0 + i * p, z0 + j * p)
  const at = (i, j) => h[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))], pos = new Float32Array(nx * nz * 3), col = pos.slice(), spl = new Float32Array(nx * nz * 4)
  const t = G.TRECHOS[G.TUNEL.trecho], bocas = [G.TUNEL.de, G.TUNEL.ate].map((s, i) => [G.ponto(t, s), G.rumo(t, s), i ? -1 : 1])
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = x0 + i * p, z = z0 + j * p, y = h[k]
    pos.set([x, y, z], k * 3)
    const inc = Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / (2 * p), v = G.viaPerto(x, z, 6, 1), n = G.ruido(x * .16, z * .16), nf = G.ruido(x * .9, z * .9), m = G.margem(x, z)
    let rocha = G.suave(.62, 1.15, inc) * (.8 + .4 * nf), terra = v ? 1 - G.suave(1.3, 2.6 + 1.3 * n, v.d) : 0, brita = G.suave(1.1, -.3, m)
    terra = Math.max(terra, G.suave(.70, .86, n) * .5)
    const d = Math.hypot(x - G.GIRADOR.x, z - G.GIRADOR.z); if (d < 14) terra = Math.max(terra, .85 * G.suave(14, 9, d) * (.6 + .5 * nf))
    if (x > 64.5 && x < 84 && z < 22 && z > -36) { brita = Math.max(brita, .55 * nf + .25); terra = Math.max(terra, .7) }
    rocha = Math.min(1, rocha); brita = Math.min(brita, 1 - rocha); terra = Math.min(terra, 1 - rocha - brita)
    spl.set([Math.max(0, 1 - rocha - brita - terra), terra, rocha, brita], k * 4)
    const q = .86 + .26 * n; col.set([q * (1 + .08 * nf), q, q * .93], k * 3)
  }
  // A parede vertical das bocas do túnel fica com a pedra do portal: tira do relevo as células que ligam o chão ao topo do morro ali.
  const idx = [], parede = (i, j) => { const x = x0 + (i + .5) * p, z = z0 + (j + .5) * p; return bocas.some(([b, r, s]) => { const dx = x - b[0], dz = z - b[2], a = (dx * r[0] + dz * r[2]) * s, l = Math.abs(-dx * r[2] + dz * r[0]); if (a < -1.7 || a > 2.2 || l > 3.0) return false; const q = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)]; return Math.min(...q) < b[1] + 2.9 && Math.max(...q) > b[1] + .5 }) }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { if (parede(i, j)) continue; const a = j * nx + i, d = a + nx; idx.push(a, d, a + 1, a + 1, d, d + 1) }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('aSplat', new T.BufferAttribute(spl, 4)); g.setIndex(idx); g.computeVertexNormals()
  const m = new T.Mesh(g, materialTerreno(tex)); m.receiveShadow = true; m.name = 'relevo'; return m
}
function agua(tex) {
  const uni = { uT: { value: 0 } }, mat = new T.MeshStandardMaterial({ color: 0x2f6f86, roughness: .12, metalness: .1, envMapIntensity: 1.5, transparent: true, opacity: .9 })
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uni)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position.xz;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;uniform float uT;').replace('#include <normal_fragment_maps>', `
      vec2 q=vP*2.1;float a=sin(q.x*1.7+uT*1.3+sin(q.y*1.1+uT*.7)*1.6),b=sin(q.y*2.1-uT*1.1+sin(q.x*.9-uT*.6)*1.7);
      vec3 nw=normalize(vec3(a*.045+sin(q.x*5.+q.y*3.+uT*2.)*.02,1.,b*.045));normal=normalize((viewMatrix*vec4(nw,0.)).xyz);`)
  }
  const g = new T.PlaneGeometry(42, 62); g.rotateX(-PI / 2); g.translate(31, G.MUNDO.agua, -29)
  const m = new T.Mesh(g, mat); m.name = 'agua'; m.userData.quadro = dt => { uni.uT.value += dt }; void tex; return m
}
const comTangente = P => P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], h = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1; return { x: p[0], y: p[1], z: p[2], tx: (b[0] - a[0]) / h, ty: (b[1] - a[1]) / h, tz: (b[2] - a[2]) / h } })
function vias(tex) {
  const g = new T.Group(), detalhes = [], P = Object.fromEntries(Object.entries(G.VIAS).map(([id, t]) => [id, comTangente(t.pontos)])), ramais = new Set(G.DESVIOS.map(d => d[0]))
  const pares = G.DESVIOS.map(([id, ponta, main]) => prepararDesvio(P[id], ponta, main.map(m => P[m]))); let mats
  const faz = (pontos, L, lastro) => { const v = construirVia3D([{ pontos, passo: G.PASSO, lastro }], { tex, pedacos: Math.max(1, Math.round(L / 32)), cada: 1 }); g.add(v.grupo); detalhes.push(...v.detalhes); mats ??= v.materiais }
  for (const [id, t] of Object.entries(G.VIAS)) { const r = ramais.has(id); faz(P[id], t.comprimento, !r); if (r) { const n = Math.max(1, Math.round(t.comprimento / 32)), q = Math.ceil(P[id].length / n); for (let a = 0; a < P[id].length - 1; a += q) g.add(lastroRamal(P[id].slice(a, a + q + 1), mats.matBrita)) } }
  g.add(construirDesvios(pares, mats.matDorm))
  g.userData.brita = mats.matBrita; const { x, z, vagas, saida, vaga } = G.GIRADOR
  for (const a of vagas) { const Q = []; for (let r = saida - .3; r <= saida + vaga - 2; r += .25) Q.push([x + Math.cos(a) * r, 0, z + Math.sin(a) * r]); faz(comTangente(Q), 10, true) }
  g.traverse(o => { if (o.isMesh) o.castShadow = false }) // rente ao chão: a sombra não faz falta e pesa
  g.userData.detalhe = v => { for (const m of detalhes) m.visible = v }
  return g
}
// Tabuleiro, guarda-corpo e pilares onde a via passa acima do chão
function viadutos() {
  const pedra = [], conc = [], ferro = []
  const trechos = Object.values(G.VIAS).map(t => t.pontos)
  for (const P of trechos) {
    let ini = -1
    const vao = P.map(p => p[1] - G.altura(p[0], p[2]) > .72)
    for (let i = 0; i <= P.length; i++) {
      if (vao[i] && ini < 0) ini = i
      if (ini >= 0 && (!vao[i] || i === P.length)) {
        const a = Math.max(0, ini - 5), b = Math.min(P.length - 1, i + 4); if (b - a > 10) lance(P, a, b)
        ini = -1
      }
    }
  }
  function lance(P, a, b) {
    for (let i = a; i < b; i += 2) {
      const p = P[i], q = P[Math.min(b, i + 2)], dx = q[0] - p[0], dz = q[2] - p[2], L = Math.hypot(dx, dz) + .06, ry = Math.atan2(-dz, dx), rz = Math.atan2(q[1] - p[1], L), x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2, z = (p[2] + q[2]) / 2
      conc.push(caixa(L, .26, 2.3, x, y - .20, z, ry, rz))
      for (const s of [-1, 1]) { const nx = Math.sin(ry) * s * 1.08, nz = Math.cos(ry) * s * 1.08; pedra.push(caixa(L, .34, .12, x + nx, y + .06, z + nz, ry, rz)); if (i % 8 === 0) ferro.push(caixa(.05, .42, .05, x + nx, y + .42, z + nz, ry)); ferro.push(caixa(L, .035, .035, x + nx, y + .62, z + nz, ry, rz)) }
    }
    const passo = 18 // pilares a cada 4,5 u
    for (let i = a + 9; i < b - 4; i += passo) {
      const p = P[i], q = P[i + 1], ry = Math.atan2(-(q[2] - p[2]), q[0] - p[0]), chao = G.altura(p[0], p[2]) - 1.5, h = p[1] - .33 - chao; if (h < 1.7) continue
      if (Object.values(G.VIAS).some(t => t.pontos.some(k => k[1] < p[1] - 1.5 && Math.hypot(k[0] - p[0], k[2] - p[2]) < 2.5))) continue // não apoia sobre a via de baixo
      pedra.push(caixa(.95, h, 1.7, p[0], chao + h / 2, p[2], ry), caixa(1.25, .28, 2.1, p[0], p[1] - .46, p[2], ry))
      if (h > 2.2) pedra.push(caixa(1.2, .5, 2.0, p[0], chao + 1.35, p[2], ry))
    }
  }
  const g = new T.Group()
  g.add(malha(conc, comNeve(materialObra({ tipo: 'concreto', ladrilho: 2.4, roughness: .95, cor: 0x9c958a })), 'tabuleiro'), malha(pedra, comNeve(materialObra({ tipo: 'alvenaria', ladrilho: 1.8, roughness: .93, cor: 0x9a8f7f })), 'pilares'), malha(ferro, cor(0x2e4a42, .55, .3), 'guarda', false))
  return g
}
function tunel(brita) {
  const g = new T.Group(), t = G.TRECHOS[G.TUNEL.trecho], pedra = comNeve(materialObra({ tipo: 'alvenaria', ladrilho: 1.5, roughness: .94, cor: 0x9a9083 })), R = 1.42, Y0 = 1.35
  const arco = (r, y0, n = 16) => { const s = [[-r, -.3]]; for (let i = 0; i <= n; i++) { const a = PI - PI * i / n; s.push([Math.cos(a) * r, y0 + Math.sin(a) * r]) } s.push([r, -.3]); return s }
  // boca: placa de pedra com arco vazado, coroamento, aduelas, muros de ala e soleira
  const forma = new T.Shape([[-3.3, -2.4], [3.3, -2.4], [3.3, 3.2], [1.9, 4.2], [-1.9, 4.2], [-3.3, 3.2]].map(p => new T.Vector2(...p))); forma.holes.push(new T.Path(arco(R - .06, Y0).map(p => new T.Vector2(...p))))
  for (const [s, k] of [[G.TUNEL.de, -1], [G.TUNEL.ate, 1]]) {
    const p = G.ponto(t, s), r = G.rumo(t, s), b = new T.Group(); b.position.set(p[0], p[1], p[2]); b.rotation.y = Math.atan2(r[0], r[2]) + (k < 0 ? PI : 0); g.add(b) // +Z local aponta para fora
    const placa = new T.ExtrudeGeometry(forma, { depth: .55, bevelEnabled: false }), partes = [placa.index ? placa.toNonIndexed() : placa]
    const poe = (w, h, d, x, y, z, ry = 0, rz = 0) => { const q = caixa(w, h, d, x, y, z, ry, rz).toNonIndexed(); partes.push(q) }
    poe(4.2, .24, .85, 0, 4.28, .28); for (const m of [-1, 1]) { const c = new T.BoxGeometry(1.95, .22, .8); c.rotateZ(-m * Math.atan2(1, 1.4)); c.translate(m * 2.6, 3.78, .28); partes.push(c.toNonIndexed()) }
    { // aduelas: anel de pedra mais clara saliente em volta do arco, com a pedra-chave
      const anel = []; for (let i = 0; i < 11; i++) { const e = .012, a0 = PI * i / 11 + e, a1 = PI * (i + 1) / 11 - e, r0 = R - .06, r1 = R + (i === 5 ? .52 : .36), f = new T.Shape(); f.moveTo(Math.cos(a0) * r0, Y0 + Math.sin(a0) * r0); f.lineTo(Math.cos(a0) * r1, Y0 + Math.sin(a0) * r1); f.lineTo(Math.cos((a0 + a1) / 2) * r1, Y0 + Math.sin((a0 + a1) / 2) * r1); f.lineTo(Math.cos(a1) * r1, Y0 + Math.sin(a1) * r1); f.lineTo(Math.cos(a1) * r0, Y0 + Math.sin(a1) * r0); const q = new T.ExtrudeGeometry(f, { depth: i === 5 ? .2 : .14, bevelEnabled: false }); q.translate(0, 0, .54); anel.push(q) }
      for (const m of [-1, 1]) for (let i = 0; i < 4; i++) { const q = caixa(i % 2 ? .3 : .42, .39, .14, m * (R - .06 + (i % 2 ? .15 : .21)), -.1 + i * .41, .61).toNonIndexed(); for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(n)) q.deleteAttribute(n); anel.push(q) }
      const o = new T.Mesh(mergeGeometries(anel), cor(0xb9b2a4, .9)); o.castShadow = o.receiveShadow = true; o.name = 'aduelas'; b.add(o)
    }
    for (const m of [-1, 1]) { // ala: muro que desce para longe da boca e segura a encosta
      const f = new T.Shape([[0, -2.4], [3.6, -2.4], [3.6, .35], [0, 3.0]].map(q => new T.Vector2(...q))), w = new T.ExtrudeGeometry(f, { depth: .4, bevelEnabled: false }); w.rotateY(-PI / 2 + m * .42); w.translate(m * 2.55 + (m > 0 ? .4 : 0), 0, .3); partes.push(w)
    }
    partes.forEach(q => { for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(n)) q.deleteAttribute(n) })
    const m = new T.Mesh(mergeGeometries(partes), pedra); m.castShadow = m.receiveShadow = true; m.name = 'boca'; b.add(m)
    const chao = new T.Mesh(caixa(5.8, .5, 2.6, 0, -.4, .5), brita); { const q = chao.geometry.attributes; for (let i = 0; i < q.uv.count; i++) q.uv.setXY(i, q.position.getX(i) * DIM.lastro.repeticao, (q.position.getZ(i) + q.position.getY(i)) * DIM.lastro.repeticao) }; chao.rotation.x = -Math.atan(Math.min(0, k * r[1] / Math.hypot(r[0], r[2]))); chao.position.y = -.02; chao.receiveShadow = true; b.add(chao)
  }
  // revestimento interno fechado (abóbada, paredes e piso), escurecendo para o meio
  const pos = [], cores = [], idx = [], per = arco(R, Y0), n = 60
  for (let i = 0; i <= n; i++) { const s = G.TUNEL.de + (G.TUNEL.ate - G.TUNEL.de) * i / n, p = G.ponto(t, s), r = G.rumo(t, s), h = Math.hypot(r[0], r[2]), luz = .03 + .30 * Math.exp(-Math.min(i, n - i) * .32); for (const [u, y] of per) { pos.push(p[0] - r[2] / h * u, p[1] + y, p[2] + r[0] / h * u); cores.push(luz, luz * .93, luz * .85) } }
  const w = per.length; for (let i = 0; i < n; i++) for (let j = 0; j < w; j++) { const a = i * w + j, b = i * w + (j + 1) % w; idx.push(a, b, a + w, b, b + w, a + w) }
  const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setAttribute('color', new T.Float32BufferAttribute(cores, 3)); q.setIndex(idx)
  const forro = new T.Mesh(q, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })); forro.name = 'forro'; forro.castShadow = true; g.add(forro)
  return g
}
// Plataforma coberta sobre um eixo reto (x0→x1, z, y), com faixa amarela dos lados pedidos
function plataforma(g, { x0, x1, z, y = 0, larg = 1.7, cob = [x0 + 5, x1 - 5], lados = [-1, 1], nome }) {
  const L = x1 - x0, cx = (x0 + x1) / 2, alt = .42, piso = comNeve(materialObra({ tipo: 'concreto', ladrilho: 1.6, roughness: .92, cor: 0xc2b8a6 }))
  g.add(malha([caixa(L, alt + .4, larg, cx, y + alt / 2 - .2, z)], piso, 'plataforma'))
  g.add(malha(lados.map(s => caixa(L, .012, .12, cx, y + alt + .006, z + s * (larg / 2 - .13))), cor(0xe8c32e), 'faixa', false))
  const chapa = [], claro = [], ferro = [], [c0, c1] = cob, W = larg / 2 + .28, comp = Math.hypot(W, .34), inc = Math.atan2(.34, W), CL = c1 - c0, cc = (c0 + c1) / 2, H = y + 2.55
  for (const s of [-1, 1]) {
    const f = new T.BoxGeometry(CL, .035, comp); f.rotateX(s * inc); f.translate(cc, H + .19, z + s * W / 2); chapa.push(f)
    for (let x = c0 + .2; x < c1; x += .42) { const r = new T.BoxGeometry(.03, .03, comp); r.rotateX(s * inc); r.translate(x, H + .215, z + s * W / 2); chapa.push(r) }
    claro.push(caixa(CL, .2, .04, cc, H + .02, z + s * W)); for (let x = c0 + .12; x < c1; x += .24) claro.push(caixa(.11, .08, .03, x, H - .11, z + s * W))
  }
  for (let x = c0 + 1; x < c1; x += 3.4) { const c = new T.CylinderGeometry(.05, .065, 2.2, 8); c.translate(x, y + alt + 1.05, z); ferro.push(c, caixa(.06, .06, 2 * W, x, H - .02, z)); for (const s of [-1, 1]) { const b = new T.BoxGeometry(.045, .045, .75); b.rotateX(-s * .8); b.translate(x, H - .30, z + s * .28); ferro.push(b) } }
  g.add(malha(chapa, cor(0x7d3a2c, .5, .25), 'cobertura'), malha(claro, cor(0xeee6d4), 'testeira'), malha(ferro, cor(0x24483a, .55, .3), 'colunas'))
  const luz = new T.MeshStandardMaterial({ color: 0xe8e2d0, emissive: 0xffd9a0, emissiveIntensity: 0 }), bul = []
  for (let x = c0 + 2.7; x < c1; x += 3.4) { const b = new T.SphereGeometry(.09, 10, 8); b.translate(x, H - .22, z); bul.push(b) }
  const l = malha(bul, luz, 'lampadas', false); g.add(l)
  if (nome) for (const x of [c0 + CL * .28, c0 + CL * .72]) for (const s of [-1, 1]) {
    const t = canvas(512, 88, (q, w, h) => { q.fillStyle = '#1f4a38'; q.fillRect(0, 0, w, h); q.strokeStyle = '#efe6cf'; q.lineWidth = 5; q.strokeRect(6, 6, w - 12, h - 12); q.fillStyle = '#efe6cf'; let f = 50; do q.font = `bold ${f--}px Arial, sans-serif`; while (q.measureText(nome).width > w - 44); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(nome, w / 2, h / 2 + 3) })
    const p = new T.Mesh(new T.PlaneGeometry(2.6, .45), new T.MeshStandardMaterial({ map: t, roughness: .7 })); p.position.set(x, H - .42, z + s * .03); p.rotation.y = s > 0 ? 0 : PI; g.add(p)
  }
  for (let x = c0 + 2, i = 0; x < c1 - 1; x += 4.7, i++) { const p = criar('gente'); p.position.set(x + (i % 3) * .5, y + alt, z + ((i % 2) - .5) * .5); p.rotation.y = i * 1.9; g.add(p) }
  return luz
}
function passarela(g) { // liga a estação às plataformas e à cidade
  const x = 21.5, y = 3.15, z0 = 27.6, z1 = 43, ferro = [], piso = [caixa(1.5, .12, z1 - z0, x, y, (z0 + z1) / 2)], L = z1 - z0
  for (const s of [-1, 1]) { ferro.push(caixa(.07, .07, L, x + s * .74, y + .95, (z0 + z1) / 2), caixa(.09, .16, L, x + s * .74, y + .02, (z0 + z1) / 2)); for (let z = z0; z <= z1 + .01; z += L / 12) ferro.push(caixa(.05, .95, .05, x + s * .74, y + .5, z)); for (let i = 0; i < 12; i++) { const d = new T.BoxGeometry(.035, .035, Math.hypot(L / 12, .85)); d.rotateX((i % 2 ? 1 : -1) * Math.atan2(.85, L / 12)); d.translate(x + s * .74, y + .5, z0 + (i + .5) * L / 12); ferro.push(d) } }
  const escada = (z, y0, dir) => { const n = 13, h = y - y0; for (let i = 0; i < n; i++) piso.push(caixa(.34, .07, .95, x + dir * (.95 + i * .3), y - (i + .5) * h / n, z)); for (const s of [-1, 1]) { const c = Math.hypot(n * .3, h); ferro.push(caixa(c, .06, .05, x + dir * (.8 + n * .15), y - h / 2 + .8, z + s * .46, 0, -dir * Math.atan2(h, n * .3)), caixa(c, .1, .05, x + dir * (.8 + n * .15), y - h / 2 - .08, z + s * .46, 0, -dir * Math.atan2(h, n * .3))) } ferro.push(caixa(.12, y - y0, .12, x + dir * .85, (y + y0) / 2, z - .4), caixa(.12, y - y0, .12, x + dir * .85, (y + y0) / 2, z + .4)) }
  escada(z0 + .1, G.altura(x, z0), 1); escada(31.6, .42, -1); escada(37.8, .42, -1); escada(z1 - .1, G.altura(x, z1), 1)
  g.add(malha(ferro, cor(0x2b5a4a, .5, .35), 'passarela'), malha(piso, cor(0x8c7a62, .9), 'passarela-piso'))
}
function rua(g) {
  const { z, x0, x1, meia } = RUA, L = x1 - x0, asf = repetida('asfalto', L / 4, .7), m = new T.Mesh(new T.PlaneGeometry(L, meia * 2).rotateX(-PI / 2), comNeve(new T.MeshStandardMaterial({ map: asf, roughness: .95 }), .6))
  m.position.set((x0 + x1) / 2, .16, z); m.receiveShadow = true; g.add(m)
  const calc = [-1, 1].map(s => caixa(L, .34, .7, (x0 + x1) / 2, .07, z + s * (meia + .35))); g.add(malha(calc, comNeve(materialObra({ tipo: 'concreto', ladrilho: 1.2, roughness: .95, cor: 0xb9b1a2 })), 'calcada'))
  const f = []; for (let x = x0 + 1; x < x1; x += 2.2) f.push(caixa(1.1, .01, .08, x, .172, z)); g.add(malha(f, cor(0xe9e2c8), 'faixas', false))
}
// Girador e rotunda, com as locomotivas trocando de vaga sozinhas
function deposito(g) {
  const { x, z, raio, vagas, vaga, saida } = G.GIRADOR, D = new T.Group(); D.position.set(x, 0, z); g.add(D)
  const poco = new T.Mesh(new T.CylinderGeometry(raio + .12, raio + .12, .5, 48, 1, true), new T.MeshStandardMaterial({ color: 0x857c70, roughness: .95, side: T.DoubleSide })); poco.position.y = -.15; D.add(poco)
  const borda = new T.Mesh(new T.RingGeometry(raio, raio + .34, 48).rotateX(-PI / 2), cor(0xa9a092, .95)); borda.position.y = .075; borda.receiveShadow = true; D.add(borda)
  const fundo = new T.Mesh(new T.CircleGeometry(raio + .1, 40).rotateX(-PI / 2), cor(0x55493c, 1)); fundo.position.y = -.03; fundo.receiveShadow = true; D.add(fundo)
  const trilhoCirc = new T.Mesh(new T.TorusGeometry(raio - .45, .03, 6, 60).rotateX(PI / 2), cor(0x9a948a, .4, .7)); trilhoCirc.position.y = 0; D.add(trilhoCirc)
  const mesa = new T.Group(); D.add(mesa)
  { const f = [caixa(raio * 2 - .06, .11, 1.5, 0, .06, 0)], a = [], t = []
    for (const s of [-1, 1]) { t.push(caixa(raio * 2 - .06, .055, .05, 0, .149, s * .31)); a.push(caixa(raio * 2 - .2, .04, .04, 0, .72, s * .82)); for (let i = -4; i <= 4; i++) a.push(caixa(.04, .62, .04, i * .8, .42, s * .82)) }
    for (let i = 0; i < 26; i++) f.push(caixa(.13, .02, 1.3, -raio + .2 + i * .275, .125, 0))
    a.push(caixa(.7, 1.0, .6, -2.6, .62, 1.12), caixa(.8, .06, .72, -2.6, 1.15, 1.12))
    mesa.add(malha(f, cor(0x5a4636, .9), 'mesa'), malha(t, cor(0xb2afa8, .35, .8), 'trilhos-mesa'), malha(a, cor(0xe0b020, .5, .2), 'guarda-mesa')) }
  // rotunda: paredes de tijolo, telhado em leque com lanternim
  const passo = vagas[1] - vagas[0], a0 = vagas[0] - passo / 2, a1 = vagas.at(-1) + passo / 2, r0 = saida + 3.3, r1 = saida + vaga - .6, tij = [], tel = [], mad = [], H = 2.7, H1 = 2.2
  const par = (r, a) => [Math.cos(a) * r, Math.sin(a) * r]
  for (let i = 0; i < vagas.length; i++) { // fundo, em faces retas
    const [ax, az] = par(r1, a0 + i * passo), [bx, bz] = par(r1, a0 + (i + 1) * passo), L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax)
    tij.push(caixa(L, .7, .18, (ax + bx) / 2, .35, (az + bz) / 2, ry), caixa(L, .6, .18, (ax + bx) / 2, H1 - .3, (az + bz) / 2, ry)); for (const k of [-.5, -.17, .17, .5]) tij.push(caixa(k % .5 ? .25 : .4, H1, .2, (ax + bx) / 2 + Math.cos(ry) * L * k, H1 / 2, (az + bz) / 2 - Math.sin(ry) * L * k, ry))
  }
  for (const a of [a0, a1]) { const [cx, cz] = par((r0 + r1) / 2, a); tij.push(caixa(r1 - r0, H1 + .1, .18, cx, (H1 + .1) / 2, cz, -a)) }
  for (let i = 0; i <= vagas.length; i++) { const a = a0 + i * passo, [px, pz] = par(r0, a); tij.push(caixa(.34, H, .34, px, H / 2, pz, -a)); for (let r = r0 + 2.6; r < r1 - 1; r += 2.7) { const [qx, qz] = par(r, a); mad.push(caixa(.13, H, .13, qx, H / 2, qz, -a)) } }
  { // telhado: setor com queda para o fundo
    const pos = [], idx = [], n = 30, R = [r0 - .35, r0 + 2.4, r0 + 2.4, r0 + 5, r0 + 5, r1 + .35], Y = [H, H + .34, H + .95, H + .75, H + .18, H1]
    for (let i = 0; i <= n; i++) { const a = a0 - .02 + (a1 - a0 + .04) * i / n; R.forEach((r, j) => { const [qx, qz] = par(r, a); pos.push(qx, Y[j], qz) }) }
    for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) { const a = i * 6 + j; idx.push(a, a + 6, a + 1, a + 1, a + 6, a + 7) }
    const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setIndex(idx); const s = q.toNonIndexed(); s.computeVertexNormals(); q.dispose()
    const m = new T.Mesh(s, comNeve(new T.MeshStandardMaterial({ color: 0x5b4a43, roughness: .7, metalness: .15, side: T.DoubleSide, envMapIntensity: .6 }))); m.castShadow = m.receiveShadow = true; D.add(m)
    for (const [r, y0, y1] of [[r0 + 2.4, H + .36, H + .93], [r0 + 5, H + .2, H + .73]]) { const v = new T.Mesh(new T.CylinderGeometry(r + .01, r + .01, y1 - y0, 40, 1, true, PI / 2 - a1, a1 - a0), new T.MeshStandardMaterial({ color: 0x86a3ac, roughness: .15, metalness: .3, side: T.DoubleSide, envMapIntensity: 1.3 })); v.position.y = (y0 + y1) / 2; D.add(v) }
    for (let i = 0; i <= n; i += 2) { const a = a0 + (a1 - a0) * i / n, [ax, az] = par((r0 + r0 + 2) / 2, a); tel.push(caixa(2.7, .035, .04, ax, H + .20, az, -a, .12)) }
    for (const a of vagas) { const [cx, cz] = par(r0 + 4, a), c = new T.CylinderGeometry(.16, .2, .7, 10); c.translate(cx, H + 1.15, cz); tel.push(c) }
  }
  D.add(malha(tij, comNeve(materialObra({ tipo: 'tijolo', ladrilho: 1.7, roughness: .92, cor: 0xc7a493 })), 'rotunda'), malha(mad, cor(0x6b4e36), 'pilares-rotunda'), malha(tel, cor(0x3d3430, .6, .3), 'frisos'))
  const piso = new T.Mesh(new T.RingGeometry(r0 - .3, r1, 36, 1, -a1, a1 - a0).rotateX(-PI / 2), cor(0x8b8378, .97)); piso.position.y = -.045; piso.receiveShadow = true; D.add(piso)
  // locomotivas: a simulação diz onde cada uma está; aqui só se põe no lugar
  const locos = ROTUNDA.map(([tipo, , , c]) => { const o = train(tipo, -1, false, c); o.rotation.order = 'YZX'; if (o.userData.facho) o.userData.facho.visible = false; if (o.userData.lamps) o.userData.lamps.visible = false; g.add(o); return o })
  D.userData.locos = locos
  D.userData.atualizar = sim => { mesa.rotation.y = -sim.dep.ang; locos.forEach((o, i) => { const fora = i === sim.dep.ativa; if (o.userData.lamps) o.userData.lamps.visible = fora || i === sim.dep.quem && !['livre', 'espera'].includes(sim.dep.fase); if (fora) return; const [x, z, a] = sim.lugar(i); o.position.set(x, 0, z); o.rotation.set(0, PI - a, 0) }) }
  return D
}
function estacionados(g) { // vagões parados nas vias 1 e 4 do pátio
  const alvos = []
  for (const [k, s0, lista] of [['P0', 16, ['carvao', 'graneleiro', 'toras']], ['P3', 22, ['conteiner', 'conteiner', 'cegonha', 'tanque', 'carvao']]]) lista.forEach((id, i) => {
    const o = train(0, i, id), p = G.ponto(G.EXTRAS[k], s0 + i * 5.63); o.position.set(p[0], 0, p[2]); o.rotation.y = -PI / 2; g.add(o); alvos.push(o)
  })
  const batentes = []; for (const P of [G.EXTRAS.P0, G.EXTRAS.P3, G.PATIO[2]]) { const q = P.pontos.at(-1); batentes.push(caixa(1.3, .22, .24, q[0], .52, q[2] - .1), caixa(.14, .5, .5, q[0] - .4, .3, q[2] - .2), caixa(.14, .5, .5, q[0] + .4, .3, q[2] - .2)) }
  { const q = G.EXTRAS.LE.pontos.at(-1); batentes.push(caixa(1.3, .22, .24, q[0], .52, q[2] + .1), caixa(.14, .5, .5, q[0] - .4, .3, q[2] + .2), caixa(.14, .5, .5, q[0] + .4, .3, q[2] + .2)) }
  g.add(malha(batentes, cor(0xb8322a, .6), 'para-choques'))
  return alvos
}
export const pegada = ([id, x, z, giro]) => { const b = medidas(id); return { x, z, giro, w: Math.max(-b.min.x, b.max.x), d: Math.max(-b.min.z, b.max.z) } }
function vegetacao(pegadas) {
  const r = rng(9041), L = { arvore: [], arvore2: [], ipe: [], pinheiro: [], araucaria: [], coqueiro: [], arbusto: [], flor: [] }, { x0, x1, z0, z1 } = G.MUNDO, pedras = [], tufos = []
  const ocupado = (x, z, f) => pegadas.some(p => { const dx = x - p.x, dz = z - p.z, c = Math.cos(p.giro), s = Math.sin(p.giro); return Math.abs(dx * c - dz * s) < p.w + f && Math.abs(dx * s + dz * c) < p.d + f }) ||
    Math.abs(z - RUA.z) < 2.6 + f && x > RUA.x0 - 1 && x < RUA.x1 + 1 || Math.hypot(x - G.GIRADOR.x, z - G.GIRADOR.z) < 17.5 && z < G.GIRADOR.z + 7 || x > 64 && x < 83 && z < 24 && z > -36 || z > 26 && z < 43.6 && Math.abs(x) < 30 || PASSAGENS.some(p => p.giro ? Math.abs(z - p.z) < 1.6 + f && Math.abs(x - p.x) < 9 : Math.abs(x - p.x) < 1.6 + f && Math.abs(z - p.z) < 9)
  for (let i = 0; i < 2600; i++) {
    const x = x0 + 2 + r() * (x1 - x0 - 4), z = z0 + 2 + r() * (z1 - z0 - 4), n = G.ruido(x * .075 + 3, z * .075), borda = Math.min(x - x0, x1 - x, z - z0, z1 - z)
    if (r() > (borda < 14 ? 1 : n > .52 ? .85 : .16)) continue
    const m = G.margem(x, z), v = G.viaPerto(x, z, 3.4); if (m < .7 || v || ocupado(x, z, .55)) continue
    const y = G.altura(x, z), a = (G.altura(x + .7, z) - G.altura(x - .7, z)) ** 2 + (G.altura(x, z + .7) - G.altura(x, z - .7)) ** 2; if (a > 3.2) continue
    const q = r(), id = m < 3 && q < .45 ? 'coqueiro' : y > 3 ? (q < .5 ? 'pinheiro' : 'araucaria') : q < .10 ? 'ipe' : q < .24 ? 'arbusto' : q < .29 ? 'flor' : n > .62 && q < .6 ? 'pinheiro' : q < .66 ? 'arvore' : 'arvore2', e = .74 + r() * .5, t = .82 + r() * .3
    L[id].push({ x, y: y - .05, z, s: e, sy: e * (.9 + r() * .25), giro: r() * 6.28, cor: new T.Color(t, t * (.96 + r() * .08), t * .94).getHex() })
  }
  for (let x = RUA.x0 + 2, i = 0; x < RUA.x1 - 1; x += 3.9, i++) for (const s of [-1, 1]) { const z = RUA.z + s * 2.15, id = i % 4 === 2 ? 'ipe' : i % 4 === 0 && s > 0 ? 'coqueiro' : 'arvore'; if (pegadas.some(p => Math.hypot(p.x - x, p.z - z) < 1.1)) continue; L[id].push({ x: x + s * .9, y: .12, z, s: .62, sy: .66, giro: i * 1.3 + s, cor: 0xf4f6ec }) }
  for (let i = 0; i < 420; i++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0), m = G.margem(x, z); if (m < -1.2 || m > 2 && r() > .25 || G.viaPerto(x, z, 1.9) || ocupado(x, z, .2)) continue; const e = .14 + r() * .3; pedras.push({ x, y: G.altura(x, z) + e * .1, z, s: e, sy: e * .75, giro: r() * 6.28 }) }
  for (let i = 0; i < 6400; i++) {
    let x, z; if (i % 3) { const t = Object.values(G.TRECHOS)[Math.floor(r() * 24)], p = G.ponto(t, r() * t.comprimento), a = r() * 6.28, d = 1.2 + r() ** 2 * 3; x = p[0] + Math.cos(a) * d; z = p[2] + Math.sin(a) * d } else { x = x0 + r() * (x1 - x0); z = z0 + r() * (z1 - z0) }
    const v = G.viaPerto(x, z, 1.15, 1); if (v || G.margem(x, z) < .25 || ocupado(x, z, .1)) continue
    const e = .3 + r() * .5, t = .75 + r() * .5; tufos.push({ x, y: G.altura(x, z) - .02, z, s: e, sy: e * (.7 + r() * .6), giro: r() * 3.14, cor: new T.Color(t * (1 + r() * .25), t, t * .8).getHex() })
  }
  const g = new T.Group(); for (const [id, l] of Object.entries(L)) g.add(instanciar(id, l, { sombra: true }))
  g.add(instanciar('pedra', pedras, { sombra: true })); const capim = instanciar('capim', tufos); g.add(capim); g.userData.capim = capim; g.userData.total = Object.values(L).reduce((a, l) => a + l.length, 0)
  return g
}
export function construirCena() {
  const tex = texturas(), grupo = new T.Group(), alvos = [], lampadas = []
  const chao = relevo(tex), lago = agua(tex), via = vias(tex)
  grupo.add(chao, lago, via, viadutos(), tunel(via.userData.brita))
  lampadas.push(plataforma(grupo, { x0: -25, x1: 25, z: 31.6, cob: [-15, 15], nome: 'ESTAÇÃO CENTRAL' }), plataforma(grupo, { x0: -25, x1: 25, z: 37.8, cob: [-15, 15], nome: 'ESTAÇÃO CENTRAL' }),
    plataforma(grupo, { x0: -20, x1: 12, z: -37.85, cob: [-12, 5], lados: [1], nome: 'VALE VERDE' }), plataforma(grupo, { x0: -32, x1: -9, z: -22.85, y: 4.1, larg: 1.6, cob: [-28, -14], lados: [1], nome: 'ALTO DA SERRA' }))
  passarela(grupo); rua(grupo)
  const pedra = cor(0x8d877a, .95)
  for (const l of LUGARES) {
    const [id, x, z, giro, c1, c2] = l, o = new T.Group(); o.add(criar(id, { c1: c1 ?? null, c2: c2 ?? null }))
    const b = medidas(id); let y = -9, y2 = 9; const cs = Math.cos(giro), sn = Math.sin(giro)
    for (const a of [b.min.x, 0, b.max.x]) for (const c of [b.min.z, 0, b.max.z]) { const h = G.altura(x + a * cs + c * sn, z - a * sn + c * cs); y = Math.max(y, h); y2 = Math.min(y2, h) }
    if (y - y2 > .16 && id !== 'outdoor' && id !== 'gente' && id !== 'poste') { const w = b.max.x - b.min.x + .1, d = b.max.z - b.min.z + .1, h = y - y2 + .5, m = new T.Mesh(new T.BoxGeometry(w, h, d), pedra); m.position.set((b.min.x + b.max.x) / 2, -h / 2 + .03, (b.min.z + b.max.z) / 2); m.receiveShadow = true; o.add(m) } else y = (y + y2) / 2
    if (id === 'outdoor') o.add(logo(2.7, 0, 1.66, .05), logo(2.7, 0, 1.66, -.05, PI))
    o.position.set(x, y, z); o.rotation.y = giro; o.userData.produto = id; o.userData.modelo = id; grupo.add(o); alvos.push(o)
  }
  const passagens = PASSAGENS.map(p => { const c = Math.cos(p.giro), s = Math.sin(p.giro), q = criarPassagem({ vias: p.giro ? p.vias : p.vias.map(v => v - p.z), meia: 5, altura: (x, z) => G.altura(p.x + x * c + z * s, p.z - x * s + z * c) }); q.position.set(p.x, 0, p.z); q.rotation.y = p.giro; grupo.add(q); return q.userData.passagem })
  const girador = deposito(grupo); alvos.push(...girador.userData.locos, ...estacionados(grupo))
  const mata = vegetacao(LUGARES.map(pegada)); grupo.add(mata)
  const M = G.MUNDO, cx = (M.x0 + M.x1) / 2, cz = (M.z0 + M.z1) / 2, mx = (M.x1 - M.x0) / 2 - 1, mz = (M.z1 - M.z0) / 2 - 1
  const serra = montanhas({ alcance: 210, alto: 58, voltas: 280, aneis: 28, semente: 8, centro: [cx, cz], rx: mx, rz: mz, borda: a => { const c = Math.cos(a), s = Math.sin(a), k = Math.min(mx / Math.max(1e-6, Math.abs(c)), mz / Math.max(1e-6, Math.abs(s))), x = cx + c * k, z = cz + s * k; return [x, z, G.altura(x, z) - .25] } }); grupo.add(serra)
  // sinais nos pontos de espera, ligados à reserva real do trecho seguinte
  const sinais = [['O1', 'OO'], ['O2', 'OO'], ['I1', 'IL'], ['I2', 'IL'], ['IP', 'IO'], ['S4', 'IO'], ['IN', 'IP'], ['OL', 'OJ'], ['YS', 'OJ'], ['S3', 'S4'], ['OO', 'OP']].map(([id, seg]) => {
    const t = G.TRECHOS[id], s = t.comprimento - (t.foul ?? 1.5) + (t.foul ? .8 : 0), p = G.ponto(t, s), r = G.rumo(t, s), h = Math.hypot(r[0], r[2]), q = criarSinal(), lado = id === 'O1' || id === 'I2' ? -1 : id === 'I1' ? 1 : 1, d = id === 'I1' || id === 'O1' ? 1.3 : 1.75
    const x = p[0] + r[2] / h * d * lado, z = p[2] - r[0] / h * d * lado; q.grupo.position.set(x, id === 'S4' || id === 'S3' ? G.altura(x, z) : G.altura(x, z), z); q.grupo.scale.setScalar(.8); q.grupo.rotation.y = Math.atan2(r[2], -r[0]); grupo.add(q.grupo); return { ...q, id, seg }
  })
  return { grupo, alvos, lampadas, passagens, girador, mata, serra, via, chao, lago, sinais }
}
