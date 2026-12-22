// Armazém ferroviário de tijolo, com telhado industrial e doca de carga no lado +Z. Só 'three'; sem DOM,
// sem texturas, sem textos nem marcas externas.
//
// Origem no centro da área ocupada, com o chão em Y 0 e a doca voltada para +Z (à frente, para os trilhos).
//   X ±4, Z ±1,8 (doca inclusa), altura até 3,5
// Girar com rotation.y = turno * π/2 troca os limites para X ±1,8 / Z ±4 e leva a doca de +Z para +X.
// Grupos filhos: 'predio' (paredes, plinto, pilastras, portas e janelas), 'telhado', 'doca' e 'carga'.
import * as THREE from 'three'
import { materialObra } from './texturas-obra.js'

export const ARMAZEM = Object.freeze({
  x: 4, z: 1.8, altura: 3.5,
  corpo: Object.freeze({ x: 3.9, z0: -1.75, z1: 0.95, parede: 2.4 }), // o corpo do prédio, sem a doca
  doca: Object.freeze({ z0: 0.95, z1: 1.8, topo: 0.55 })
})
export const CORES = Object.freeze({
  tijolo: [0xa14a34, 0x924230, 0xb25a40, 0x8a3d2b], argamassa: 0xcdbfa8, plinto: 0x7d7568, telha: 0x7b838a, telhaEscura: 0x59616a,
  esquadria: 0xe3dccb, vidro: 0x3b5668, porta: 0x4d5e57, vao: 0x1c1a18, concreto: 0xa8a39a, borracha: 0x26282a,
  madeira: [0x9a6b3e, 0xb08350, 0x7d5430], barril: [0x2f6d8a, 0xa8402e, 0x4a5a3a]
})

let geos
const geometrias = () => geos ??= { caixa: new THREE.BoxGeometry(1, 1, 1), cilindro: new THREE.CylinderGeometry(1, 1, 1, 14) }
const material = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.08 })

// Materiais de obra (compartilhados entre armazéns): liso (cores por instância), tijolo, concreto (plinto, doca, vergas) e chapa de telhado, todos opacos;
// as texturas entram por shader triplanar (materialObra), então `material.map` continua nulo e nada estica nas caixas.
const mats = {}
const materialDe = nome => mats[nome] ??= nome === 'liso' ? material
  : nome === 'tijolo' ? materialObra({ tipo: 'tijolo', ladrilho: 1.6, roughness: 0.88 })
  : nome === 'concreto' ? materialObra({ tipo: 'concreto', ladrilho: 2.4, roughness: 0.9 })
  : nome === 'alvenaria' ? materialObra({ tipo: 'alvenaria', ladrilho: 2.4, roughness: 0.92 })
  : materialObra({ tipo: 'chapa', ladrilho: 2.0, roughness: 0.62, metalness: 0.18 })

function lote(nome) {
  const { caixa, cilindro } = geometrias()
  const porMat = new Map(), o = new THREE.Object3D()
  let atual = 'liso'
  const lista = geo => { let m = porMat.get(atual); if (!m) porMat.set(atual, m = new Map([[caixa, []], [cilindro, []]])); return m.get(geo) }
  const por = (geo, hex, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
    o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.updateMatrix()
    lista(geo).push([o.matrix.clone(), hex])
  }
  return {
    mat: nome => { atual = nome },
    caixa: (hex, x, y, z, w, h, d, rx, ry, rz) => por(caixa, hex, x, y, z, w, h, d, rx, ry, rz),
    cilindro: (hex, x, y, z, r, h) => por(cilindro, hex, x, y, z, r, h, r),
    fechar() {
      const g = new THREE.Group(); g.name = nome
      const c = new THREE.Color()
      for (const [nm, mapa] of porMat) for (const [geo, lst] of mapa) {
        if (!lst.length) continue
        const m = new THREE.InstancedMesh(geo, materialDe(nm), lst.length)
        lst.forEach(([mat, hex], i) => { m.setMatrixAt(i, mat); m.setColorAt(i, c.set(hex)) })
        m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true
        m.computeBoundingBox(); m.computeBoundingSphere()
        m.castShadow = true; m.receiveShadow = true
        g.add(m)
      }
      return g
    }
  }
}
// gerador pseudoaleatório pequeno, para o resultado ser sempre o mesmo
const semente = s => () => ((s = Math.imul(1664525, s) + 1013904223 >>> 0) / 4294967296)

export function criarArmazem() {
  const C = CORES, { x: W, z0, z1, parede: H } = ARMAZEM.corpo
  const zc = (z0 + z1) / 2, prof = z1 - z0 // centro e profundidade do corpo
  const al = semente(4711)
  const portasX = [-2.4, 0, 2.4]

  // ---------- Prédio ----------
  const P = lote('predio')
  P.mat('tijolo'); P.caixa(C.tijolo[0], 0, H / 2, zc, 2 * W, H, prof) // volume de tijolo (textura de fiadas e juntas por shader)
  P.mat('concreto'); P.caixa(C.plinto, 0, 0.17, zc, 2 * W + 0.08, 0.34, prof + 0.05) // fundação: plinto de pedra
  P.caixa(C.concreto, 0, 0.36, zc, 2 * W + 0.12, 0.04, prof + 0.09) // friso de concreto no topo do plinto (relevo da fundação)
  P.caixa(C.concreto, 0, H - 0.04, zc, 2 * W + 0.04, 0.08, prof + 0.04) // cinta de concreto sob o telhado
  P.mat('liso')
  // (as fiadas e as juntas de argamassa agora vêm da textura de tijolo; não há mais linhas modeladas)
  // tijolos de outra cor, espalhados por todas as faces (fora de portas e janelas)
  const livre = (face, u, v) => {
    if (face === 'frente') return !(v < 2.05 && portasX.some(p => Math.abs(u - p) < 0.9))
    if (face === 'fundo') return !(v > 1.25 && v < 2.05 && [-2.8, -1, 1, 2.8].some(p => Math.abs(u - p) < 0.4)) && !(v < 2.0 && Math.abs(u - 3.3) < 0.5)
    return !(v > 1.25 && v < 2.0 && Math.abs(u - zc) < 0.5)
  }
  P.mat('tijolo')
  for (const face of ['frente', 'fundo', 'esq', 'dir']) {
    for (let n = 0; n < 70; n++) {
      const v = 0.45 + al() * (H - 0.7), cor = C.tijolo[1 + Math.floor(al() * 3)], w = 0.2 + al() * 0.12
      if (face === 'frente' || face === 'fundo') {
        const u = -W + 0.2 + al() * (2 * W - 0.4); if (!livre(face, u, v)) continue
        P.caixa(cor, u, v, face === 'frente' ? z1 + 0.006 : z0 - 0.006, w, 0.075, 0.012)
      } else {
        const u = z0 + 0.2 + al() * (prof - 0.4); if (!livre(face, u, v)) continue
        P.caixa(cor, face === 'esq' ? -W - 0.006 : W + 0.006, v, u, 0.012, 0.075, w)
      }
    }
  }
  P.mat('tijolo')
  // pilastras de tijolo nas pontas e entre as portas; e na face dos fundos
  for (const x of [-W + 0.12, -1.2, 1.2, W - 0.12]) {
    P.caixa(C.tijolo[2], x, (H - 0.04) / 2 + 0.02, z1 + 0.05, 0.26, H - 0.12, 0.1)
    P.caixa(C.tijolo[2], x, (H - 0.04) / 2 + 0.02, z0 - 0.02, 0.26, H - 0.12, 0.05)
  }
  P.mat('liso')
  // portas de correr no lado da doca: vão escuro, folhas, trilho e batentes
  for (const x of portasX) {
    P.caixa(C.vao, x, 1.3, z1 + 0.012, 1.3, 1.5, 0.024) // vão, de Y 0,55 a 2,05
    P.caixa(C.esquadria, x, 2.08, z1 + 0.03, 1.46, 0.08, 0.06) // verga
    for (const s of [-1, 1]) P.caixa(C.esquadria, x + s * 0.69, 1.3, z1 + 0.03, 0.07, 1.56, 0.06)
    P.caixa(C.porta, x + (x < 0 ? -0.3 : 0.3) * 0, 1.27, z1 + 0.06, 0.7, 1.42, 0.05) // folha meio aberta
    P.caixa(C.esquadria, x + 0.0, 1.27, z1 + 0.09, 0.05, 1.4, 0.02) // friso da folha
    P.caixa(C.borracha, x + 0.1, 2.22, z1 + 0.08, 1.7, 0.04, 0.04) // trilho da porta de correr
    P.caixa(C.borracha, x + (x < 0 ? 0.38 : -0.38), 1.25, z1 + 0.1, 0.03, 0.1, 0.03) // puxador
    for (const y of [0.78, 1.27, 1.76]) P.caixa(C.borracha, x, y, z1 + 0.088, 0.66, 0.035, 0.014) // travessas da folha
  }
  // janelas altas dos fundos e das empenas
  const janela = (x, y, z, ex, ez) => {
    P.caixa(C.esquadria, x, y, z, ex + 0.03, 0.74, ez + 0.03)
    P.caixa(C.vidro, x, y, z, ex > ez ? ex : ex + 0.05, 0.66, ez > ex ? ez : ez + 0.05) // o vidro sai um pouco à frente do batente
    P.caixa(C.esquadria, x, y, z, ex + 0.04, 0.04, ez + 0.04)
    P.caixa(C.esquadria, x, y, z, ex > ez ? 0.03 : ex + 0.045, 0.66, ex > ez ? ez + 0.045 : 0.03) // montante central
    P.mat('concreto')
    P.caixa(C.concreto, x, y - 0.4, z, ex > ez ? ex + 0.14 : ex + 0.06, 0.05, ex > ez ? ez + 0.03 : ez + 0.14) // peitoril
    P.caixa(C.concreto, x, y + 0.4, z, ex > ez ? ex + 0.12 : ex + 0.05, 0.05, ex > ez ? ez + 0.025 : ez + 0.12) // verga
    P.mat('liso')
  }
  for (const x of [-2.8, -1, 1, 2.8]) janela(x, 1.65, z0 - 0.012, 0.6, 0.024)
  P.caixa(C.porta, 3.3, 1.0, z0 - 0.02, 0.8, 1.7, 0.04) // porta de serviço dos fundos
  P.caixa(C.esquadria, 3.3, 1.9, z0 - 0.03, 0.9, 0.07, 0.04)
  for (const s of [-1, 1]) janela(s * (W + 0.012), 1.62, zc, 0.024, 0.64)

  // ---------- Telhado ----------
  const R = lote('telhado')
  R.mat('chapa')
  const meia = 1.36, subida = 0.72, ang = Math.atan2(subida, meia), comp = Math.hypot(meia, subida), tx = 2 * 3.99 // 7,98
  const yR = H + subida + 0.04
  for (const s of [-1, 1]) {
    const cz = zc + s * meia / 2
    R.caixa(C.telha, 0, H + subida / 2 + 0.04, cz, tx, 0.08, comp, s * ang, 0, 0) // chapa da água
    for (let x = -3.75; x <= 3.76; x += 0.3) R.caixa(C.telhaEscura, x, H + subida / 2 + 0.085, cz, 0.05, 0.04, comp - 0.04, s * ang, 0, 0) // nervuras da telha
    R.caixa(C.concreto, 0, H + 0.02, zc + s * (meia + 0.0), tx, 0.05, 0.06) // beiral (platibanda)
  }
  R.caixa(C.telhaEscura, 0, yR + 0.04, zc, tx - 0.1, 0.08, 0.16) // cumeeira
  P.mat('liso')
  P.caixa(C.telhaEscura, 0, H - 0.04, zc + meia + 0.035, tx - 0.2, 0.06, 0.07) // calha da frente
  for (const sx of [-1, 1]) P.caixa(C.telhaEscura, sx * (W + 0.035), (H - 0.1) / 2 + 0.18, z0 + 0.12, 0.06, H - 0.3, 0.06) // tubos de queda nos fundos
  // lanternim (ventilação) sobre a cumeeira, com venezianas
  R.caixa(C.telhaEscura, 0, yR + 0.17, zc, 6.0, 0.22, 0.62)
  R.caixa(C.telha, 0, yR + 0.3, zc, 6.2, 0.04, 0.78) // tampa (topo em Y 3,45)
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) R.caixa(C.esquadria, 0, yR + 0.1 + k * 0.045, zc + s * 0.318, 5.8, 0.012, 0.025)
  // chaminés de ventilação
  for (const x of [-3.5, 3.5]) { R.cilindro(C.telhaEscura, x, yR + 0.16, zc, 0.11, 0.3); R.cilindro(C.telha, x, yR + 0.32, zc, 0.15, 0.03) }

  // ---------- Doca ----------
  const D = lote('doca')
  D.mat('concreto')
  const { z0: d0, z1: d1, topo } = ARMAZEM.doca
  D.caixa(C.concreto, 0, topo / 2 - 0.02, (d0 + d1) / 2, 7.6, topo - 0.04, d1 - d0 - 0.04) // plataforma
  D.caixa(C.concreto, 0, topo - 0.02, (d0 + d1) / 2, 7.64, 0.04, d1 - d0) // laje (topo em Y 0,55)
  D.caixa(C.borracha, 0, topo - 0.12, d1 - 0.015, 7.6, 0.24, 0.03) // protetores de borracha na borda
  for (const x of [-3.2, -0.8, 0.8, 3.2]) D.caixa(C.borracha, x, topo - 0.1, d1 - 0.02, 0.3, 0.3, 0.04)
  for (const s of [-1, 1]) D.caixa(C.concreto, s * 3.905, 0.135, (d0 + d1) / 2, 0.17, 0.27, 0.5) // degrau nas duas pontas da doca
  // marquise (cobertura) sobre a doca, com postes e mãos-francesas
  D.caixa(C.telha, 0, H + 0.0, (d0 + d1) / 2 + 0.0, 7.9, 0.06, d1 - d0 + 0.0)
  for (const x of [-3.9, -1.2, 1.2, 3.9]) {
    D.caixa(C.esquadria, x, (H - 0.04) / 2 + 0.2, d1 - 0.12, 0.09, H - 0.34, 0.09) // poste (de Y 0,55 a 2,4)
    D.caixa(C.esquadria, x, H - 0.2, d1 - 0.5, 0.05, 0.05, 0.75, 0.55) // mão-francesa
  }
  D.caixa(C.esquadria, 0, H - 0.04, d1 - 0.12, 7.9, 0.07, 0.07) // viga da frente

  // ---------- Carga ----------
  const K = lote('carga')
  // [x, base acima da laje, z, largura, altura, profundidade, cor]
  const caixotes = [
    [-3.2, 0, 1.45, 0.6, 0.45, 0.5, 0], [-3.2, 0.45, 1.45, 0.48, 0.2, 0.4, 0], [-2.55, 0, 1.35, 0.5, 0.4, 0.55, 1],
    [-1.55, 0, 1.4, 0.7, 0.55, 0.55, 2], [-1.55, 0.55, 1.4, 0.5, 0.3, 0.45, 0], [-0.4, 0, 1.5, 0.45, 0.35, 0.4, 1],
    [1.55, 0, 1.38, 0.65, 0.55, 0.6, 2], [2.25, 0, 1.5, 0.55, 0.45, 0.45, 0], [3.1, 0, 1.4, 0.6, 0.45, 0.6, 1], [3.1, 0.45, 1.4, 0.45, 0.35, 0.5, 2]
  ]
  for (const [x, base, z, w, h, d, c] of caixotes) {
    K.caixa(C.madeira[c], x, topo + base + h / 2, z, w, h, d)
    K.caixa(C.esquadria, x, topo + base + h / 2, z, w + 0.012, 0.03, d + 0.012) // cinta clara
  }
  for (const [x, z, c] of [[0.35, 1.55, 0], [0.7, 1.5, 1], [0.55, 1.22, 2], [-2.0, 1.55, 1]]) {
    K.cilindro(C.barril[c], x, topo + 0.2, z, 0.14, 0.4)
    K.cilindro(C.borracha, x, topo + 0.14, z, 0.145, 0.025); K.cilindro(C.borracha, x, topo + 0.3, z, 0.145, 0.025)
  }

  const g = new THREE.Group(); g.name = 'armazem'
  g.add(P.fechar(), R.fechar(), D.fechar(), K.fechar())
  return g
}
