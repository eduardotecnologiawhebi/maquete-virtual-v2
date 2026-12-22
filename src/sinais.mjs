// Sinais 3D e marcadores de agulha dos dois mapas, alinhados à reserva real do núcleo (mapas/nucleo.mjs). Só `three`; sem DOM.
//   const s = criarSinais(mapa, { leve = false })        → { grupo, atualizar(estado), aspectoDe(id), liberar(), info }
//   cena.add(s.grupo)  …  a cada quadro: s.atualizar(sim.obterEstado())  …  ao sair: cena.remove(s.grupo); s.liberar()
// • Um criarSinal() (src/sinal.js) por entrada de bloco, voltado PARA o trem que se aproxima (lente em +X local = contra o rumo do trem).
//   Verde = livre; amarelo = aproximação (o bloco seguinte está com outro trem, ou o sinal de aviso de um principal vermelho); vermelho = parada.
//   O aspecto vem de estado.sinais[].aspecto, que o núcleo deriva do DONO REAL do bloco: nunca é inventado aqui.
// • Marcadores de agulha como os do jogo (caixa preta com lâmpada): verde = principal (blocos) / trem A (encontro); âmbar = desvio / trem B.
//   O marcador NÃO muda enquanto a agulha está sob um trem (`ocupada`): o núcleo já só troca com o bloco livre e aqui há uma segunda trava.
// • Objetos reutilizados: nada é criado nem removido em `atualizar`; só intensidade emissiva e cor de lâmpada, e só quando mudam.
// • Modo leve: sem sinais de aviso e sem marcadores de agulha (só os sinais principais), o que reduz peças e instâncias.
// • liberar(): descarta o que é PRÓPRIO (materiais das lentes, instâncias, marcadores); geometrias e material compartilhados de sinal.js ficam.
import * as THREE from 'three'
import { criarSinal } from './sinal.js'
import { indiceDePontos, amostrar } from './geo.mjs'

export const CORES_AGULHA = Object.freeze({ principal: 0x47ff93, A: 0x47ff93, desvio: 0xffbe14, B: 0xffbe14, curto: 0x47ff93, longo: 0x4aa8ff, doca: 0xff8a3d, desconhecida: 0x777777 })
const COR_AVISO_ESCALA = 0.85

export function criarSinais(mapa, { leve = false } = {}) {
  if (!mapa || !Array.isArray(mapa.sinais)) throw new TypeError('mapa inválido')
  const grupo = new THREE.Group(); grupo.name = 'sinais-ferroviarios'
  const sinais = new Map(), proprios = [], marcadores = new Map(), aspecto = new Map()
  const defs = mapa.sinaisTodos ?? mapa.sinais // 'encontro': união dos sinais dos dois percursos; só os do percurso ativo ficam visíveis
  for (const def of defs) {
    if (leve && def.tipo === 'avanco') continue
    const { grupo: g, definir } = criarSinal()
    g.position.set(def.x, 0, def.z); g.rotation.y = def.rotacaoY; g.name = 'sinal-' + def.id
    if (def.tipo === 'avanco') g.scale.setScalar(COR_AVISO_ESCALA)
    g.userData = { ...g.userData, id: def.id, bloco: def.bloco, rota: def.rota, tipo: def.tipo }
    grupo.add(g); sinais.set(def.id, { def, g, definir })
    g.traverse(o => { if (o.isInstancedMesh) proprios.push({ o, tipo: 'instancias' }); else if (o.isMesh && o.name.startsWith('lente-')) proprios.push({ o, tipo: 'lente' }) })
    aspecto.set(def.id, 'pare')
  }
  if (!leve) {
    const linhas = ['A', 'B'].map(id => indiceDePontos(amostrar(mapa.rotas[id].nativa, mapa.rotas[id].volta)))
    for (const ag of mapa.agulhas || []) {
      const fx = -Math.cos(ag.rotacaoY), fz = Math.sin(ag.rotacaoY), nx = -fz, nz = fx
      let lado = 1, melhor = -1
      for (const l of [-1, 1]) { const X = ag.x + l * 1.1 * nx, Z = ag.z + l * 1.1 * nz, d = Math.min(...linhas.map(i => i.distancia(X, Z, 6))); if (d > melhor) { melhor = d; lado = l } }
      const X = ag.x + lado * 1.1 * nx, Z = ag.z + lado * 1.1 * nz
      const m = new THREE.Group(); m.name = 'agulha-' + ag.id; m.position.set(X, 0, Z); m.rotation.y = ag.rotacaoY
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 0.28), new THREE.MeshStandardMaterial({ color: 0x262420 })); base.position.y = 0.19
      const caixa = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.38), new THREE.MeshStandardMaterial({ color: 0x222625 })); caixa.position.y = 0.72
      const lampada = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.23), new THREE.MeshBasicMaterial({ color: CORES_AGULHA.desconhecida })); lampada.position.y = 0.72
      m.add(base, caixa, lampada); grupo.add(m)
      marcadores.set(ag.id, { m, lampada, exibida: null, retidas: 0 })
      for (const o of [base, caixa, lampada]) proprios.push({ o, tipo: 'malha-propria' })
    }
  }
  let liberado = false
  return {
    grupo,
    atualizar(estado) {
      if (liberado) return { mudaram: 0 }
      let mudaram = 0
      if (mapa.sinaisTodos && estado?.sinais) { const ativos = new Set(estado.sinais.map(s => s.id)); for (const [id, x] of sinais) { const v = ativos.has(id); if (x.g.visible !== v) { x.g.visible = v; mudaram++ } } }
      for (const s of estado?.sinais || []) {
        const x = sinais.get(s.id); if (!x || aspecto.get(s.id) === s.aspecto) continue
        aspecto.set(s.id, x.definir(s.aspecto)); mudaram++
      }
      for (const a of estado?.agulhas || []) {
        const k = marcadores.get(a.id); if (!k || a.posicao === k.exibida) continue
        if (a.ocupada && k.exibida !== null) { k.retidas++; continue } // nunca troca sob um vagão
        k.lampada.material.color.setHex(CORES_AGULHA[a.posicao] ?? CORES_AGULHA.desconhecida); k.exibida = a.posicao; mudaram++
      }
      return { mudaram }
    },
    aspectoDe: id => aspecto.get(id) ?? null,
    posicaoDaAgulha: id => marcadores.get(id)?.exibida ?? null,
    retidas: id => marcadores.get(id)?.retidas ?? 0,
    info: Object.freeze({ leve, sinais: sinais.size, avisos: [...sinais.values()].filter(s => s.def.tipo === 'avanco').length, agulhas: marcadores.size }),
    liberar() {
      if (liberado) return; liberado = true
      for (const { o, tipo } of proprios) { if (tipo === 'lente') o.material.dispose(); else if (tipo === 'instancias') o.dispose(); else { o.geometry.dispose(); o.material.dispose() } }
      grupo.removeFromParent(); grupo.clear()
    }
  }
}
