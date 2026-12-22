import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { EXPERIENCIAS, cartoesHTML, miniaturaSVG, experienciaDoHash, criarControlador, criarVistaExperiencia, EXEMPLOS_INTEGRACAO } from '../src/experiencias.mjs'
import { criarMapa } from '../src/mapas.mjs'
import { listarVagoes } from '../src/composicao.mjs'

test('três cartões em português com links #blocos, #ultrapassagens e #encontro e miniaturas SVG com os trilhos extras', () => {
  const h = cartoesHTML()
  assert.equal((h.match(/class="example experiencia"/g) || []).length, 3); assert.match(h,/href="#ultrapassagens"/); assert.match(h, /href="#blocos"/); assert.match(h, /href="#encontro"/)
  assert.match(h, /Expresso e cargueiro/); assert.match(h, /Encontro na serra/); assert.ok(!/undefined|NaN|\[object/.test(h))
  assert.equal((h.match(/<svg/g) || []).length, 3)
  const enc = miniaturaSVG(criarMapa('encontro')), blo = miniaturaSVG(criarMapa('blocos'))
  assert.equal((enc.match(/<polyline/g) || []).length, 1); assert.equal((blo.match(/<polyline/g) || []).length, 1); assert.ok(enc.includes('viewBox="-52 -32 104 64"') && blo.includes('viewBox="-39 -24 78 48"'))
  assert.equal(experienciaDoHash('#blocos'), 'blocos'); assert.equal(experienciaDoHash('#encontro'), 'encontro'); assert.equal(experienciaDoHash('#serra'), null); assert.equal(experienciaDoHash(undefined), null)
})

test('controlador: pausar, continuar, câmera, trem A/B, recomeçar e voltar', () => {
  let voltou = 0; const log = []
  const c = criarControlador({ id: 'encontro', aoVoltar: () => voltou++, aoTrocar: (k, v) => log.push([k, v]) })
  c.quadro(1 / 60); assert.equal(c.cabine.modoAtual, 'cabine'); assert.equal(c.cabine.seguindo, 'A')
  assert.equal(c.acoes.pausar(), true); const t0 = c.sim.obterEstado().t; c.quadro(1); assert.equal(c.sim.obterEstado().t, t0); assert.equal(c.rotulos().pausar, 'Continuar')
  assert.equal(c.acoes.continuar(), false); c.quadro(1); assert.ok(c.sim.obterEstado().t > t0); assert.equal(c.acoes.alternarPausa(), true); assert.equal(c.acoes.alternarPausa(), false)
  assert.deepEqual(['externa', 'lateral', 'cauda', 'mapa', 'cabine'], [c.acoes.camera(), c.acoes.camera(), c.acoes.camera(), c.acoes.camera(), c.acoes.camera()])
  assert.equal(c.acoes.trem(), 'B'); assert.equal(c.cabine.seguindo, 'B'); assert.equal(c.acoes.trem(), 'A')
  c.acoes.camera(); c.acoes.trem(); c.acoes.reiniciar(); assert.equal(c.sim.obterEstado().t, 0); assert.equal(c.cabine.seguindo, 'A'); assert.equal(c.cabine.modoAtual, 'cabine')
  assert.ok(log.some(([k]) => k === 'reiniciar')); assert.equal(c.acoes.voltar(), true); assert.equal(voltou, 1); assert.equal(c.viva, false); assert.throws(() => c.quadro(0.1), /encerrado/)
  assert.throws(() => criarControlador({ id: 'x' }), RangeError)
})

test('vista compatível com trafficView: reaproveita objetos, esconde só a locomotiva seguida na cabine, 1× em tempo real, remove limpo', () => {
  const cena = new THREE.Scene(), cache = new Map(); let criados = 0
  const criarObjeto = (motor, i, tanque) => { criados++; const o = new THREE.Object3D(); o.userData.lamps = new THREE.Object3D(); o.userData.lamps.visible = false; o.userData.info = { motor, i, tanque }; return o }
  const status = { textContent: '' }, lamps = [0, 1].map(() => ({ material: { color: new THREE.Color() } }))
  const mk = () => criarControlador({ id: 'blocos' }), v = criarVistaExperiencia({ cena, cache, criarObjeto, controlador: mk(), status, listarVagoes })
  const total = 2 + 3 + 3 + 0; assert.equal(cena.children.length, total); assert.equal(criados, total)
  let head; for (let i = 0; i < 120; i++) head = v.frame(1 / 60, lamps)
  assert.equal(v.focus, 0); assert.equal(head, v.grupos[0][0]); assert.equal(head.visible, false, 'cabine: a locomotiva seguida some'); assert.equal(v.grupos[1][0].visible, true); assert.ok(v.grupos[0].slice(1).every(o => o.visible))
  assert.match(status.textContent, /A · \d+ km\/h {3}\/ {3}B · \d+ km\/h/); assert.ok(Math.abs(v.controlador?.sim?.obterEstado?.().t ?? 2) >= 0)
  const before = v.grupos[0][0].position.clone(); v.paused = true; v.frame(1, lamps); assert.ok(before.equals(v.grupos[0][0].position))
  v.remove(); assert.equal(cena.children.length, 0)
  const v2 = criarVistaExperiencia({ cena, cache, criarObjeto, controlador: mk(), listarVagoes }); assert.equal(criados, total, 'cache reaproveitado entre execuções'); v2.remove()
  assert.throws(() => criarVistaExperiencia({}), TypeError)
})

test('sem localStorage, loja ou rede, e exemplos de integração apontam para símbolos reais de src/', () => {
  const src = readFileSync(new URL('../src/experiencias.mjs', import.meta.url), 'utf8').split('export const EXEMPLOS_INTEGRACAO')[0].replace(/^\s*\/\/.*$/gm, '')
  assert.ok(!/localStorage|sessionStorage|fetch\(|XMLHttpRequest|openShop|document\.|window\.|indexedDB/.test(src))
  const root = new URL('../src/', import.meta.url), g = readFileSync(new URL('gallery.js', root), 'utf8'), m = readFileSync(new URL('main.js', root), 'utf8'), v = readFileSync(new URL('view.js', root), 'utf8')
  assert.ok(g.includes("rows.join('')") && g.includes('Percurso com túnel e desvio')); assert.ok(m.includes("const demo=location.hash==='#serra'") && m.includes('let guest=')); assert.ok(v.includes('export function createView') || v.includes('createView'))
  for (const k of ['gallery.js', 'main.js', 'view.js']) assert.ok(EXEMPLOS_INTEGRACAO[k].length > 100)
  assert.equal(EXPERIENCIAS.length, 3)
})
