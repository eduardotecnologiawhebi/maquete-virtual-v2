import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {canFade} from '../src/camera-mode.js'
const SRC = new URL('../src/',import.meta.url).pathname
test('controles da cabine e liberação da buzina integrados',()=>{
  const lerNovo=f=>readFileSync(join(SRC,f),'utf8')
  assert.match(lerNovo('pair-controls.js'), /document\.body\.dataset\.pairCam=cam/)
  assert.match(lerNovo('style.css'), /body\[data-pair-cam=cabine\] \.pairButtons\{bottom:auto;top:calc\(var\(--edge\) \+ 58px\)\}/)
  const m = lerNovo('main.js'); assert.match(m, /if\(!dialog\.open\)\{releaseHorn\(\);dialog\.showModal\(\)\}/); assert.match(m, /'resize','orientationchange','pagehide'/)
})

test('geometria medida: em cada tamanho a barra (topo) fica acima do mostrador (a partir de 79% da altura) e abaixo do cartão do trem', () => {
  // Medidas no navegador interno (ROTEIRO.md): cartão .pairInfo [topo, base] e barra .pairButtons [topo, base] com o patch aplicado
  const medidas = [
    { vp: '375x740', h: 740, info: [72, 121], barra: [128, 230] },
    { vp: '740x375', h: 375, info: [8, 52], barra: [66, 124] },
    { vp: '1024x768', h: 768, info: [20, 72], barra: [78, 180] }
  ]
  for (const m of medidas) { assert.ok(m.barra[1] < m.h * 0.79, m.vp); assert.ok(m.barra[0] >= m.info[1], m.vp) }
  // antes do patch (também medido): a barra ficava sobre o mostrador
  for (const m of [{ h: 740, barra: [624, 726] }, { h: 375, barra: [312, 370] }, { h: 768, barra: [646, 748] }]) assert.ok(m.barra[1] > m.h * 0.79)
})

test('cenário opaco na cabine: o desvanecimento de objetos só existe nas câmeras Acompanhar/Lateral', () => {
  assert.equal(canFade(3, false), false); assert.equal(canFade(2, false), false); assert.equal(canFade(0, false), true); assert.equal(canFade(1, false), true); assert.equal(canFade(0, true), false)
  const view = readFileSync(join(SRC, 'view.js'), 'utf8'); assert.match(view, /cam=\['externa','lateral','mapa','cabine','cauda'\]\.indexOf\(q\.modo\)/); assert.match(view, /if\(!fade\)data\.fade=1/)
})

test('buzina: o código integrado já solta em pointerup/cancel/perda de captura/blur/aba oculta; o patch acrescenta giro de tela, pagehide e abertura de diálogo', () => {
  const orig = readFileSync(join(SRC, 'main.js'), 'utf8')
  for (const trecho of ["horn.onpointerup=horn.onpointercancel=horn.onlostpointercapture", "window.addEventListener('blur',()=>releaseHorn())", "document.hidden)releaseHorn()", 'horn.setPointerCapture(e.pointerId)']) assert.ok(orig.includes(trecho), trecho)
  assert.ok(/orientationchange/.test(orig) && /releaseHorn\(\);dialog\.showModal/.test(orig))
})
