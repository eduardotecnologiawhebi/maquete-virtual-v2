// Painel de instrumentos da cabine, em coordenadas locais da locomotiva.
// Módulo independente: só depende de 'three'. Sem DOM, sem luzes, sem texturas, sem transparência.
//
// A câmera da cabine fica em (-1.48, 1.51, 0) olhando para -X, então o painel fica à frente dela
// com a face voltada para +X, dentro de X -1.82..-1.67, Y 1.15..1.37 e Z -0,40..0,40.
// Visto da câmera, o lado direito da tela é -Z.
import * as THREE from 'three'

export const LIMITES = Object.freeze({ x: [-1.82, -1.67], y: [1.15, 1.37], z: [-0.4, 0.4] })
export const CAMERA = Object.freeze([-1.48, 1.51, 0])
export const VELOCIDADE_MAXIMA = 40
const ARCO = 135 * Math.PI / 180 // o ponteiro vai de −135° (0 km/h) a +135° (40 km/h), no sentido horário

// Cada locomotiva tem a sua cor de friso (a mesma `gold` de `engines` em models.js) e um tom de painel.
const TIPOS = [
  { friso: 0xe5402a, corpo: 0x26343f, capota: 0x1b262e }, // 0 · EMD SD40-2
  { friso: 0xf4c325, corpo: 0x3a2b2c, capota: 0x2a1f20 }, // 1 · GE U28CG
  { friso: 0xf2f3f0, corpo: 0x2f3034, capota: 0x222327 }, // 2 · GE C39-8
  { friso: 0xf0bb2e, corpo: 0x33322e, capota: 0x252420 }, // 3 · EMD FT
  { friso: 0xf6c51f, corpo: 0x23382d, capota: 0x182820 } // 4 · EMD SW1200
]

// Ângulo (em radianos) de um ponteiro para uma velocidade. Fora da faixa ou inválida, fica nos extremos.
export function anguloPonteiro(kmh, maximo = VELOCIDADE_MAXIMA) {
  const v = Number(kmh)
  const f = Number.isFinite(v) ? Math.min(1, Math.max(0, v / maximo)) : 0
  return -ARCO + 2 * ARCO * f
}

// Peças repetidas em instâncias, com cor própria por instância (um material só).
function lote() {
  const grupo = new THREE.Group()
  const lotes = new Map(), aux = new THREE.Object3D(), cor = new THREE.Color()
  const material = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.12 })
  const caixa = new THREE.BoxGeometry(1, 1, 1), cilindro = new THREE.CylinderGeometry(1, 1, 1, 24)
  const pôr = (geo, hex, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
    aux.position.set(x, y, z); aux.scale.set(sx, sy, sz); aux.rotation.set(rx, ry, rz); aux.updateMatrix()
    if (!lotes.has(geo)) lotes.set(geo, [])
    lotes.get(geo).push([aux.matrix.clone(), hex])
  }
  return {
    grupo, material,
    caixa: (hex, x, y, z, sx, sy, sz, rx, ry, rz) => pôr(caixa, hex, x, y, z, sx, sy, sz, rx, ry, rz),
    // cilindro com o eixo no sentido de X: raio r, comprimento c
    disco: (hex, x, y, z, r, c) => pôr(cilindro, hex, x, y, z, r, c, r, 0, 0, Math.PI / 2),
    fechar() {
      for (const [geo, lista] of lotes) {
        const m = new THREE.InstancedMesh(geo, material, lista.length)
        lista.forEach(([matriz, hex], i) => { m.setMatrixAt(i, matriz); m.setColorAt(i, cor.set(hex)) })
        m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true
        m.computeBoundingBox(); m.computeBoundingSphere()
        m.castShadow = false; m.receiveShadow = false
        grupo.add(m)
      }
      return grupo
    }
  }
}

export function criarPainel(tipo) {
  if (!Number.isInteger(tipo) || tipo < 0 || tipo >= TIPOS.length) throw new RangeError('tipo deve ser de 0 a 4')
  const estilo = TIPOS[tipo], L = lote()
  const FACE = -1.70 // plano da frente do painel (voltado para a câmera, em +X)

  // Corpo, capota com viseira sobre os instrumentos e friso colorido da locomotiva.
  L.caixa(estilo.corpo, -1.76, 1.24, 0, 0.12, 0.18, 0.8)
  L.caixa(estilo.capota, -1.7525, 1.35, 0, 0.135, 0.04, 0.8)
  L.caixa(estilo.friso, FACE + 0.001, 1.163, 0, 0.004, 0.012, 0.76)
  L.caixa(0x161c20, -1.76, 1.158, 0, 0.12, 0.016, 0.8) // rodapé escuro

  // Mostrador de agulha: aro, fundo, marcas a cada 5 km/h (as de 10 maiores) e cubo central.
  const mostrador = (z, y, r, nome, ponteiro = true) => {
    L.disco(0xb9bdbd, FACE - 0.002, y, z, r + 0.007, 0.008)
    L.disco(0x10151a, FACE - 0.0, y, z, r, 0.006)
    for (let k = 0; k <= 8; k++) {
      const phi = -ARCO + 2 * ARCO * k / 8, maior = k % 2 === 0
      const raio = r * (maior ? 0.78 : 0.82), comp = r * (maior ? 0.24 : 0.14)
      L.caixa(maior ? 0xf4f0de : 0xb6b3a6, FACE + 0.0075, y + raio * Math.cos(phi), z - raio * Math.sin(phi), 0.003, comp, maior ? 0.005 : 0.0035, -phi)
    }
    L.disco(0x2a3034, FACE + 0.011, y, z, r * 0.14, 0.006)
    return { z, y, r, nome }
  }
  const grande = mostrador(0, 1.255, 0.075, 'ponteiro-velocidade')
  const esforco = mostrador(0.185, 1.262, 0.05, 'ponteiro-esforco')
  const pressao = mostrador(-0.185, 1.262, 0.05, 'ponteiro-pressao')
  // O terceiro mostrador (pressão de freio) é só decorativo: ponteiro fixo, dentro do lote.
  { const phi = anguloPonteiro(29); L.caixa(0xd8b46a, FACE + 0.0085, pressao.y + 0.019 * Math.cos(phi), pressao.z - 0.019 * Math.sin(phi), 0.003, 0.05 * 0.62, 0.0045, -phi) }

  // Molduras das luzes e das chaves.
  for (const y of [1.305, 1.25, 1.195]) L.disco(0x1a2024, FACE - 0.001, y, 0.335, 0.024, 0.006)
  for (const y of [1.3, 1.205]) {
    L.caixa(0x1a2024, FACE - 0.001, y, -0.335, 0.008, 0.05, 0.05)
    L.disco(0x9ea3a3, FACE + 0.0035, y, -0.335, 0.014, 0.007)
  }
  const grupo = L.fechar()
  grupo.name = 'painel'

  // Partes móveis: três luzes, dois ponteiros e duas chaves. Nunca criadas de novo.
  const luz = (nome, y, apagada, acesa) => {
    const mat = new THREE.MeshStandardMaterial({ color: apagada, emissive: acesa, emissiveIntensity: 0, roughness: 0.4, metalness: 0 })
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.008, 16), mat)
    m.rotation.z = Math.PI / 2; m.position.set(FACE + 0.0015, y, 0.335); m.name = nome
    mat.userData.acesa = new THREE.Color(acesa); mat.userData.apagada = new THREE.Color(apagada)
    grupo.add(m); return m
  }
  const luzes = {
    farol: luz('luz-farol', 1.305, 0x5a5640, 0xfff1b0),
    re: luz('luz-re', 1.25, 0x5a3a1c, 0xffa030),
    movimento: luz('luz-movimento', 1.195, 0x1e4a2a, 0x40ff7a)
  }
  const agulhaMat = new THREE.MeshStandardMaterial({ color: 0xff4a2a, roughness: 0.5, metalness: 0.05 })
  const agulhaGeo = new THREE.BoxGeometry(0.004, 1, 0.005)
  const agulha = ({ z, y, r, nome }) => {
    const pivo = new THREE.Group(); pivo.name = nome; pivo.position.set(FACE + 0.0105, y, z)
    const haste = new THREE.Mesh(agulhaGeo, agulhaMat)
    const comp = r * 0.86; haste.scale.y = comp; haste.position.y = comp / 2 - r * 0.1
    pivo.add(haste); grupo.add(pivo); return pivo
  }
  const pGrande = agulha(grande), pEsforco = agulha(esforco)
  const chaveMat = new THREE.MeshStandardMaterial({ color: 0xd8dcdc, roughness: 0.35, metalness: 0.5 })
  const chaveGeo = new THREE.BoxGeometry(0.02, 0.007, 0.007)
  const chave = (nome, y) => {
    const pivo = new THREE.Group(); pivo.name = nome; pivo.position.set(FACE + 0.007, y, -0.335)
    const alavanca = new THREE.Mesh(chaveGeo, chaveMat); alavanca.position.x = 0.0095
    pivo.add(alavanca); grupo.add(pivo); return pivo
  }
  const cFarol = chave('chave-farol', 1.3), cSentido = chave('chave-sentido', 1.205)

  const acender = (m, ligado) => {
    const mat = m.material
    mat.emissiveIntensity = ligado ? 2.2 : 0
    mat.color.copy(ligado ? mat.userData.acesa : mat.userData.apagada)
  }
  // kmh: velocidade em km/h; farois: faróis ligados; re: locomotiva em marcha à ré.
  function atualizar(kmh, farois = false, re = false) {
    const v = Number.isFinite(Number(kmh)) ? Math.min(VELOCIDADE_MAXIMA, Math.max(0, Number(kmh))) : 0
    pGrande.rotation.x = -anguloPonteiro(v)
    // "esforço" (amperímetro): marcha lenta com o trem parado e sobe com a velocidade, até 85% do arco
    pEsforco.rotation.x = -anguloPonteiro(4 + v * 0.85)
    acender(luzes.farol, !!farois); acender(luzes.re, !!re); acender(luzes.movimento, v > 0.5)
    cFarol.rotation.z = farois ? 0.5 : -0.5 // chave para cima = ligada
    cSentido.rotation.z = re ? -0.5 : 0.5 // para cima = frente
  }
  atualizar(0, false, false)
  return { grupo, atualizar }
}
