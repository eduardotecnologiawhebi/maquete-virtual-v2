// Sinal luminoso ferroviário de três lentes. Só 'three'; sem DOM, sem luzes dinâmicas, sem texturas.
//
// Origem no centro da base, no chão (Y 0). As lentes olham para +X (o sentido em que o trem se aproxima).
//   X e Z ±0,35, altura até 2,5 (a peça tem 2,32)
// Lentes de cima para baixo: vermelha (pare), amarela (atenção) e verde (livre).
// `definir(aspecto)` acende UMA lente por vez, trocando só a intensidade emissiva de um material próprio de
// cada lente: não cria nem remove peças, materiais ou geometrias, e não usa luzes dinâmicas.
//   'pare' (vermelho), 'atencao' (amarelo), 'livre' (verde). Qualquer outro valor volta para 'pare'.
import * as THREE from 'three'

export const ASPECTOS = Object.freeze(['pare', 'atencao', 'livre'])
export const MEDIDAS = Object.freeze({ meia: 0.35, altura: 2.5 })
const LENTES = Object.freeze({
  pare: { y: 2.0, cor: 0xd63a2c, brilho: 0xff3b2a },
  atencao: { y: 1.7, cor: 0xe6b422, brilho: 0xffc21f },
  livre: { y: 1.4, cor: 0x2fbf5a, brilho: 0x1fd45a }
})
const INTENSIDADE = 1.7, APAGADA = 0.32 // a lente apagada mantém a cor, só mais escura

let geos
const geometrias = () => geos ??= {
  caixa: new THREE.BoxGeometry(1, 1, 1), cilindro: new THREE.CylinderGeometry(1, 1, 1, 20), lente: new THREE.CylinderGeometry(0.095, 0.095, 0.05, 20)
}
const material = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.25 })

export function criarSinal() {
  const { caixa, cilindro, lente } = geometrias()
  const lotes = new Map([[caixa, []], [cilindro, []]]), o = new THREE.Object3D()
  const por = (geo, hex, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
    o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.updateMatrix()
    lotes.get(geo).push([o.matrix.clone(), hex])
  }
  const cx = (hex, x, y, z, w, h, d) => por(caixa, hex, x, y, z, w, h, d)
  const cil = (hex, x, y, z, r, h) => por(cilindro, hex, x, y, z, r, h, r)
  const aco = 0x6c7378, preto = 0x1c1f22, concreto = 0xa8a39a, claro = 0xd6d2c6

  // Base de concreto, flange e poste.
  cx(concreto, 0, 0.1, 0, 0.5, 0.2, 0.5)
  cil(aco, 0, 0.23, 0, 0.12, 0.06)
  cil(aco, 0, 0.7, 0, 0.045, 1.0) // poste (de Y 0,2 a 1,2)
  // Escada atrás do poste (lado −X): longarinas, degraus e fixações.
  for (const z of [-0.09, 0.09]) cx(aco, -0.17, 0.72, z, 0.025, 0.95, 0.025)
  for (let k = 0; k < 5; k++) cx(aco, -0.17, 0.34 + k * 0.2, 0, 0.022, 0.022, 0.2)
  for (const y of [0.4, 0.78, 1.1]) for (const z of [-0.09, 0.09]) cx(aco, -0.105, y, z, 0.13, 0.022, 0.022)
  // Cabeça: caixa preta com tampa, três viseiras (capelo e abas) e fundo de contraste ao redor de cada lente.
  cx(preto, 0, 1.74, 0, 0.24, 1.08, 0.28)
  cx(aco, 0, 2.31, 0, 0.3, 0.03, 0.34) // tampa (topo em Y 2,325)
  for (const { y } of Object.values(LENTES)) {
    cx(claro, 0.121, y, 0, 0.004, 0.25, 0.2) // placa clara de fundo
    cx(preto, 0.22, y + 0.115, 0, 0.19, 0.025, 0.22) // capelo
    for (const z of [-0.112, 0.112]) cx(preto, 0.22, y, z, 0.19, 0.2, 0.02) // abas laterais
  }
  const grupo = new THREE.Group(); grupo.name = 'sinal'
  const cor = new THREE.Color()
  for (const [geo, lista] of lotes) {
    const m = new THREE.InstancedMesh(geo, material, lista.length)
    lista.forEach(([mat, hex], i) => { m.setMatrixAt(i, mat); m.setColorAt(i, cor.set(hex)) })
    m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true
    m.computeBoundingBox(); m.computeBoundingSphere()
    m.castShadow = true; m.receiveShadow = true
    grupo.add(m)
  }

  // As três lentes: cada uma com o seu material, para acender uma sem mexer nas outras.
  const lentes = {}
  for (const [nome, { y, cor: hex, brilho }] of Object.entries(LENTES)) {
    const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex).multiplyScalar(APAGADA), emissive: brilho, emissiveIntensity: 0, roughness: 0.3, metalness: 0 })
    const m = new THREE.Mesh(lente, mat); m.name = 'lente-' + nome
    m.rotation.z = Math.PI / 2; m.position.set(0.14, y, 0) // eixo em X, voltada para +X
    mat.userData.acesa = new THREE.Color(hex); mat.userData.apagada = new THREE.Color(hex).multiplyScalar(APAGADA)
    grupo.add(m); lentes[nome] = m
  }

  let atual = null
  function definir(aspecto) {
    const alvo = ASPECTOS.includes(aspecto) ? aspecto : 'pare'
    for (const nome of ASPECTOS) {
      const mat = lentes[nome].material, ligada = nome === alvo
      mat.emissiveIntensity = ligada ? INTENSIDADE : 0
      mat.color.copy(ligada ? mat.userData.acesa : mat.userData.apagada)
    }
    atual = alvo; grupo.userData.aspecto = alvo
    return alvo
  }
  definir('pare')
  return { grupo, definir }
}
