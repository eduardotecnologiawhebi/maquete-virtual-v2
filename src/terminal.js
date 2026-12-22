// Cenário 3D próprio do mapa Duas estações: terminal externo de carga na reta Sul (armazéns reaproveitados de armazem.js com a doca
// girada para -Z, plataforma de serviço paralela aos vagões, postes de luz e placa com a contagem da parada) e o viaduto do ramo longo.
import * as THREE from 'three'
import { criar } from './acervo.js'
const criarArmazem = () => criar('armazem')
import { construirViaduto } from './viaduto.mjs'
import { texturas } from './serra-textura.js'
import { TERMINAL } from './ultrapassagens.mjs'

const Z_ARMAZEM = 33.8 // origem local do armazém: a borda da doca (local z 1,8) cai em z 32,0, a 0,4 u da lateral dos vagões
export function criarCenario(mapa, { leve = false } = {}) {
  const grupo = new THREE.Group(); grupo.name = 'cenario-duplo'
  const T = TERMINAL, P = T.plataforma
  // armazéns (cada um é um grupo; compartilham geometrias e materiais)
  for (const x of T.armazens) { const a = criarArmazem(); a.position.set(x, 0, Z_ARMAZEM); a.rotation.y = Math.PI; grupo.add(a) }
  // plataforma de serviço (a "faixa" de carga na frente dos armazéns), paralela ao desvio externo
  const laje = new THREE.Mesh(new THREE.BoxGeometry(P.x1 - P.x0, P.topo, 0.85), new THREE.MeshStandardMaterial({ color: 0xa8a39a, roughness: 0.9 }))
  laje.position.set(0, P.topo / 2, 32.43); laje.receiveShadow = true; laje.castShadow = !leve; laje.name = 'plataforma-servico'; grupo.add(laje)
  const faixa = new THREE.Mesh(new THREE.BoxGeometry(P.x1 - P.x0, 0.02, 0.07), new THREE.MeshStandardMaterial({ color: 0xe6c229, roughness: 0.8 }))
  faixa.position.set(0, P.topo + 0.011, 32.1); grupo.add(faixa)
  // postes de iluminação (acesos à noite pelo horário: emissivo + luz pontual fraca)
  const luzes = []
  const poste = new THREE.CylinderGeometry(0.05, 0.06, 2.6, 8), cabeca = new THREE.BoxGeometry(0.5, 0.08, 0.2)
  const matPoste = new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.7 })
  const matLuz = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffd58a, emissiveIntensity: 0, roughness: 0.5 })
  for (const x of [-24, -12, 0, 12, 24]) {
    const p = new THREE.Mesh(poste, matPoste); p.position.set(x, 1.3, 32.2); const c = new THREE.Mesh(cabeca, matLuz); c.position.set(x, 2.62, 31.95)
    grupo.add(p, c)
    if (!leve && Math.abs(x) % 24 === 0 || x === 0) { const l = new THREE.PointLight(0xffd58a, 0, 16, 2); l.position.set(x, 2.5, 31.7); grupo.add(l); luzes.push(l) }
  }
  // placa da contagem (canvas; só atualiza quando o número muda)
  let placa = null, ctx = null, tex = null, ultimo = ''
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; ctx = cv.getContext('2d')
    tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace
    placa = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), new THREE.MeshBasicMaterial({ map: tex, transparent: true }))
    placa.position.set(0, 3.0, 31.6); placa.rotation.y = Math.PI; placa.visible = false; placa.name = 'placa-doca'
    const mastro = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), matPoste); mastro.position.set(0, 1.3, 31.62)
    grupo.add(mastro, placa)
  }
  // viaduto
  const viaduto = construirViaduto(mapa, { leve, tex: typeof document !== 'undefined' ? texturas() : {} })
  grupo.add(viaduto.grupo)
  return {
    grupo, viaduto, luzes, placa,
    atualizar(estado, noite) {
      for (const l of luzes) l.intensity = noite ? 5 : 0
      matLuz.emissiveIntensity = noite ? 2.4 : 0
      const b = estado?.trens?.find(t => t.id === 'B'), q = b?.doca
      if (!placa) return
      const seg = q && q.segundos > 0 ? Math.ceil(q.segundos) : null
      placa.visible = seg !== null
      const texto = seg === null ? '' : String(seg)
      if (texto === ultimo) return
      ultimo = texto
      if (seg === null) return
      ctx.clearRect(0, 0, 256, 96); ctx.fillStyle = '#101418'; ctx.fillRect(0, 0, 256, 96); ctx.strokeStyle = '#ffbe14'; ctx.lineWidth = 4; ctx.strokeRect(3, 3, 250, 90)
      ctx.fillStyle = '#ffbe14'; ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('DOCA · CARGA', 128, 32)
      ctx.font = 'bold 44px monospace'; ctx.fillText(`${seg} s`, 128, 80); tex.needsUpdate = true
    },
    liberar() { viaduto.liberar(); tex?.dispose(); grupo.removeFromParent() }
  }
}
