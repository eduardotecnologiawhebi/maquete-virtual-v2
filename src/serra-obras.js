// Serra das Pontes · vegetação e estação (usam parts() e canvas de models.js, por isso ficam fora de serra-cena.js).
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {canvas} from './models.js'
import {instanciar, criar} from './acervo.js'
import * as G from './serra-geo.mjs'
import * as V from './serra-visual.mjs'
import {projetarUV} from './serra-textura.js'


// ---- Vegetação, pedras e capim: modelos do Blender em instâncias ------------------------------------------------
export function construirVegetacao() {
  const plano = V.planejarVegetacao(), grupo = new T.Group(), copas = []
  const listas = {pinheiro: [], araucaria: [], arvore: [], arvore2: [], ipe: [], arbusto: [], flor: []}
  const tinta = (i, base = .82, var_ = .32) => { const v = base + var_ * ((i * 37 % 17) / 17); return new T.Color(v, v * (.95 + .1 * ((i * 13 % 7) / 7)), v * .92).getHex() }
  plano.coniferas.forEach((t, i) => listas[t.y > 11 && i % 5 < 2 || i % 9 === 0 ? 'araucaria' : 'pinheiro'].push({x: t.x, y: t.y - .06, z: t.z, s: t.s * (t.camadas === 2 ? 1.12 : .94), sy: t.s * (t.camadas === 2 ? 1.22 : .95), giro: i * 2.4, cor: tinta(i)}))
  plano.latifoliadas.forEach((t, i) => listas[i % 11 === 0 ? 'ipe' : i % 2 ? 'arvore' : 'arvore2'].push({x: t.x, y: t.y - .06, z: t.z, s: t.s * .92, sy: t.s * (.84 + .2 * ((i * 7 % 5) / 5)), giro: t.giro, cor: tinta(i, .84, .30)}))
  plano.arbustos.forEach((t, i) => listas[i % 8 === 0 ? 'flor' : 'arbusto'].push({x: t.x, y: t.y - .03, z: t.z, s: t.s * .95, giro: t.giro, cor: tinta(i, .8, .35)}))
  for (const [id, l] of Object.entries(listas)) {
    // embaralha para o perfil Leve poder mostrar só uma parte sem abrir clareiras
    l.sort((p, q) => ((p.x * 73.1 + p.z * 91.7) % 1 + 1) % 1 - ((q.x * 73.1 + q.z * 91.7) % 1 + 1) % 1)
    const g = instanciar(id, l, {sombra: true}); grupo.add(g); copas.push(...g.children)
  }
  const seix = V.planejarMargens(), pd = V.planejarPedras()
  const pedra = (t, i) => ({x: t.x, y: t.y, z: t.z, sx: t.sx * 1.15, sy: t.sy * 1.25, sz: t.sz * 1.15, giro: t.giro, cor: new T.Color(t.cor).multiplyScalar(2.1).getHex()})
  grupo.add(instanciar('pedra', pd.filter((_, i) => i % 2).map(pedra), {sombra: true, cores: 'todas'}), instanciar('pedra2', pd.filter((_, i) => !(i % 2)).map(pedra), {sombra: true, cores: 'todas'}), instanciar('pedra', seix.pedras.map(pedra), {cores: 'todas'}))
  const verde = (t, i) => ({x: t.x, y: t.y, z: t.z, s: t.h * 1.35, sy: t.h * 1.7, giro: i * 1.7, cor: tinta(i, .75, .55)})
  const capim = instanciar('capim', plano.capim.map(verde)), juncos = instanciar('capim', seix.hastes.map((t, i) => ({...verde(t, i), s: t.h * 1.0, sy: t.h * 2.3})))
  capim.name = 'capim'; juncos.name = 'juncos'
  grupo.add(capim, juncos)
  return {grupo, copas, capim, juncos, resumo: {coniferas: plano.coniferas.length, latifoliadas: plano.latifoliadas.length, arbustos: plano.arbustos.length, capim: plano.capim.length, juncos: seix.hastes.length}}
}

// ---- Estação e mirante: peças físicas de G.pecasEstacao() com materiais por função + detalhes visuais ---------------------
const base = c => new T.Matrix4().makeBasis(new T.Vector3(...c.n), new T.Vector3(...c.u), new T.Vector3(-c.t[0], -c.t[1], -c.t[2])).setPosition(...c.c)
export function construirEstacao(tex) {
  const grupo = new T.Group(), pecas = G.pecasEstacao(), E = G.ESTACAO
  const lotes = {concreto: [], madeira: [], telha: [], forro: []}
  // Cobertura da plataforma: duas águas de chapa com frisos, testeira recortada e mãos-francesas
  const chapa = [], claro = [], ferro = []
  function telhado(c) {
    const B = base(c), poe = (lote, w, h, d, x, y, z, rz = 0) => { const g = new T.BoxGeometry(w, h, d); g.rotateZ(rz); g.translate(x, y, z); g.applyMatrix4(B); lote.push(g) }
    const L = c.l + .12, sobe = .42, inc = Math.atan2(sobe, L), comp = Math.hypot(L, sobe)
    for (const s of [-1, 1]) {
      poe(chapa, comp, .035, 2 * c.a + .01, s * L / 2, .12 + sobe / 2, 0, -s * inc)
      for (let k = 0; k < 10; k++) poe(chapa, comp, .03, .032, s * L / 2, .15 + sobe / 2, -c.a + (k + .5) * c.a / 5, -s * inc)
      poe(claro, .04, .20, 2 * c.a + .01, s * L, .06, 0)
      for (let k = 0; k < 20; k++) poe(claro, .03, .09, .10, s * L, -.075, -c.a + (k + .5) * c.a / 10)
    }
    poe(chapa, .16, .05, 2 * c.a + .01, 0, .15 + sobe, 0)
    poe(claro, 2 * L - .08, .02, 2 * c.a, 0, .03, 0)
    poe(ferro, 2 * L - .1, .07, .07, 0, -.02, 0); poe(ferro, .07, .07, 2 * c.a, 1.1, -.02, 0); poe(ferro, .07, .07, 2 * c.a, -1.1, -.02, 0)
  }
  const ladrilho = {piso: 2.2, cobertura: 2.0, pilar: 1.2, 'mirante-piso': 2, 'mirante-pilar': 1.2, 'mirante-cobertura': 2}
  for (const c of pecas) {
    if (c.id === 'cobertura') { telhado(c); continue }
    const g = new T.BoxGeometry(2 * c.l, 2 * c.h, 2 * c.a); projetarUV(g, ladrilho[c.id] ?? 2); g.applyMatrix4(base(c))
    ;(c.id === 'piso' ? lotes.concreto : c.id === 'cobertura' || c.id === 'mirante-cobertura' ? lotes.telha : lotes.madeira).push(g)
    if (c.id === 'cobertura' || c.id === 'mirante-cobertura') { // forro de tábuas logo abaixo (visual)
      const f = new T.PlaneGeometry(2 * c.l, 2 * c.a); f.rotateX(Math.PI / 2); projetarUV(f, 1.2); f.translate(0, -c.h - 0.004, 0); f.applyMatrix4(base(c)); lotes.forro.push(f)
    }
  }
  const mats = {
    concreto: new T.MeshStandardMaterial({map: tex.concreto, roughness: 0.9, color: 0xe6d8c0, envMapIntensity: .5}), madeira: new T.MeshStandardMaterial({map: tex.madeira, roughness: 0.85, color: 0xc7b49c}),
    telha: new T.MeshStandardMaterial({map: tex.telha, roughness: 0.78}), forro: new T.MeshStandardMaterial({map: tex.madeira, roughness: 0.9, color: 0xd8c3a2})
  }
  for (const k of Object.keys(lotes)) if (lotes[k].length) { const m = new T.Mesh(mergeGeometries(lotes[k]), mats[k]); m.castShadow = k !== 'forro'; m.receiveShadow = true; m.name = 'estacao-' + k; grupo.add(m) }
  for (const [lote, cor, r, m] of [[chapa, 0x7d3a2c, .5, .25], [claro, 0xeee6d4, .8, 0], [ferro, 0x24483a, .55, .3]]) {
    const q = new T.Mesh(mergeGeometries(lote), new T.MeshStandardMaterial({color: cor, roughness: r, metalness: m, envMapIntensity: .7})); q.castShadow = q.receiveShadow = true; q.name = 'estacao-cobertura'; grupo.add(q)
  }
  // passageiros esperando
  pecas.filter(p => p.id === 'piso').forEach((c, i) => { if (i % 2) { const g = criar('gente'); g.position.set(c.c[0] + (i - 2) * .3, c.c[1] + c.h, c.c[2] + c.n[2] * .25); g.rotation.y = i * 1.3; grupo.add(g) } })
  // faixa amarela de segurança na borda do piso, banco e lâmpadas
  const faixas = [], bancos = [], bulbos = []
  const pisos = pecas.filter(p => p.id === 'piso'), pilares = pecas.filter(p => p.id === 'pilar')
  for (const c of pisos) {
    const g = new T.BoxGeometry(2 * 0.07, 0.012, 2 * c.a * 0.96); g.applyMatrix4(base({...c, c: [c.c[0] - c.n[0] * (c.l - 0.1), c.c[1] + c.h + 0.006, c.c[2] - c.n[2] * (c.l - 0.1)]})); faixas.push(g)
  }
  const meio = pisos[Math.floor(pisos.length / 2)]
  for (const k of [-1, 1]) {
    const g = new T.BoxGeometry(0.4, 0.38, 1.3); g.applyMatrix4(base({...meio, c: [meio.c[0] + meio.n[0] * (meio.l - 0.45) + meio.t[0] * k * 5, meio.c[1] + meio.h + 0.19, meio.c[2] + meio.n[2] * (meio.l - 0.45) + meio.t[2] * k * 5]})); bancos.push(g)
  }
  for (const c of pilares) {
    const g = new T.SphereGeometry(0.085, 12, 8); g.translate(c.c[0] - c.n[0] * 0.9, c.c[1] + c.h - 0.55, c.c[2] - c.n[2] * 0.9); bulbos.push(g)
  }
  const my = G.yPerfil(118, 'norte') - 0.3
  { const g = new T.BoxGeometry(0.22, 0.22, 0.22); g.translate(118, my + 2.75, 36); bulbos.push(g) }
  const mf = new T.Mesh(mergeGeometries(faixas), new T.MeshStandardMaterial({color: 0xe8c32e, roughness: 0.8})); mf.receiveShadow = true
  const mb = new T.Mesh(mergeGeometries(bancos), new T.MeshStandardMaterial({map: tex.madeira, roughness: 0.9, color: 0x9c7d5a})); mb.castShadow = true; mb.receiveShadow = true
  const lampada = new T.MeshBasicMaterial({color: 0xe8e2d0}), ml = new T.Mesh(mergeGeometries(bulbos), lampada)
  grupo.add(mf, mb, ml)
  // placa com o nome, voltada para a via (fixa na beira da cobertura, a meia altura entre pilares)
  const placaTex = canvas(512, 96, (ctx, W, H) => {
    ctx.fillStyle = '#1f4a38'; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = '#efe6cf'; ctx.lineWidth = 5; ctx.strokeRect(6, 6, W - 12, H - 12)
    ctx.fillStyle = '#efe6cf'; ctx.font = 'bold 47px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('SERRA DAS PONTES', W / 2, H / 2 + 3)
  })
  const placa = new T.Mesh(new T.PlaneGeometry(2.9, 0.54), new T.MeshStandardMaterial({map: placaTex, roughness: 0.7}))
  const cob = pecas.filter(p => p.id === 'cobertura'), cm = cob[Math.floor(cob.length / 2)]
  placa.position.set(cm.c[0] - cm.n[0] * (cm.l - 0.02), cm.c[1] - 0.46, cm.c[2] - cm.n[2] * (cm.l - 0.02))
  placa.lookAt(placa.position.x - cm.n[0], placa.position.y, placa.position.z - cm.n[2]) // a face da textura vira para a via
  grupo.add(placa)
  // luz quente localizada e brilho falso para o perfil Leve
  const lm = pisos[Math.floor(pisos.length / 2)]
  const luz = new T.PointLight(0xffc27a, 0, 30, 2); luz.position.set(lm.c[0], lm.c[1] + E.alturaCobertura - 0.9, lm.c[2]); luz.name = 'luz-estacao'
  const bt = canvas(64, 64, (ctx, W, H) => { const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2); g.addColorStop(0, 'rgba(255,210,140,.85)'); g.addColorStop(1, 'rgba(255,190,110,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H) })
  const brilho = new T.Mesh(new T.PlaneGeometry(13, 4.2), new T.MeshBasicMaterial({map: bt, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.7})); brilho.name = 'brilho-estacao'
  brilho.position.set(lm.c[0], lm.c[1] + lm.h + 0.03, lm.c[2]); brilho.rotation.x = -Math.PI / 2; brilho.rotation.z = -Math.atan2(lm.t[2], lm.t[0]); brilho.visible = false
  grupo.add(luz, brilho)
  return {grupo, luz, brilho, lampada}
}
