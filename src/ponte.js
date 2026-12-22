// Ponte metálica de treliças para uma reta de 12 unidades no eixo X. Só 'three'; sem DOM, trilhos nem rio.
//
// Origem no centro da ponte, no nível do chão (Y 0), eixo da via em X. Os trilhos existentes ficam em Y 0,18 e
// NÃO fazem parte do modelo. O tabuleiro tem o topo em Y −0,01 e todo o resto fica fora da passagem livre:
//   passagem livre  X ±6, Z ±1, Y 0 a 2,65: nenhuma peça entra nela
//   treliças        nos dois lados, em |Z| 1,78 a 1,95, com travessas e contraventamento de topo só acima de Y 2,75
//   tabuleiro       laje de Z ±1,6 com topo em Y −0,01 e estrutura por baixo, até Y −0,84
//   pilares         dois pares sob o tabuleiro (X ±3,9) e encontros nas pontas, descendo até Y −3
// Medidas totais: X ±6, Z ±1,955, Y de −3 a 3,03.
// Grupos filhos: 'tabuleiro', 'trelicas' e 'pilares' (cada um com poucas InstancedMesh).
import * as THREE from 'three'
import { materialObra } from './texturas-obra.js'

export const PONTE = Object.freeze({
  comprimento: 12, largura: 4, topoTabuleiro: -0.01, fundo: -3,
  passagem: Object.freeze({ x: 6, z: 1, yMin: 0, yMax: 2.65 }),
  // retângulo (no plano XZ) e profundidade para recortar o terreno por baixo da ponte
  recorte: Object.freeze({ x: 6, z: 2.2, profundidade: -3 })
})
export const CORES = Object.freeze({
  aco: 0x5b7184, acoEscuro: 0x37444f, concreto: 0x9a968c, concretoEscuro: 0x77746c, lastro: 0x6b6258
})

let geos
const geometrias = () => geos ??= { caixa: new THREE.BoxGeometry(1, 1, 1), cilindro: new THREE.CylinderGeometry(1, 1, 1, 20) }
const material = new THREE.MeshStandardMaterial({ roughness: 0.66, metalness: 0.28 })
// Concreto dos pilares e encontros: textura procedural triplanar (juntas de fôrma, furos, manchas) e marca de umidade na altura da água do rio (Y −2,5).
let concretoMat
const materialConcreto = () => concretoMat ??= materialObra({ tipo: 'concreto', ladrilho: 2.4, roughness: 0.92, metalness: 0, agua: { y: -2.5, faixa: 0.55 } })

function criarLote(nome) {
  const { caixa, cilindro } = geometrias()
  const lotes = new Map([[caixa, []], [cilindro, []]]), o = new THREE.Object3D()
  const lotesC = new Map([[caixa, []], [cilindro, []]]) // peças de concreto: material com textura
  let concr = false
  const por = (geo, hex, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
    o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.updateMatrix()
    ;(concr ? lotesC : lotes).get(geo).push([o.matrix.clone(), hex])
  }
  return {
    // viga centrada em (x,y,z) com tamanho (w,h,d)
    caixa: (hex, x, y, z, w, h, d) => por(caixa, hex, x, y, z, w, h, d),
    // barra no plano XY (treliças), na profundidade z, de (x1,y1) a (x2,y2); e é a altura da seção e t a espessura em Z
    barraXY: (hex, x1, y1, x2, y2, z, e, t) =>
      por(caixa, hex, (x1 + x2) / 2, (y1 + y2) / 2, z, Math.hypot(x2 - x1, y2 - y1), e, t, 0, 0, Math.atan2(y2 - y1, x2 - x1)),
    // barra no plano XZ (contraventamentos), na altura y, de (x1,z1) a (x2,z2); e é a espessura em Y e t em planta
    barraXZ: (hex, x1, z1, x2, z2, y, e, t) =>
      por(caixa, hex, (x1 + x2) / 2, y, (z1 + z2) / 2, Math.hypot(x2 - x1, z2 - z1), e, t, 0, -Math.atan2(z2 - z1, x2 - x1), 0),
    coluna: (hex, x, y, z, r, h) => por(cilindro, hex, x, y, z, r, h, r),
    concreto(v = true) { concr = v },
    fechar() {
      const g = new THREE.Group(); g.name = nome
      const c = new THREE.Color()
      for (const [mapa, mat] of [[lotes, material], [lotesC, materialConcreto()]]) for (const [geo, lista] of mapa) {
        if (!lista.length) continue
        const m = new THREE.InstancedMesh(geo, mat, lista.length)
        lista.forEach(([mat, hex], i) => { m.setMatrixAt(i, mat); m.setColorAt(i, c.set(hex)) })
        m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true
        m.computeBoundingBox(); m.computeBoundingSphere()
        m.castShadow = true; m.receiveShadow = true
        g.add(m)
      }
      return g
    }
  }
}

export function criarPonte() {
  const { aco, acoEscuro, concreto, concretoEscuro, lastro } = CORES
  const painel = 1.5, yb = -0.5, yt = 2.9, zt = 1.86 // painéis de 1,5; banzos inferior e superior; Z das treliças

  // Tabuleiro: laje, lastro, longarinas, transversinas e contraventamento em X por baixo.
  const T = criarLote('tabuleiro')
  T.caixa(acoEscuro, 0, -0.2, 0, 12, 0.34, 3.2) // laje (de −0,37 a −0,03)
  T.caixa(lastro, 0, -0.02, 0, 12, 0.02, 2.2) // lastro por cima da laje (de −0,03 a −0,01)
  for (const z of [-1.55, 1.55]) T.caixa(acoEscuro, 0, -0.06, z, 12, 0.1, 0.1) // frisos de borda (topo em −0,01)
  for (const z of [-1.2, -0.4, 0.4, 1.2]) T.caixa(aco, 0, -0.5, z, 11.8, 0.3, 0.12) // longarinas
  for (let i = 0; i <= 8; i++) T.caixa(aco, -5.8 + i * 1.45, -0.62, 0, 0.14, 0.36, 3.34) // transversinas
  for (let i = 0; i < 8; i++) {
    const x1 = -5.8 + i * 1.45, x2 = x1 + 1.45
    T.barraXZ(acoEscuro, x1, -1.55, x2, 1.55, -0.82, 0.06, 0.1)
    T.barraXZ(acoEscuro, x1, 1.55, x2, -1.55, -0.82, 0.06, 0.1)
  }

  // Treliças Pratt dos dois lados: 8 painéis de 1,5 entre X −6 e 6.
  const R = criarLote('trelicas')
  for (const s of [-1, 1]) {
    const z = s * zt
    R.caixa(aco, 0, yb, z, 12, 0.18, 0.14) // banzo inferior
    R.caixa(aco, 0, yt, z, 12, 0.2, 0.16) // banzo superior
    for (let i = 0; i <= 8; i++) {
      const ponta = i === 0 || i === 8, x = -6 + i * painel + (i === 0 ? 0.07 : i === 8 ? -0.07 : 0)
      R.caixa(ponta ? acoEscuro : aco, x, (yb + yt) / 2, z, ponta ? 0.14 : 0.12, yt - yb, 0.14) // montantes
    }
    for (let i = 0; i < 8; i++) { // diagonais descendo para o centro (Pratt)
      const x1 = -6 + i * painel + (i === 0 ? 0.14 : 0), x2 = -6 + (i + 1) * painel - (i === 7 ? 0.14 : 0)
      if (i < 4) R.barraXY(acoEscuro, x1, yt, x2, yb, z, 0.09, 0.1)
      else R.barraXY(acoEscuro, x1, yb, x2, yt, z, 0.09, 0.1)
    }
    for (let i = 0; i <= 8; i++) { // chapas de nó
      const x = -6 + i * painel + (i === 0 ? 0.16 : i === 8 ? -0.16 : 0)
      R.caixa(acoEscuro, x, yb, z, 0.3, 0.26, 0.17)
      R.caixa(acoEscuro, x, yt, z, 0.3, 0.26, 0.19)
    }
  }
  for (let i = 1; i < 8; i++) R.caixa(acoEscuro, -6 + i * painel, yt, 0, 0.1, 0.12, 3.6) // travessas de topo (Y ≥ 2,84)
  for (let i = 0; i < 8; i++) { // contraventamento em X no topo (Y ≥ 2,75)
    const x1 = -6 + i * painel + (i === 0 ? 0.06 : 0), x2 = -6 + (i + 1) * painel - (i === 7 ? 0.06 : 0)
    R.barraXZ(acoEscuro, x1, -1.78, x2, 1.78, yt - 0.1, 0.06, 0.1)
    R.barraXZ(acoEscuro, x1, 1.78, x2, -1.78, yt - 0.1, 0.06, 0.1)
  }

  // Pilares: dois pares sob o tabuleiro e encontros nas pontas. Tudo abaixo de Y −0,84.
  const P = criarLote('pilares'); P.concreto()
  for (const x of [-3.9, 3.9]) {
    P.caixa(concretoEscuro, x, -1.1, 0, 1.0, 0.5, 3.0) // cabeçote (de −1,35 a −0,85)
    for (const z of [-1.0, 1.0]) {
      P.coluna(concreto, x, -2.15, z, 0.3, 1.6) // coluna redonda (de −2,95 a −1,35)
      P.caixa(concretoEscuro, x, -2.88, z, 1.1, 0.24, 1.1) // sapata (de −3 a −2,76)
    }
    P.caixa(concreto, x, -2.15, 0, 0.3, 1.6, 0.16) // parede de travamento entre as colunas
  }
  for (const s of [-1, 1]) {
    P.caixa(concreto, s * 5.6, -1.4, 0, 0.8, 1.1, 3.0) // encontro (X de ±5,2 a ±6; de −1,95 a −0,85)
    P.caixa(concretoEscuro, s * 5.5, -2.5, 0, 1.0, 1.0, 3.2) // sapata do encontro (X de ±5 a ±6; de −3 a −2)
  }

  const grupo = new THREE.Group(); grupo.name = 'ponte'
  grupo.add(T.fechar(), R.fechar(), P.fechar())
  return grupo
}
