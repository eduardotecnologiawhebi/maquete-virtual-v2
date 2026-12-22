// Viaduto do ramo longo do mapa Duas estações: trilhos, dormentes e lastro 3D (via-3d.js), tabuleiro, guarda-corpos e pilares.
// Só three (+ módulos do projeto); sem DOM. A geometria vem de mapa.longo (trajeto.mjs); os pilares ficam fora dos dois gabaritos
// (linha baixa e curso d'água) e as folgas são conferidas em tests/viaduto.test.js.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { construirVia3D } from './via-3d.js'
import { materialObra } from './texturas-obra.js'

export const DECK = Object.freeze({ meiaLargura: 1.55, espessura: 0.5, topoAbaixoDoTrilho: 0.08, guarda: Object.freeze({ lat: 1.42, largura: 0.16, altura: 0.34 }), pilar: Object.freeze({ meio: 0.45, capa: 1.4, capaAltura: 0.34 }) })
export const FOLGAS = Object.freeze({ pilarAteVia: 2.3, pilarAteAgua: 0.6, alturaVeiculo: 2.0 })

const passoSecao = 0.5
export function amostrasDoViaduto(longo, passo = 0.25) {
  const { peca } = longo, n = Math.ceil(peca.comprimento / passo), pts = []
  for (let i = 0; i <= n; i++) {
    const d = Math.min(peca.comprimento, i * peca.comprimento / n), a = peca.amostra(Math.max(0, d - 0.2)), b = peca.amostra(Math.min(peca.comprimento, d + 0.2)), p = peca.amostra(d)
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1
    pts.push({ x: p[0], y: p[1], z: p[2], tx: (b[0] - a[0]) / l, ty: (b[1] - a[1]) / l, tz: (b[2] - a[2]) / l, d })
  }
  return { pts, passo: peca.comprimento / n }
}

// Pilares: um a cada ~6,5 u, deslocados quando o centro cai perto da linha baixa ou da água. Devolve também os vãos.
export function planejarPilares(mapa, { espaco = 6.5, margemMax = 3.2 } = {}) {
  const longo = mapa.longo, { pts } = amostrasDoViaduto(longo, 0.25)
  const baixas = mapa.indices.slice(0, 4), agua = mapa.river.curso.amostras
  const naAgua = (x, z, m) => agua.some(p => Math.abs(p.x - x) < m && p.dir[1] < z + DECK.pilar.capa && p.esq[1] > z - DECK.pilar.capa)
  const folga = (x, z) => ({ via: Math.min(...baixas.map(i => i.distancia(x, z, 6))), agua: naAgua(x, z, DECK.pilar.capa + FOLGAS.pilarAteAgua) }) // o capitel é o que mais avança
  const ok = p => { const f = folga(p.x, p.z); return f.via >= FOLGAS.pilarAteVia && !f.agua }
  const pilares = []
  let d = 12
  while (d < longo.peca.comprimento - 6) {
    let achou = null
    for (let k = 0; k <= margemMax * 4 && !achou; k++) {
      for (const s of k ? [-1, 1] : [1]) {
        const dd = d + s * k * 0.25, p = pts[Math.round(dd / 0.25)]
        if (p && p.y > 0.9 && ok(p)) { achou = { ...p, d: dd }; break }
      }
    }
    if (achou) { pilares.push(achou); d = achou.d + espaco } else d += 0.25
    if (!achou && d > longo.peca.comprimento) break
  }
  return pilares.filter(p => p.y > 0.9)
}

function fita(pts, perfil, passo) { // extrusão de um perfil fechado [[lat, y], …] (y relativo ao plano de rolamento) ao longo de pts
  const pos = [], idx = [], np = perfil.length
  // Os guarda-corpos são espelhados. Oriente as faces para fora em ambos.
  const inverter = perfil[1][0] > perfil[0][0]
  const every = Math.max(1, Math.round(passoSecao / passo))
  const sec = pts.filter((_, i) => i % every === 0 || i === pts.length - 1)
  for (const p of sec) {
    const h = Math.hypot(p.tx, p.tz) || 1, nx = -p.tz / h, nz = p.tx / h
    for (const [lat, y] of perfil) pos.push(p.x - nx * lat, p.y + y, p.z - nz * lat)
  }
  for (let i = 0; i < sec.length - 1; i++) for (let k = 0; k < np; k++) {
    const a = i * np + k, b = i * np + (k + 1) % np, c = (i + 1) * np + k, e = (i + 1) * np + (k + 1) % np
    if (inverter) idx.push(a, b, c, b, e, c)
    else idx.push(a, c, b, b, c, e)
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
  // A laje e as paredes têm quinas vivas, sem interpolação da luz entre faces.
  const faces = g.toNonIndexed()
  faces.computeVertexNormals()
  g.dispose()
  return faces
}

export function construirViaduto(mapa, { leve = false, tex = {} } = {}) {
  const longo = mapa.longo, { pts, passo } = amostrasDoViaduto(longo, 0.25), grupo = new T.Group(); grupo.name = 'viaduto'
  const baixas = mapa.indices.slice(0, 4)
  // Na agulha os dois caminhos compartilham dormentes, mas o aço
  // precisa chegar até a tangência. Rebaixe a junção 1 mm para evitar cintilação.
  const pontos = pts.map((p, i) => {
    const junto = p.y < 0.01 && baixas[0].distancia(p.x, p.z, 1) < 0.3
    const margem = Math.min(p.d, longo.peca.comprimento - p.d)
    return { ...p, y: p.y - 0.001 * Math.max(0, 1 - margem / 6),
      tab: p.y > 0.5, lastro: p.y < 0.5, dorm: !junto && i < pts.length - 1 }
  })
  const via = construirVia3D([{ pontos, passo, lastro: true }], { tex, pedacos: 8, cada: 1 })
  grupo.add(via.grupo)
  // tabuleiro e guarda-corpos (só onde há altura)
  const alto = pts.filter(p => p.y > 0.45)
  const inicio = pts.findIndex(p => p.y > 0.45), fim = pts.length - 1 - [...pts].reverse().findIndex(p => p.y > 0.45)
  const trecho = inicio >= 0 ? pts.slice(Math.max(0, inicio - 4), Math.min(pts.length, fim + 5)) : []
  const base = materialObra({ tipo: 'concreto', ladrilho: 2.4, roughness: 0.95, cor: 0x9c958a })
  if (trecho.length > 2) {
    const d = DECK, topo = -d.topoAbaixoDoTrilho
    const laje = fita(trecho, [[-d.meiaLargura, topo - d.espessura], [d.meiaLargura, topo - d.espessura], [d.meiaLargura, topo], [-d.meiaLargura, topo]], passo)
    const laje2 = fita(trecho, [[-d.meiaLargura + 0.12, topo - 0.02], [d.meiaLargura - 0.12, topo - 0.02], [d.meiaLargura - 0.12, topo + 0.04], [-d.meiaLargura + 0.12, topo + 0.04]], passo)
    const m = new T.Mesh(mergeGeometries([laje]), base); m.castShadow = true; m.receiveShadow = true; m.name = 'tabuleiro'
    grupo.add(m)
    const g = d.guarda, gm = []
    for (const s of [-1, 1]) gm.push(fita(trecho, [[s * (g.lat - g.largura / 2), topo], [s * (g.lat + g.largura / 2), topo], [s * (g.lat + g.largura / 2), topo + g.altura], [s * (g.lat - g.largura / 2), topo + g.altura]], passo))
    const guarda = new T.Mesh(mergeGeometries(gm), materialObra({ tipo: 'alvenaria', ladrilho: 1.6, roughness: 0.92, cor: 0x8d877b })); guarda.castShadow = true; guarda.receiveShadow = true; guarda.name = 'guarda-corpos'
    grupo.add(guarda); void laje2
  }
  // pilares com capitel
  const pilares = planejarPilares(mapa), cols = [], caps = []
  const pk = DECK.pilar
  for (const p of pilares) {
    const base0 = -0.4, topoY = p.y - DECK.topoAbaixoDoTrilho - DECK.espessura
    const h = Math.hypot(p.tx, p.tz) || 1, yaw = Math.atan2(-p.tz / h, p.tx / h)
    const c = new T.BoxGeometry(pk.meio * 2, topoY - base0 - pk.capaAltura, pk.meio * 2); c.translate(0, (topoY - pk.capaAltura + base0) / 2, 0)
    const k = new T.BoxGeometry(pk.capa * 2, pk.capaAltura, pk.meio * 2.4); k.translate(0, topoY - pk.capaAltura / 2, 0)
    for (const g of [c, k]) { g.rotateY(yaw); g.translate(p.x, 0, p.z) }
    cols.push(c); caps.push(k)
  }
  if (cols.length) {
    const m = new T.Mesh(mergeGeometries([...cols, ...caps]), materialObra({ tipo: 'alvenaria', ladrilho: 2.4, roughness: 0.93, cor: 0x827d72 })); m.castShadow = true; m.receiveShadow = true; m.name = 'pilares'
    grupo.add(m)
  }
  void alto
  const detalhar = ativo => { for (const m of via.detalhes) m.visible = !!ativo }
  detalhar(!leve)
  return { grupo, pilares, estat: via.estat, detalhar, liberar() { grupo.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh) { o.geometry.dispose() } }); grupo.removeFromParent() } }
}
