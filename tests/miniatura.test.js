// Rodada 16 · efeito de miniatura (foco raso) e suavização no perfil Alto dos mapas novos; perfis de qualidade e limites de resolução inalterados.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {criarMiniatura, focoMiniatura, MIN_AMOSTRAS} from '../src/miniatura.js'
import {profiles, resolution, qualityControl} from '../src/quality.js'

const falso = () => { const chamadas = []; return {chamadas, setRenderTarget: a => chamadas.push(['alvo', a?.isWebGLRenderTarget ? 'buffer' : a]), render: (s, c) => chamadas.push(['desenho', s.isScene ? 'cena' : '?', c.isCamera ? 'camera' : '?']), } }

test('Miniatura • foco só nas vistas externas; cabine, aérea e último vagão ficam nítidas', () => {
  const cam = new T.PerspectiveCamera(), alvo = new T.Vector3(3, 0, 4)
  assert.equal(focoMiniatura('externa', cam, alvo), 5); assert.equal(focoMiniatura('lateral', cam, alvo), 5)
  for (const m of ['cabine', 'mapa', 'cauda']) assert.equal(focoMiniatura(m, cam, alvo), -1)
})
test('Miniatura • alvo MSAA e profundidade só no Alto; encolhe para 1×1 nos outros perfis; desenha em dois passes', () => {
  const r = falso(), m = criarMiniatura(r)
  assert.ok(MIN_AMOSTRAS >= 4 && m.buffer.samples === MIN_AMOSTRAS && m.buffer.depthTexture)
  m.ajustar(1280, 720, true); assert.equal(m.buffer.width, 1280); assert.equal(m.buffer.height, 720); assert.ok(m.ativa)
  assert.ok(Math.abs(m.uniform.pixel.value.x - 1 / 1280) < 1e-12)
  m.ajustar(640, 360, false); assert.equal(m.buffer.width, 1); assert.equal(m.buffer.height, 1); assert.ok(!m.ativa)
  m.ajustar(1280, 720, true)
  const cam = new T.PerspectiveCamera(50, 1, 0.1, 1800), cena = new T.Scene()
  m.desenhar(cena, cam, 12)
  assert.deepEqual(r.chamadas.map(c => c[0] + ':' + c[1]), ['alvo:buffer', 'desenho:cena', 'alvo:null', 'desenho:cena']) // 1º: a cena no buffer; 2º: o quadro de pós-processamento na tela
  assert.equal(m.uniform.focus.value, 12); assert.equal(m.uniform.near.value, 0.1); assert.equal(m.uniform.far.value, 1800)
  m.desenhar(cena, cam, -1); assert.equal(m.uniform.focus.value, -1)
  m.liberar()
})
test('Miniatura • serra e ponte só usam o passe extra no perfil Alto, sem forçar o perfil nem mexer no Automático', () => {
  for (const [f, desenho] of [['serra.js', /if \(quality\.profile\.blur\) miniatura\.desenhar\(scene, camera, focoMiniatura\(modoCam, camera, suave\.alvo\)\); else renderer\.render\(scene, camera\)/], ['bridge.js', /if\(quality\.profile\.blur\)miniatura\.desenhar\(scene,cam,focoMiniatura\(q\.vista,cam,alvo\)\);else renderer\.render\(scene,cam\)/]]) {
    const src = readFileSync(new URL('../src/' + f, import.meta.url), 'utf8')
    assert.match(src, desenho, f); assert.match(src, /miniatura\.ajustar\(/, f)
    assert.doesNotMatch(src, /quality\.select\(['"]high|localStorage\.setItem\(qualityKey, ?['"]high/, f + ' não força o Alto')
    assert.match(src, /antialias: ?false/, f + ' mantém o contexto sem MSAA fora do Alto')
  }
  assert.doesNotMatch(readFileSync(new URL('../src/miniatura.js', import.meta.url), 'utf8'), /serraDebug|window\.__/)
})
