// Cancela de passagem de nível: braço listrado que gira, caixa de mecanismo e duas luzes vermelhas.
// Só 'three'; sem DOM, sem luzes dinâmicas, sem texturas. Nada é alocado em atualizar().
//
// Coordenadas: a via corre em X, a estrada em Z, a origem é o centro do cruzamento, no chão (Y 0).
//   pivô do braço: X −1,7, Y 1,0, Z 1,7; eixo de rotação em Z (o braço gira no plano Z = 1,7)
//   braço fechado: paralelo ao trilho (ao longo de +X), atravessando a faixa da estrada de X −1,7 a 0,5
//   aberto: levantado até 80° (a ponta sobe a Y 3,17)
// Esta é a cancela do lado +Z. Para o outro lado, o Codex a espelha (rotation.y = π e posição oposta).
// O corredor da via, |Z| < 1,2, fica livre em qualquer abertura: todas as peças ficam em Z ≥ 1,45.
import * as THREE from 'three'

export const CANCELA = Object.freeze({
  pivo: Object.freeze({ x: -1.7, y: 1.0, z: 1.7 }), comprimento: 2.2, anguloAberta: 80 * Math.PI / 180,
  corredorLivre: 1.2
})
const P = CANCELA.pivo, ARM = CANCELA.comprimento

let geos
const geometrias = () => geos ??= {
  caixa: new THREE.BoxGeometry(1, 1, 1), cilindro: new THREE.CylinderGeometry(1, 1, 1, 16), lente: new THREE.CylinderGeometry(0.075, 0.075, 0.04, 16)
}
const material = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.12 })
const INTENSIDADE = 1.8

function lote(geoMap) {
  const lotes = new Map([...geoMap].map(g => [g, []])), o = new THREE.Object3D()
  return {
    por: (geo, hex, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
      o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.updateMatrix()
      lotes.get(geo).push([o.matrix.clone(), hex])
    },
    fechar(destino) {
      const c = new THREE.Color()
      for (const [geo, lista] of lotes) {
        if (!lista.length) continue
        const m = new THREE.InstancedMesh(geo, material, lista.length)
        lista.forEach(([mat, hex], i) => { m.setMatrixAt(i, mat); m.setColorAt(i, c.set(hex)) })
        m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true
        m.computeBoundingBox(); m.computeBoundingSphere(); m.castShadow = true; m.receiveShadow = true
        destino.add(m)
      }
    }
  }
}

export function criarCancela() {
  const { caixa, cilindro, lente } = geometrias()
  const aco = 0x5d646a, escuro = 0x24272a, concreto = 0xa8a39a, vermelho = 0xd32f2f, branco = 0xf1eee6, amarelo = 0xe2b21e
  const grupo = new THREE.Group(); grupo.name = 'cancela'

  // ---------- Parte fixa: base, caixa do mecanismo, cubo do pivô, cabeça das luzes ----------
  const F = lote([caixa, cilindro])
  const cx = (...a) => F.por(caixa, ...a), cz = (hex, x, y, z, r, c) => F.por(cilindro, hex, x, y, z, r, c, r, Math.PI / 2, 0, 0) // cilindro com o eixo em Z
  cx(concreto, P.x, 0.05, 2.05, 0.7, 0.1, 0.7) // base
  cx(aco, P.x, 0.65, 2.0, 0.5, 1.1, 0.42) // caixa do mecanismo (de Y 0,1 a 1,2; Z 1,79 a 2,21)
  cx(escuro, P.x, 1.22, 2.0, 0.54, 0.05, 0.46) // tampa
  cx(escuro, P.x + 0.255, 0.65, 1.795, 0.02, 0.7, 0.02) // quina escura
  cz(escuro, P.x, P.y, 1.775, 0.11, 0.1) // cubo do pivô, entre a caixa e o plano do braço (Z 1,725 a 1,825)
  cz(aco, P.x, P.y, 1.73, 0.055, 0.06) // eixo
  cx(escuro, P.x, 1.55, 2.0, 0.62, 0.3, 0.2) // cabeça das luzes (de Y 1,4 a 1,7; Z 1,9 a 2,1)
  cx(aco, P.x, 1.37, 2.0, 0.1, 0.26, 0.1) // coluna da cabeça
  for (const dx of [-0.15, 0.15]) cx(escuro, P.x + dx, 1.655, 2.15, 0.18, 0.03, 0.18) // visores
  cx(amarelo, P.x, 0.2, 1.79, 0.34, 0.07, 0.015) // faixa de aviso na caixa (sem texto)
  F.fechar(grupo)

  // ---------- Braço: pivô em P, listras vermelhas e brancas e contrapeso, em um subgrupo que gira ----------
  const braco = new THREE.Group(); braco.name = 'braco'
  braco.position.set(P.x, P.y, P.z)
  const B = lote([caixa])
  const seg = ARM / 8
  for (let i = 0; i < 8; i++) B.por(caixa, i % 2 ? branco : vermelho, (i + 0.5) * seg, 0, 0, seg + 0.002, 0.09, 0.05)
  B.por(caixa, escuro, -0.17, 0, 0, 0.34, 0.12, 0.06) // cauda com contrapeso
  B.por(caixa, aco, -0.17, 0, 0.0, 0.34, 0.03, 0.065) // chapa da cauda
  B.por(caixa, vermelho, ARM - 0.03, 0.0, 0.0, 0.03, 0.11, 0.055) // ponteira
  B.fechar(braco)

  // ---------- Luzes: duas lentes com material próprio, acesas enquanto a cancela não está aberta ----------
  const lentes = [-0.15, 0.15].map((dx, i) => {
    const mat = new THREE.MeshStandardMaterial({ color: 0x4a1210, emissive: 0xff2a1a, emissiveIntensity: 0, roughness: 0.3, metalness: 0 })
    mat.userData.acesa = new THREE.Color(0xe53a2a); mat.userData.apagada = new THREE.Color(0x4a1210)
    const m = new THREE.Mesh(lente, mat); m.name = 'luz-' + (i + 1)
    m.rotation.x = Math.PI / 2; m.position.set(P.x + dx, 1.55, 2.12) // eixo em Z, voltada para +Z (para a estrada)
    return m
  })
  grupo.add(braco, ...lentes)

  const acender = (m, ligada) => {
    m.material.emissiveIntensity = ligada ? INTENSIDADE : 0
    m.material.color.copy(ligada ? m.material.userData.acesa : m.material.userData.apagada)
  }
  // abertura: 0 = fechada (braço paralelo ao trilho), 1 = aberta (braço levantado). Valores fora de [0,1] são
  // limitados e valores não finitos (NaN, Infinity, texto) valem 0 (fechada, o lado seguro). `segundos` é opcional: se vier,
  // as duas luzes se alternam a cada 0,5 s enquanto a cancela não está totalmente aberta; sem ele, ficam fixas.
  function atualizar(abertura, segundos) {
    const a = Number.isFinite(abertura) ? Math.min(1, Math.max(0, abertura)) : 0
    braco.rotation.z = a * CANCELA.anguloAberta
    const ativa = a < 0.999
    const alterna = Number.isFinite(segundos) ? Math.floor(segundos * 2) & 1 : -1
    acender(lentes[0], ativa && alterna !== 1); acender(lentes[1], ativa && alterna !== 0)
    grupo.userData.abertura = a
    return a
  }
  atualizar(1)
  return { grupo, atualizar }
}
