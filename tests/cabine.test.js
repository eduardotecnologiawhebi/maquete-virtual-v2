import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { criarCabine, MOTORES_PADRAO, LIMITES } from '../src/cabine.mjs'
import { criarSimulacao as encontro } from '../src/encontro.mjs'
import { criarSimulacao as blocos } from '../src/blocos.mjs'
import { viasParaPoses } from '../src/mapas.mjs'
import { poses } from '../src/poses.mjs'

const frustum = (cam, aspecto) => { const c = new THREE.PerspectiveCamera(cam.fov, aspecto, cam.near, cam.far); c.position.fromArray(cam.posicao); c.lookAt(...cam.alvo); c.updateMatrixWorld(); c.updateProjectionMatrix(); return p => { const v = new THREE.Vector3(...p).project(c); return { x: v.x, y: v.y, z: v.z, dentro: v.z > -1 && v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 } } }

test('motores e cores iguais aos de models.js; contrato e recusas', () => {
  const src = readFileSync(new URL('../src/models.js', import.meta.url), 'utf8')
  const linhas = [...src.matchAll(/\['([^']+)','[^']+','\d+',(0x[0-9a-f]+),/g)].map(m => ({ nome: m[1], cor: Number(m[2]) }))
  assert.deepEqual(MOTORES_PADRAO.map(m => ({ ...m })), linhas)
  const sim = encontro(), c = criarCabine(sim)
  assert.throws(() => criarCabine({}), TypeError); assert.throws(() => c.seguir('Z'), RangeError); assert.throws(() => c.modo('x'), RangeError); assert.throws(() => c.olharPara('x'), RangeError); assert.throws(() => c.atualizar(-1), RangeError)
})

test('câmeras idênticas às fórmulas de view.js (cabine, acompanhar, lateral, aérea)', () => {
  const sim = encontro(); sim.atualizar(2); const c = criarCabine(sim), e = sim.obterEstado(), vias = viasParaPoses(sim.mapa), loco = poses(vias, e, 'A', sim.mapa.trens[0].composicao).unidades[0]
  const eixo = new THREE.Vector3(0, 1, 0), head = new THREE.Vector3(loco.x, 0, loco.z), a = loco.rotacaoY
  let q = c.atualizar(0, e).camera
  const pos = new THREE.Vector3(-1.48, 1.51, 0).applyAxisAngle(eixo, a).add(head), alvo = new THREE.Vector3(-1, -0.11, 0).applyAxisAngle(eixo, a).add(pos)
  assert.equal(q.vista, 'cabine'); assert.ok(pos.distanceTo(new THREE.Vector3(...q.posicao)) < 1e-9 && alvo.distanceTo(new THREE.Vector3(...q.alvo)) < 1e-9); assert.equal(q.fov, 64)
  c.modo('externa'); q = c.atualizar(0, e).camera
  const t = new THREE.Vector3(0.4, 0.76, 0).applyAxisAngle(eixo, a).add(head), th = -0.69 + a, el = 0.305, off = new THREE.Vector3(Math.sin(th) * Math.cos(el), Math.sin(el), Math.cos(th) * Math.cos(el))
  assert.ok(t.clone().addScaledVector(off, 10.55).distanceTo(new THREE.Vector3(...q.posicao)) < 1e-9 && t.distanceTo(new THREE.Vector3(...q.alvo)) < 1e-9 && q.fov === 34)
  c.modo('lateral'); q = c.atualizar(0, e).camera; assert.equal(q.vista, 'lateral'); assert.ok(Math.abs(new THREE.Vector3(...q.posicao).sub(t).length() - 11) < 1e-9)
  c.modo('mapa'); q = c.atualizar(0, e).camera; assert.ok(q.posicao[1] > 100 && q.alvo.every(v => v === 0) && q.far > 300)
})

test('só a locomotiva do trem seguido some na cabine; ao trocar ela volta e a outra composição fica visível', () => {
  const sim = encontro(), c = criarCabine(sim); let q = c.atualizar(0.1)
  assert.equal(q.visibilidade.A[0], false); assert.ok(q.visibilidade.A.slice(1).every(Boolean) && q.visibilidade.B.every(Boolean)); assert.equal(q.cenario.desvanecer, false); assert.equal(q.cenario.opacidade, 1)
  assert.ok(q.mudancas.some(m => m.trem === 'A' && m.indice === 0 && m.visivel === false))
  c.seguir('B'); q = c.atualizar(0.1)
  assert.equal(q.visibilidade.B[0], false); assert.equal(q.visibilidade.A[0], true); assert.deepEqual(q.mudancas.map(m => `${m.trem}${m.indice}${m.visivel}`).sort(), ['A0true', 'B0false'])
  assert.equal(q.painel.nomeMotor, MOTORES_PADRAO[1].nome); assert.equal(q.painel.corMotor, 0xc3222b)
  c.modo('externa'); q = c.atualizar(0.1); assert.ok(q.visibilidade.A.every(Boolean) && q.visibilidade.B.every(Boolean)); assert.equal(q.cenario.desvanecer, true)
  c.modo('mapa'); assert.equal(c.atualizar(0.1).cenario.desvanecer, false)
})

test('velocidade real no painel, inclusive esperando; motivo explicado', () => {
  const sim = encontro(); sim.definirVelocidade('A', 26); sim.definirVelocidade('B', 24); const c = criarCabine(sim); let achou = null
  for (let i = 0; i < 900 * 10 && !achou; i++) { sim.atualizar(0.1); const e = sim.obterEstado(), A = e.trens[0]; const q = c.atualizar(0.1, e); assert.ok(Math.abs(q.painel.kmh - A.v) < 1e-9); if (A.situacao === 'esperando' && A.v < 0.5) achou = q }
  assert.ok(achou, 'houve espera'); assert.ok(achou.painel.esperando && achou.painel.kmh < 0.5 && /esperando/.test(achou.painel.texto))
})

test('primeiro encontro: o trem B passa à ESQUERDA de A e a locomotiva de B fica à vista; olhar de lado enquadra a passagem', () => {
  const sim = encontro(), c = criarCabine(sim), vias = viasParaPoses(sim.mapa); let tEnc = null, visivelAntes = 0, quadroEnc = null, primeiroAFrente = null
  for (let i = 0; i < 12 * 20 && tEnc === null; i++) {
    sim.atualizar(0.05); const e = sim.obterEstado(), q = c.atualizar(0.05, e), P = poses(vias, e, 'B', sim.mapa.trens[1].composicao).unidades[0], f = frustum(q.camera, 16 / 9)(([P.x, 1, P.z]))
    if (f.dentro && primeiroAFrente === null) primeiroAFrente = e.t; if (f.dentro) visivelAntes = e.t
    if (e.encontros.primeiro) { tEnc = e.encontros.primeiro.t; quadroEnc = q }
  }
  assert.ok(tEnc >= 5 && tEnc <= 12, `encontro em ${tEnc}`); assert.equal(quadroEnc.ladoDaPassagem, 'esquerda'); assert.ok(quadroEnc.distanciaDoOutroM < 40, 'a 18–25 m um do outro')
  assert.ok(primeiroAFrente !== null && tEnc - primeiroAFrente >= 1.5, `a locomotiva de B aparece de frente ${(tEnc - primeiroAFrente).toFixed(1)} s antes de cruzar`)
  // olhando para a passagem (toque no botão): giro vai a +1,0 (≤ 1,1 de view.js) e B fica dentro do campo de visão no instante do cruzamento
  const s2 = encontro(), c2 = criarCabine(s2); c2.olharPara('passagem'); let q2
  for (let i = 0; i < (tEnc + 0.5) * 20; i++) { s2.atualizar(0.05); q2 = c2.atualizar(0.05, s2.obterEstado()) }
  assert.ok(q2.giro > 0.9 && q2.giro <= LIMITES.giro + 1e-9, `giro ${q2.giro}`)
  const e2 = s2.obterEstado(), B = poses(vias, e2, 'B', s2.mapa.trens[1].composicao)
  for (const aspecto of [16 / 9, 9 / 16]) { const f = frustum(q2.camera, aspecto); assert.ok(B.unidades.slice(0, 2).some(u => f([u.x, 1, u.z]).dentro), `B à vista olhando de lado (aspecto ${aspecto.toFixed(2)})`) }
  c2.olharPara('frente'); for (let i = 0; i < 80; i++) q2 = c2.atualizar(0.05); assert.ok(Math.abs(q2.giro) < 0.02)
})

test('toque: arrastar gira como em view.js (limite ±1,1) e volta ao soltar; zoom limitado', () => {
  const sim = blocos(), c = criarCabine(sim); c.atualizar(0.1)
  c.arrastar(-100); assert.ok(Math.abs(c.atualizar(0, sim.obterEstado()).giro - 0.6) < 1e-9); c.arrastar(-1000); assert.equal(c.atualizar(0).giro, LIMITES.giro)
  c.soltar(); let q; for (let i = 0; i < 100; i++) q = c.atualizar(0.05); assert.equal(q.giro, 0)
  c.zoom(100); assert.equal(c.atualizar(0).camera.fov, 86 > 64 * 2.5 ? 86 : 86); assert.throws(() => c.zoom(0), RangeError)
  c.arrastar(0, 1e6); assert.equal(c.atualizar(0).inclinacao, LIMITES.inclinacaoMax)
})

test('controles discretos: esmaecem após inatividade, voltam com o toque e não cobrem o velocímetro', () => {
  const sim = encontro(), c = criarCabine(sim, { inatividadeS: 4 }); let q = c.atualizar(1)
  assert.equal(q.controles.opacidade, 1); q = c.atualizar(2.9); assert.equal(q.controles.opacidade, 1); q = c.atualizar(2); assert.ok(q.controles.opacidade < 1 && q.controles.opacidade >= 0.15)
  q = c.atualizar(5); assert.equal(q.controles.opacidade, 0.15); assert.equal(q.controles.visivel, false); c.interagir(); q = c.atualizar(0); assert.equal(q.controles.opacidade, 1)
  for (const [w, h] of [[1280, 720], [390, 844], [844, 390]]) {
    const r = q.layout(w, h); assert.equal(r.length, q.controles.botoes.length); for (const b of r) { assert.ok(b.w >= 44 && b.h >= 44 && b.x >= 0 && b.x + b.w <= w && b.y + b.h <= h) }
    const zona = q.zonaPainel; if (q.camera.vista === 'cabine' && q.projecao) { // painel da cabine (−0,65; 0,56; 0 no referencial da locomotiva), estimado com ±0,3 × ±0,18
      const loco = poses(viasParaPoses(sim.mapa), sim.obterEstado(), 'A', sim.mapa.trens[0].composicao).unidades[0], a = loco.rotacaoY, cam = q.projecao
      const cantos = [[-0.3, -0.18], [0.3, -0.18], [-0.3, 0.18], [0.3, 0.18]].map(([dz, dy]) => new THREE.Vector3(-0.65, 0.56 + dy, dz).applyAxisAngle(new THREE.Vector3(0, 1, 0), a).add(new THREE.Vector3(loco.x, 0, loco.z)).project(cam))
      const xs = cantos.map(v => (v.x + 1) / 2 * (w)), ys = cantos.map(v => (1 - v.y) / 2 * (h)), pz = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
      for (const b of r) assert.ok(b.x >= pz.x1 || b.x + b.w <= pz.x0 || b.y >= pz.y1 || b.y + b.h <= pz.y0, `controle ${b.id} sobre o painel em ${w}x${h}`)
    }
    for (const b of r) assert.ok(!(b.x < zona.x1 * w && b.x + b.w > zona.x0 * w && b.y < zona.y1 * h && b.y + b.h > zona.y0 * h) || zona.x1 === 0, `controle ${b.id} sobre o velocímetro em ${w}x${h}`)
  }
  assert.ok(!/\bdocument\.|window\.|process\b|import\.meta|localStorage/.test(readFileSync(new URL('../src/cabine.mjs', import.meta.url), 'utf8')))
})
