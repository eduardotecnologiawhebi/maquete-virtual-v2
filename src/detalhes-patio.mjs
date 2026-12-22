// Posições (puras, sem three) dos detalhes do pátio dos galpões do mapa Dois trens na ponte. Centro X = ±20, galpões em Z −8.
// Tudo fica longe da via (z ≤ −3,2), da estrada (x ≥ 16,3 em módulo) e da cancela; os testes conferem contra as rotas reais.
export const PATIO = Object.freeze({
  centroX: 20, z: -3.9,
  paletes: Object.freeze([[-3.6, 0], [-1.9, 0], [2.1, 0], [3.7, 0]]),
  barris: Object.freeze([[3.0, 0.55], [3.35, 0.5], [2.7, 0.45]]), // dz relativo a z − 0,5
  // meio-fio [x absoluto, z, largura, profundidade]: fundo e lado externo; nada do lado da estrada (x = 14, largura 2,3) nem perto da via
  meiosFios: Object.freeze([[-20, -7.52, 10.5, 0.14], [20.45, -7.52, 9.6, 0.14], [-25.2, -4.5, 0.14, 6], [25.2, -4.5, 0.14, 6]])
})
export const caixasMeioFio = () => PATIO.meiosFios.map(([x, z, w, d]) => ({ x, z, w, d }))
export const objetosDoPatio = () => {
  const r = []
  for (const s of [-1, 1]) {
    for (const [dx, dz] of PATIO.paletes) r.push({ x: s * PATIO.centroX + dx * s, z: PATIO.z + dz, r: 0.4 })
    for (const [dx, dz] of PATIO.barris) r.push({ x: s * (PATIO.centroX + dx), z: PATIO.z + dz - 0.5, r: 0.14 })
  }
  return r
}
