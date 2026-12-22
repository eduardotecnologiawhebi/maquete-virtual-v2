// Câmeras em perspectiva da cena "Dois trens na ponte". Sem DOM e sem Three.js: devolve dados (posição, alvo, fov) por quadro.
// As fórmulas de Acompanhar, Lateral e Cabine são as de cabine.mjs/view.js; Último vagão usa cauda.mjs com SÓ os veículos ativos da composição
// focada; Vista aérea é a vista geral superior de bridge.js (ortográfica, tratada por quem desenha).
//   const cam = criarCameraPonte({aspecto})
//   cam.modo('externa'|'lateral'|'mapa'|'cabine'|'cauda')   cam.seguir('A'|'B')   cam.arrastar(dx,dy)   cam.soltar()   cam.zoom(f)   cam.interagir()
//   cam.quadro(poses, dt) → {vista, posicao, alvo, fov, near, far, giro, controles:{opacidade, visivel}}      poses = {A:[{x,z,rotacaoY}…], B:[…]}
import { cameraCauda } from './cauda.mjs'
export const MODOS = Object.freeze(['externa', 'lateral', 'mapa', 'cabine', 'cauda'])
export const NOMES = Object.freeze({ externa: 'Acompanhar', lateral: 'Lateral', mapa: 'Vista aérea', cabine: 'Cabine', cauda: 'Último vagão' })
export const LIMITES = Object.freeze({ giro: 1.1, inclinacaoMin: -0.18, inclinacaoMax: 1.15, zoomMin: 0.5, zoomMax: 2.5 })
// Estruturas que a câmera não pode atravessar: [xMin, xMax, yMin, yMax, zMin, zMax] (as três pontes e os dois galpões de bridge.js)
export const CAIXAS = Object.freeze([
  ...[0, -16, 20].map(z => Object.freeze([-6.3, 6.3, -3, 3.2, z - 2.3, z + 2.3])),
  ...[-20, 20].map(x => Object.freeze([x - 4.3, x + 4.3, 0, 3.8, -8 - 2.1, -8 + 2.1]))
])
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const rot = (x, y, z, a) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)]
const dentro = (p, b, m = 0) => p[0] > b[0] - m && p[0] < b[1] + m && p[1] > b[2] - m && p[1] < b[3] + m && p[2] > b[4] - m && p[2] < b[5] + m
// Se a câmera está dentro de uma caixa e o alvo fora dela, aproxima a câmera do alvo até a face; se ambos dentro, afasta.
export function afastar(pos, alvo, caixas = CAIXAS, folga = 0.3) {
  let p = pos.slice()
  for (const b of caixas) {
    if (!dentro(p, b, folga)) continue
    const alvoDentro = dentro(alvo, b, 0)
    const d = alvoDentro ? [p[0] - alvo[0], p[1] - alvo[1], p[2] - alvo[2]] : [alvo[0] - p[0], alvo[1] - p[1], alvo[2] - p[2]]
    const n = Math.hypot(...d) || 1, u = d.map(v => v / n)
    let t = Infinity
    for (let i = 0; i < 3; i++) {
      if (Math.abs(u[i]) < 1e-9) continue
      const lo = b[2 * i] - folga, hi = b[2 * i + 1] + folga
      t = Math.min(t, u[i] > 0 ? (hi - p[i]) / u[i] : (lo - p[i]) / u[i])
    }
    if (Number.isFinite(t) && t > 0) p = p.map((v, i) => v + u[i] * (t + 0.05))
  }
  p[1] = Math.max(p[1], 0.35)
  return p
}
export function criarCameraPonte({ aspecto = 16 / 9, modo = 'externa', foco = 'A', inatividadeS = 1.8 } = {}) {
  let m = modo, seguindo = foco, giro = 0, inclinacao = 0, zoom = 1, asp = aspecto, arrastando = false, sem = 0
  const api = {
    get modoAtual() { return m }, get seguindo() { return seguindo }, get giro() { return giro }, get zoomAtual() { return zoom },
    modo(n) { if (!MODOS.includes(n)) throw new RangeError('modo desconhecido: ' + n); m = n; giro = 0; inclinacao = 0; zoom = 1; sem = 0 },
    seguir(id) { seguindo = id; giro = 0; inclinacao = 0; sem = 0 }, // a vista e o zoom permanecem; a marcha não é tocada
    arrastar(dx, dy = 0) { arrastando = true; giro = clamp(giro - dx * 0.006, -LIMITES.giro, LIMITES.giro); inclinacao = clamp(inclinacao + dy * 0.004, LIMITES.inclinacaoMin, LIMITES.inclinacaoMax); sem = 0 },
    soltar() { arrastando = false; sem = 0 },
    zoom(f) { if (!(f > 0)) throw new RangeError('fator inválido'); zoom = clamp(zoom * f, LIMITES.zoomMin, LIMITES.zoomMax); sem = 0 },
    interagir() { sem = 0 },
    aspecto(a) { if (a > 0) asp = a },
    quadro(poses, dt = 0) {
      sem += Math.max(0, dt)
      if (!arrastando && Math.abs(giro) > 1e-3 && m !== 'cabine' && m !== 'cauda') giro *= Math.exp(-1.6 * dt) // volta à posição padrão
      const un = poses[seguindo] ?? Object.values(poses)[0], loco = un[0], a = loco.rotacaoY, cab = [loco.x, 0, loco.z]
      const ociosoS = Math.max(0, sem - inatividadeS), controles = { opacidade: arrastando ? 1 : clamp(1 - ociosoS / 1.5, 0.28, 1) }
      controles.visivel = controles.opacidade > 0.3
      if (m === 'mapa') return { vista: 'mapa', posicao: [-4, 43, 36], alvo: [0, 0, 2], fov: 34, near: 0.1, far: 400, giro, controles }
      let pos, alvo, fov = 34, near = 0.12, far = 140
      if (m === 'cabine') {
        const o = rot(-1.48, 1.51, 0, a), p = [o[0] + cab[0], o[1], o[2] + cab[2]]
        const t = rot(-1, clamp(inclinacao - 0.11, -0.32, 0.18), 0, a + clamp(giro, -LIMITES.giro, LIMITES.giro))
        pos = p; alvo = [t[0] + p[0], t[1] + p[1], t[2] + p[2]]; fov = clamp(64 * zoom, 46, 86); near = 0.1
        return { vista: 'cabine', posicao: pos, alvo, fov, near, far, giro, controles }
      }
      if (m === 'cauda') {
        const c = cameraCauda(un.map(u => ({ x: u.x, z: u.z, rotacaoY: u.rotacaoY })), asp, giro, inclinacao, zoom)
        pos = afastar(c.posicao, c.alvo)
        return { vista: 'cauda', posicao: pos, alvo: c.alvo, fov: c.fov, near: c.near, far: Math.max(c.far, 160), giro, controles }
      }
      const lat = m === 'lateral', t = rot(0.4, 0.76, 0, a), alvoP = [t[0] + cab[0], t[1], t[2] + cab[2]]
      const raio = (lat ? 11 : 10.55) * zoom * Math.max(1, 1.02 / asp)
      const th = (lat ? 0 : -0.69) + a + giro, el = clamp((lat ? 0.129 : 0.305) + inclinacao, 0.067, 1.47)
      pos = [alvoP[0] + Math.sin(th) * Math.cos(el) * raio, alvoP[1] + Math.sin(el) * raio, alvoP[2] + Math.cos(th) * Math.cos(el) * raio]
      pos = afastar(pos, alvoP)
      return { vista: m, posicao: pos, alvo: alvoP, fov, near, far: 160, giro, controles }
    }
  }
  return api
}
