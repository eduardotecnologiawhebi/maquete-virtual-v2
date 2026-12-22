import {cameraCauda} from './cauda.mjs'
// Adaptador de câmera e painel para acompanhar o trem A ou o B nos dois mapas. Sem DOM: devolve DADOS por quadro que view.js aplica na câmera
// e nos objetos 3D. As fórmulas das câmeras são as de view.js (cabine, acompanhar, lateral e aérea); NÃO há validação visual (sem navegador).
//   const cab = criarCabine(sim, { motores, aspecto, inatividadeS })
//   cab.seguir('A'|'B')   cab.modo('cabine'|'externa'|'lateral'|'mapa')   cab.olharPara('passagem'|'frente')   cab.arrastar(dx, dy)   cab.soltar()   cab.zoom(f)
//   cab.interagir()  (qualquer toque nos controles)   cab.atualizar(dt, estado = sim.obterEstado()) → quadro
// quadro = {
//   seguindo, modo, ladoDaPassagem:'esquerda'|'direita'|null, giro (rad, + = esquerda como em view.js), inclinacao,
//   camera:{ posicao:[x,y,z], alvo:[x,y,z], fov (graus, vertical), near, far, vista:'cabine'|'externa'|'lateral'|'mapa' },
//   visibilidade:{ A:[bool…], B:[bool…] }   // na cabine SÓ a locomotiva (unidade 0) do trem seguido fica oculta; em todos os outros casos tudo visível
//   mudancas:[{ trem, indice, visivel }]    // o que mudou desde o quadro anterior (ao trocar de trem a locomotiva anterior volta a aparecer)
//   cenario:{ opacidade:1, desvanecer:bool } // cabine e mapa: cenário opaco (sem desvanecer objetos); acompanhar/lateral: como no jogo
//   painel:{ motor, nomeMotor, corMotor (hex da cabine, o mesmo de engines[i][3]), kmh (velocidade REAL, 0 ao esperar), esperando, motivo, texto, luz:true, inverso:false }
//   controles:{ opacidade, visivel, botoes:[{id, rotulo, acao}] }, zonaPainel:{x0,y0,x1,y1} (0–1, tela) do painel/velocímetro a ser preservado,
//   layout(larguraPx, alturaPx) → [{ id, x, y, w, h }]   // retângulos dos controles, ≥ 44 px, fora de zonaPainel
// }
import * as THREE from 'three'
import { poses } from './poses.mjs'
import { viasParaPoses } from './mapas.mjs'

// Espelho de engines[i][0] e engines[i][3] de src/models.js (que não carrega em Node por importar JPG); o teste confere com o texto do arquivo.
export const MOTORES_PADRAO = Object.freeze([
  Object.freeze({ nome: 'EMD SD40-2', cor: 0x1f5fae }), Object.freeze({ nome: 'GE U28CG', cor: 0xc3222b }), Object.freeze({ nome: 'GE C39-8', cor: 0x24262b }),
  Object.freeze({ nome: 'EMD FT', cor: 0x1c1c1f }), Object.freeze({ nome: 'EMD SW1200', cor: 0x12924e })
])
export const LIMITES = Object.freeze({ giro: 1.1, inclinacaoMin: -0.18, inclinacaoMax: 1.15, zoomMin: 0.5, zoomMax: 2.5 })
export const MODOS = Object.freeze(['cabine', 'externa', 'lateral', 'cauda', 'mapa'])
const EIXO = new THREE.Vector3(0, 1, 0)
const AMORTECIMENTO = 4, RETORNO = 1.6, ALCANCE_PASSAGEM_M = 150, GIRO_PASSAGEM = 1.0
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const EIXO_Z = new THREE.Vector3(0, 0, 1)
// `inc` é a inclinação da locomotiva (rad, positivo = subindo): gira o vetor em torno do eixo transversal antes de aplicar o rumo
const rot = (x, y, z, a, inc = 0) => { const v = new THREE.Vector3(x, y, z); if (inc) v.applyAxisAngle(EIXO_Z, -inc); return v.applyAxisAngle(EIXO, a) }

export function criarCabine(sim, { motores = MOTORES_PADRAO, aspecto = 16 / 9, inatividadeS = 4 } = {}) {
  if (!sim?.mapa || typeof sim.obterEstado !== 'function') throw new TypeError('sim deve ser uma simulação dos mapas')
  const mapa = sim.mapa, ids = mapa.trens.map(t => t.id), esc = mapa.track.board.scale
  let seguindo = 'A', modo = 'cabine', giro = 0, inclinacao = 0, zoom = 1, trava = false, arrastando = false, sem = 0, antes = null, aspectoAtual = aspecto
  let viasDe = null, viasMapa = null // as rotas dependem do percurso ativo (sim.mapa muda no 'encontro' em oito); o cache segue a identidade do mapa
  const viasAtuais = () => { if (viasMapa !== sim.mapa) { viasMapa = sim.mapa; viasDe = viasParaPoses(viasMapa) } return viasDe }
  const tipos = Object.fromEntries(mapa.trens.map(t => [t.id, t.composicao]))
  const metros = 3

  function lado(P, id) { // de que lado (do trem seguido) está a unidade mais próxima do outro trem
    const outro = ids.find(x => x !== id), me = P[id].unidades[0], fx = -Math.cos(me.rotacaoY), fz = Math.sin(me.rotacaoY)
    let melhor = null
    for (const u of P[outro].unidades) { const dx = u.x - me.x, dz = u.z - me.z, d = Math.hypot(dx, dz); if (!melhor || d < melhor.d) melhor = { d, dx, dz } }
    if (!melhor || melhor.d * metros > ALCANCE_PASSAGEM_M) return { lado: null, angulo: 0, d: melhor?.d ?? Infinity }
    // +Z local (sen a, cos a) é a ESQUERDA de quem olha para −X; view.js gira a câmera para ele com `giro` positivo
    const esq = melhor.dx * Math.sin(me.rotacaoY) + melhor.dz * Math.cos(me.rotacaoY), ang = Math.atan2(esq, fx * melhor.dx + fz * melhor.dz)
    return { lado: ang > 0 ? 'esquerda' : 'direita', angulo: ang, d: melhor.d }
  }

  function camera(P, id, m) {
    const loco = P[id].unidades[0], a = loco.rotacaoY, inc = loco.inclinacao ?? 0, cabeca = new THREE.Vector3(loco.x, loco.y ?? 0, loco.z)
    if (m === 'cauda') return cameraCauda(P[id].unidades,aspectoAtual,giro,inclinacao,zoom)
    if (m === 'cabine') {
      const pos = rot(-1.48, 1.51, 0, a, inc).add(cabeca), alvo = rot(-1, clamp(inclinacao - 0.11, -0.32, 0.18), 0, a + clamp(giro, -LIMITES.giro, LIMITES.giro), inc).add(pos)
      return { posicao: pos.toArray(), alvo: alvo.toArray(), fov: clamp(64 * zoom, 46, 86), near: 0.12, far: 140, vista: 'cabine' }
    }
    if (m === 'mapa') {
      const span = mapa.patios ? 82 : mapa.track.siding ? Math.max(77, 66 + 8800 / 900) : 65, range = Math.max(span, (mapa.patios ? 108 : 96) / aspectoAtual) * zoom * esc
      return { posicao: [0, 0.91 * range, range * 0.415], alvo: [0, 0, 0], fov: 34, near: 0.12, far: Math.max(165, 220 / aspectoAtual) * esc, vista: 'mapa' }
    }
    const lat = m === 'lateral', alvo = rot(0.4, 0.76, 0, a).add(cabeca), raio = (lat ? 11 : 10.55) * zoom * Math.max(1, 1.02 / aspectoAtual)
    const theta = (lat ? 0 : -0.69) + a + giro, el = clamp((lat ? 0.129 : 0.305) + inclinacao, 0.067, 1.47)
    const off = new THREE.Vector3(Math.sin(theta) * Math.cos(el), Math.sin(el), Math.cos(theta) * Math.cos(el))
    return { posicao: alvo.clone().addScaledVector(off, raio).toArray(), alvo: alvo.toArray(), fov: 34, near: 0.12, far: 140, vista: m }
  }

  function zonaPainel(cam) {
    if (cam.vista !== 'cabine') return { x0: 0.34, y0: 0.84, x1: 0.66, y1: 1 } // velocímetro em HTML (parte de baixo, ao centro)
    // painel de src/view.js: filho da cabine em (−0,65; 0,56; 0) com escala 0,62; estima o retângulo de ±0,3 × ±0,18 em volta dele
    const c = new THREE.PerspectiveCamera(cam.fov, aspectoAtual, cam.near, cam.far); c.position.fromArray(cam.posicao); c.lookAt(...cam.alvo); c.updateMatrixWorld(); c.updateProjectionMatrix()
    return { x0: 0, y0: 0, x1: 0, y1: 0, camera: c }
  }

  const api = {
    get seguindo() { return seguindo }, get modoAtual() { return modo }, get lado() { return null },
    seguir(id) { if (!ids.includes(id)) throw new RangeError(`trem desconhecido: ${String(id)}`); seguindo = id; giro = 0; inclinacao = 0; zoom = 1; trava = false; sem = 0 },
    modo(m) { if (!MODOS.includes(m)) throw new RangeError(`modo desconhecido: ${String(m)}`); modo = m; giro = 0; inclinacao = 0; zoom = 1; trava = false; sem = 0 },
    olharPara(alvo) { if (!['passagem', 'frente'].includes(alvo)) throw new RangeError('alvo deve ser "passagem" ou "frente"'); trava = alvo === 'passagem'; sem = 0 },
    arrastar(dx, dy = 0) { arrastando = true; trava = false; giro = clamp(giro - dx * 0.006, -LIMITES.giro, LIMITES.giro); inclinacao = clamp(inclinacao + dy * 0.004, LIMITES.inclinacaoMin, LIMITES.inclinacaoMax); sem = 0 },
    soltar() { arrastando = false; sem = 0 },
    zoom(f) { if (!(f > 0)) throw new RangeError('fator de zoom inválido'); zoom = clamp(zoom * f, LIMITES.zoomMin, LIMITES.zoomMax); sem = 0 },
    interagir() { sem = 0 },
    aspecto(a) { if (!(a > 0)) throw new RangeError('aspecto inválido'); aspectoAtual = a },
    atualizar(dt, estado = sim.obterEstado()) {
      if (!Number.isFinite(dt) || dt < 0) throw new RangeError('dt inválido')
      sem += dt
      const P = Object.fromEntries(ids.map(id => [id, poses(viasAtuais(), estado, id, tipos[id])])), l = lado(P, seguindo)
      const alvoGiro = trava && l.lado ? (l.lado === 'esquerda' ? GIRO_PASSAGEM : -GIRO_PASSAGEM) : arrastando ? giro : 0
      if (trava || !arrastando) { const k = 1 - Math.exp(-(trava ? AMORTECIMENTO : RETORNO) * dt); giro += (alvoGiro - giro) * k; if (!trava && Math.abs(giro) < 1e-3) giro = 0 }
      const cam = camera(P, seguindo, modo)
      const ocultas = modo === 'cabine' ? [{ trem: seguindo, indice: 0 }] : []
      const visibilidade = Object.fromEntries(ids.map(id => [id, P[id].unidades.map((_, i) => !ocultas.some(o => o.trem === id && o.indice === i))]))
      const mudancas = []
      for (const id of ids) visibilidade[id].forEach((v, i) => { if (!antes || antes[id][i] !== v) mudancas.push({ trem: id, indice: i, visivel: v }) })
      antes = visibilidade
      const t = estado.trens.find(x => x.id === seguindo), info = mapa.trens.find(x => x.id === seguindo), mot = motores[info.motor] ?? motores[0]
      const esperando = t.situacao === 'esperando', inativo = Math.max(0, sem - inatividadeS)
      const opacidade = arrastando ? 1 : clamp(1 - inativo / 1.5, 0.15, 1)
      const z = zonaPainel(cam)
      const painel = { motor: info.motor, nomeMotor: mot.nome, corMotor: mot.cor, kmh: t.v, esperando, motivo: t.motivo ?? null, luz: true, inverso: false, texto: esperando ? `${t.v.toFixed(0)} km/h · esperando${t.motivo ? ': ' + t.motivo.texto : ''}` : `${t.v.toFixed(0)} km/h` }
      const botoes = [{ id: 'camera', rotulo: 'Câmera', acao: 'modo' }, { id: 'trem', rotulo: 'Trem ' + (seguindo === 'A' ? 'B' : 'A'), acao: 'seguir' }, { id: 'passagem', rotulo: 'Olhar a passagem', acao: 'olharPara' }, { id: 'mapa', rotulo: 'Mapa', acao: 'modo' }]
      const layout = (w, h) => { // coluna na borda direita, abaixo do topo: fora do velocímetro (parte de baixo/centro) e do painel (centro/baixo)
        const bw = Math.max(44, Math.round(Math.min(w, h) * 0.16)), bh = 44, gap = 8, x = w - bw - 12, y0 = Math.round(h * 0.14)
        return botoes.map((b, i) => ({ id: b.id, x, y: y0 + i * (bh + gap), w: bw, h: bh }))
      }
      return { posicoes: P, seguindo, modo, ladoDaPassagem: l.lado, distanciaDoOutroM: l.d * metros, giro, inclinacao, camera: cam, visibilidade, mudancas, cenario: { opacidade: 1, desvanecer: modo === 'externa' || modo === 'lateral' || modo === 'cauda' }, painel, controles: { opacidade, visivel: opacidade > 0.16, botoes }, zonaPainel: { x0: z.x0, y0: z.y0, x1: z.x1, y1: z.y1 }, projecao: z.camera ?? null, layout }
    }
  }
  return api
}
