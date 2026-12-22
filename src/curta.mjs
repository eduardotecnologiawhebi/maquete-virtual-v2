// Ponte CURTA de treliças para o Riacho e montagem completa (água + pontes). Só 'three' e curso/riacho do Riacho; sem DOM.
//
// criarPonteCurta(vao) → THREE.Group 'ponte-curta' em coordenadas locais da ponte (como ponte.js): origem no centro, nível do chão Y 0,
//   eixo da via em X. `vao` = largura do corredor (4 a 6); o comprimento é vao + 2 × 0,8 (encontros sobre o chão): 5,6 / 6,6 / 7,6.
//   MESMA seção da ponte longa: passagem livre X ±comprimento/2, Z ±1, Y 0 a 2,65 (nenhuma peça entra); treliças em Z ±1,86 (banzo superior
//   a 2,9), tabuleiro de largura 3,2 com topo em Y −0,01, estrutura até −0,84. Os trilhos e o gabarito dos vagões NÃO encolhem.
//   Vão livre: sem pilares na água. Dois encontros de concreto no limite do corredor fecham o degrau entre o chão (0) e a margem baixa
//   sob a ponte (−1,0), sem tocar a passagem. `grupo.userData` = { comprimento, vao, passagem, topoTabuleiro, liberar() }.
//
// montarRiacho(track, curso, leve = false) → { grupo, atualizar(dt), liberar(), info }
//   grupo 'riacho-pontes': 'riacho' (água, margens, pedras, plantas de agua/riacho.mjs) + 'ponte-0' / 'ponte-1' posicionadas em
//   curso.pontes[i] (x, z, rotation.y = yaw + π, igual a bridge.js). `liberar` descarta tudo o que é próprio e é idempotente.
//   A ponte precisa estar no trilho: a posição (x, z) e o yaw de cada ponte são conferidos contra track.route (RangeError).
import * as THREE from 'three'
import { criarRiacho } from './riacho.mjs'

export const PONTE_CURTA = Object.freeze({
  encontro: 0.8, larguraPista: 3.92, zTrelica: 1.86, yInferior: -0.5, ySuperior: 2.9, topoTabuleiro: -0.01,
  passagem: Object.freeze({ z: 1, yMin: 0, yMax: 2.65 }), vaoMin: 4, vaoMax: 6,
  cores: Object.freeze({ aco: 0x5b7184, acoEscuro: 0x37444f, concreto: 0x9a968c, concretoEscuro: 0x77746c, lastro: 0x6b6258 })
})
export const medidasDaPonteCurta = vao => {
  if (!Number.isFinite(vao) || vao < PONTE_CURTA.vaoMin - 1e-9 || vao > PONTE_CURTA.vaoMax + 1e-9) throw new RangeError(`vão deve estar entre ${PONTE_CURTA.vaoMin} e ${PONTE_CURTA.vaoMax}`)
  const comprimento = +(vao + 2 * PONTE_CURTA.encontro).toFixed(6), paineis = 2 * Math.max(1, Math.round(comprimento / 3))
  return { comprimento, vao, paineis, painel: comprimento / paineis, passagem: { x: comprimento / 2, ...PONTE_CURTA.passagem }, topoTabuleiro: PONTE_CURTA.topoTabuleiro }
}

export function criarPonteCurta(vao = 5) {
  const m = medidasDaPonteCurta(vao), { cores, zTrelica: zt, yInferior: yb, ySuperior: yt } = PONTE_CURTA, L = m.comprimento, h = L / 2, n = m.paineis, pn = m.painel
  const geo = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshStandardMaterial({ roughness: 0.66, metalness: 0.28 })
  const o = new THREE.Object3D()
  const lote = () => {
    const lista = []
    const por = (hex, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.updateMatrix(); lista.push([o.matrix.clone(), hex]) }
    return {
      caixa: (hex, x, y, z, w, hh, d) => por(hex, x, y, z, w, hh, d),
      barraXY: (hex, x1, y1, x2, y2, z, e, t) => por(hex, (x1 + x2) / 2, (y1 + y2) / 2, z, Math.hypot(x2 - x1, y2 - y1), e, t, 0, 0, Math.atan2(y2 - y1, x2 - x1)),
      barraXZ: (hex, x1, z1, x2, z2, y, e, t) => por(hex, (x1 + x2) / 2, y, (z1 + z2) / 2, Math.hypot(x2 - x1, z2 - z1), e, t, 0, -Math.atan2(z2 - z1, x2 - x1), 0),
      fechar(nome) {
        const im = new THREE.InstancedMesh(geo, mat, lista.length), c = new THREE.Color()
        lista.forEach(([mm, hex], i) => { im.setMatrixAt(i, mm); im.setColorAt(i, c.set(hex)) })
        im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.computeBoundingBox(); im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = true; im.name = nome
        return im
      }
    }
  }
  // tabuleiro: laje, lastro, frisos, longarinas, transversinas e contraventamento em X por baixo (topo −0,01, base −0,84)
  const T = lote(), nt = n + 1
  T.caixa(cores.acoEscuro, 0, -0.2, 0, L, 0.34, 3.2); T.caixa(cores.lastro, 0, -0.02, 0, L, 0.02, 2.2)
  for (const z of [-1.55, 1.55]) T.caixa(cores.acoEscuro, 0, -0.06, z, L, 0.1, 0.1)
  for (const z of [-1.2, -0.4, 0.4, 1.2]) T.caixa(cores.aco, 0, -0.5, z, L - 0.2, 0.3, 0.12)
  for (let i = 0; i < nt; i++) T.caixa(cores.aco, -h + 0.1 + i * (L - 0.2) / n, -0.62, 0, 0.14, 0.36, 3.34)
  for (let i = 0; i < n; i++) { const x1 = -h + 0.1 + i * (L - 0.2) / n, x2 = x1 + (L - 0.2) / n; T.barraXZ(cores.acoEscuro, x1, -1.55, x2, 1.55, -0.82, 0.06, 0.1); T.barraXZ(cores.acoEscuro, x1, 1.55, x2, -1.55, -0.82, 0.06, 0.1) }
  // treliças Pratt: n painéis (par); diagonais descem para o centro
  const R = lote()
  for (const s of [-1, 1]) {
    const z = s * zt
    R.caixa(cores.aco, 0, yb, z, L, 0.18, 0.14); R.caixa(cores.aco, 0, yt, z, L, 0.2, 0.16)
    for (let i = 0; i <= n; i++) { const ponta = i === 0 || i === n, x = -h + i * pn + (i === 0 ? 0.07 : i === n ? -0.07 : 0); R.caixa(ponta ? cores.acoEscuro : cores.aco, x, (yb + yt) / 2, z, ponta ? 0.14 : 0.12, yt - yb, 0.14) }
    for (let i = 0; i < n; i++) { const x1 = -h + i * pn + (i === 0 ? 0.14 : 0), x2 = -h + (i + 1) * pn - (i === n - 1 ? 0.14 : 0); i < n / 2 ? R.barraXY(cores.acoEscuro, x1, yt, x2, yb, z, 0.09, 0.1) : R.barraXY(cores.acoEscuro, x1, yb, x2, yt, z, 0.09, 0.1) }
    for (let i = 0; i <= n; i++) { const x = -h + i * pn + (i === 0 ? 0.16 : i === n ? -0.16 : 0); R.caixa(cores.acoEscuro, x, yb, z, 0.3, 0.26, 0.17); R.caixa(cores.acoEscuro, x, yt, z, 0.3, 0.26, 0.19) }
  }
  for (let i = 1; i < n; i++) R.caixa(cores.acoEscuro, -h + i * pn, yt, 0, 0.1, 0.12, 3.6)
  for (let i = 0; i < n; i++) { const x1 = -h + i * pn + (i === 0 ? 0.06 : 0), x2 = -h + (i + 1) * pn - (i === n - 1 ? 0.06 : 0); R.barraXZ(cores.acoEscuro, x1, -1.78, x2, 1.78, yt - 0.1, 0.06, 0.1); R.barraXZ(cores.acoEscuro, x1, 1.78, x2, -1.78, yt - 0.1, 0.06, 0.1) }
  // encontros: parede no limite do corredor (|x| = vão/2 ± 0,2), de −1,35 a −0,37 (sob a laje), mais a sapata; nada acima da laje
  const E = lote(), meia = vao / 2
  for (const s of [-1, 1]) { E.caixa(cores.concreto, s * (meia - 0.1), -0.86, 0, 0.4, 0.98, 3.8); E.caixa(cores.concretoEscuro, s * (meia - 0.2), -1.45, 0, 0.8, 0.2, 4.0) }
  const grupo = new THREE.Group(); grupo.name = 'ponte-curta'
  grupo.add(T.fechar('tabuleiro'), R.fechar('trelicas'), E.fechar('encontros'))
  let liberado = false
  grupo.userData = {
    comprimento: L, vao, paineis: n, passagem: m.passagem, topoTabuleiro: m.topoTabuleiro,
    liberar() { if (liberado) return; liberado = true; grupo.children.forEach(c => c.dispose && c.dispose()); geo.dispose(); mat.dispose(); grupo.removeFromParent(); grupo.clear() }
  }
  return grupo
}

export function montarRiacho(track, curso, leve = false) {
  if (!track || typeof track.route !== 'function' && !track.base) throw new TypeError('track inválido')
  if (!curso || !curso.ok || !Array.isArray(curso.pontes) || !curso.pontes.length) throw new TypeError('curso inválido: use o resultado ok de criarCurso')
  const b = track.base || track, retas = new Map(b.straights.map(l => [l.index, l]))
  for (const p of curso.pontes) {
    const reta = retas.get(p.index); if (!reta) throw new RangeError(`ponte na reta ${p.index}, que não existe`)
    const [x, z, yaw] = b.route(reta.start + p.tick / 4)
    if (Math.hypot(x - p.x, z - p.z) > 1e-3 || Math.abs(Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw))) > 1e-6) throw new RangeError('a ponte não está sobre o trilho: curso de outro circuito?')
  }
  const grupo = new THREE.Group(); grupo.name = 'riacho-pontes'
  const riacho = criarRiacho(curso, { leve }), pontes = curso.pontes.map((p, i) => {
    const g = criarPonteCurta(curso.largura); g.name = `ponte-${i}`; g.position.set(p.x, 0, p.z); g.rotation.y = p.rotacaoY; g.updateMatrixWorld(true); return g
  })
  grupo.add(riacho.grupo, ...pontes)
  let liberado = false
  return {
    grupo,
    atualizar(dt) { if (!liberado) riacho.atualizar(dt) },
    liberar() { if (liberado) return; liberado = true; pontes.forEach(g => g.userData.liberar()); riacho.liberar(); grupo.removeFromParent(); grupo.clear() },
    info: { ...riacho.info, pontes: pontes.length, comprimentoPonte: pontes[0].userData.comprimento, paineis: pontes[0].userData.paineis }
  }
}
