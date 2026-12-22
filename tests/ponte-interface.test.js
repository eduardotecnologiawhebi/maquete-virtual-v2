import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gallery } from '../src/gallery.js'
import { cartaoPonteHTML, miniaturaPonteSVG } from '../src/ponte-cartao.mjs'
import { criarCameraPonte, afastar, CAIXAS, MODOS } from '../src/ponte-camera.mjs'
import { criarSomPonte, SALTO_MAXIMO_M } from '../src/ponte-som.mjs'
import { criarPonte, passoPonte, pedirOito, comandoPonte, veiculos, numeroDeVeiculos } from '../src/ponte-oito.mjs'
import { cenarios } from '../src/patio.mjs'

const fonte = n => readFileSync(new URL('../src/' + n, import.meta.url), 'utf8')

test('menu: um único cartão Dois trens na ponte, na mesma aba', () => {
  const html = gallery()
  assert.equal((html.match(/href="#ponte"/g) || []).length, 1)
  assert.match(html, /Dois trens na ponte/)
  assert.doesNotMatch(cartaoPonteHTML(), /target=/)
  assert.match(cartaoPonteHTML(), /class="example/)
  assert.match(miniaturaPonteSVG(), /<svg/)
  assert.ok(html.indexOf('#ponte') > html.indexOf('#encontro'), 'fica no grupo de dois trens, depois dos percursos')
  assert.equal((fonte('main.js').match(/href="#ponte"/g) || []).length, 0, 'sem segundo atalho no menu principal')
})

test('rota #ponte preservada e voltar à maquete / Maquetes dentro da ponte', () => {
  assert.match(fonte('start.js'), /#ponte/)
  const b = fonte('bridge.js')
  assert.match(b, /Voltar à maquete/); assert.match(b, /href="#"/); assert.match(b, /gallery\(\)/)
  assert.doesNotMatch(b, /target="_blank"|serraDebug|window\.__|diagn/i)
})

test('Em oito: botão acessível com ícone, aria-pressed, estado visível e sem reinício no clique', () => {
  const b = fonte('bridge.js')
  assert.match(b, /id="oito"[^>]*aria-pressed="false"/); assert.match(b, /icon\('branch'\)/)
  const m = b.match(/el\('oito'\)\.onclick=\(\)=>\{([\s\S]*?)\n  \}/)[1]
  assert.match(m, /pedirOito/); assert.doesNotMatch(m, /restart|resetScene|confirm/)
  assert.match(b, /aria-live="polite"/)
})

test('câmeras: cinco modos, foco independente e sem alterar a marcha', () => {
  assert.deepEqual([...MODOS], ['externa', 'lateral', 'mapa', 'cabine', 'cauda'])
  let S = pedirOito(criarPonte(cenarios[2]), true)
  for (let i = 0; i < 200; i++) S = passoPonte(S, 0.2)
  const P = { A: veiculos(S, 'A'), B: veiculos(S, 'B') }
  const cam = criarCameraPonte({ modo: 'cabine' })
  const q1 = cam.quadro(P, 0.016); cam.seguir('B'); const q2 = cam.quadro(P, 0.016)
  assert.equal(cam.modoAtual, 'cabine'); assert.notDeepEqual(q1.posicao, q2.posicao)
  const antes = JSON.stringify(S.d.trens.map(t => [t.s, t.v]))
  for (const m of MODOS) { cam.modo(m); for (const f of ['A', 'B']) { cam.seguir(f); const q = cam.quadro(P, 0.016); assert.ok(q.posicao.every(Number.isFinite) && q.alvo.every(Number.isFinite), m + f) } }
  assert.equal(JSON.stringify(S.d.trens.map(t => [t.s, t.v])), antes)
})

test('câmera: último vagão olha para a locomotiva e usa só veículos ativos; câmera não atravessa ponte nem galpão', () => {
  let S = criarPonte(cenarios[0])
  for (let i = 0; i < 300; i++) S = passoPonte(S, 0.2)
  const n = numeroDeVeiculos(S.d.trens[0])
  const cheio = veiculos(S, 'A', n), curto = veiculos(S, 'A', 2)
  const cam = criarCameraPonte({ modo: 'cauda' })
  const a = cam.quadro({ A: cheio, B: veiculos(S, 'B') }, 0.016), b = cam.quadro({ A: curto, B: veiculos(S, 'B') }, 0.016)
  assert.notDeepEqual(a.posicao, b.posicao)
  const dentro = (p, c) => p[0] > c[0] && p[0] < c[1] && p[1] > c[2] && p[1] < c[3] && p[2] > c[4] && p[2] < c[5]
  for (const c of CAIXAS) { const p = afastar([(c[0] + c[1]) / 2, (c[2] + c[3]) / 2, (c[4] + c[5]) / 2], [50, 1, 50]); assert.ok(!dentro(p, c), "câmera dentro de uma caixa sólida") }
})

test('cabine: aviso de esmaecer os controles sem interação', () => {
  const cam = criarCameraPonte({ modo: 'cabine', inatividadeS: 1 })
  const S = criarPonte(cenarios[0]), P = { A: veiculos(S, 'A'), B: veiculos(S, 'B') }
  assert.equal(cam.quadro(P, 0).controles.opacidade, 1)
  cam.quadro(P, 5); assert.ok(cam.quadro(P, 5).controles.opacidade < 0.4)
  cam.interagir(); assert.equal(cam.quadro(P, 0).controles.opacidade, 1)
})

function falso() {
  const log = { contextos: 0, osc: 0, fontes: 0 }
  class No { start() {} stop() {} connect(x) { return x ?? this } setValueAtTime() {} linearRampToValueAtTime() {} exponentialRampToValueAtTime() {} }
  const criarContexto = () => { log.contextos++; return { currentTime: 0, state: 'running', resume() {}, destination: new No(), createGain() { const n = new No(); n.gain = new No(); return n }, createBiquadFilter() { const n = new No(); n.frequency = {}; n.Q = {}; return n }, createOscillator() { log.osc++; const n = new No(); n.frequency = new No(); return n } } }
  const chamadas = []
  const railwayAudio = () => ({ set: (on, kmh) => chamadas.push(['set', on, kmh]), pass: (...a) => chamadas.push(['pass', ...a]), volume: v => chamadas.push(['vol', v]) })
  return { log, criarContexto, railwayAudio, chamadas }
}
test('som: nada antes do gesto, um único contexto, silêncio em pausa/aba oculta/diálogo e sem rajada', () => {
  const f = falso(), som = criarSomPonte({ criarContexto: f.criarContexto, railwayAudio: f.railwayAudio, gravacoes: ['a', 'b'] })
  som.quadro({ dtReal: .016, kmh: 30, sigmaM: 10 }); assert.equal(f.log.contextos, 0); assert.equal(som.audivel, false)
  som.alternar(); som.alternar(); som.alternar(); assert.equal(f.log.contextos, 1)
  assert.equal(som.audivel, true)
  const passes = () => f.chamadas.filter(c => c[0] === 'pass').length
  let sg = 100
  const q = o => som.quadro({ dtReal: .016, kmh: 30, foco: 'A', epoca: 0, sigmaM: sg += 0.2, ...o })
  q({}); q({}); q({}); assert.ok(passes() >= 2)
  const n0 = passes(); q({ pausado: true }); q({ oculto: true }); q({ dialogo: true }); assert.equal(passes(), n0)
  assert.deepEqual(f.chamadas.filter(c => c[0] === 'set').at(-1).slice(1, 2), [false])
  q({}); const n1 = passes(); q({ foco: 'B', sigmaM: 9000 }); assert.equal(passes(), n1, 'troca de foco não gera rajada')
  q({ foco: 'B', sigmaM: 9000.2 }); const n2 = passes(); q({ foco: 'B', sigmaM: 9000.2 + SALTO_MAXIMO_M + 5 }); assert.equal(passes(), n2, 'salto grande é ignorado')
  q({ epoca: 3, sigmaM: 5 }); assert.equal(passes(), n2, 'reinício não gera rajada')
})
test('som: buzina sustentada por fonte e liberada ao soltar; falha de áudio não derruba', () => {
  const f = falso(), som = criarSomPonte({ criarContexto: f.criarContexto, railwayAudio: f.railwayAudio, gravacoes: [] })
  assert.equal(som.buzinar('B'), true); assert.equal(som.buzinar('click'), false); assert.equal(som.tocando, true)
  assert.equal(som.soltar('click'), false); assert.equal(som.tocando, true)
  assert.equal(som.soltar('B'), true); assert.equal(som.tocando, false); assert.equal(f.log.contextos, 1)
  const ruim = criarSomPonte({ criarContexto: () => { throw new Error('sem áudio') }, railwayAudio: f.railwayAudio, gravacoes: [] })
  assert.throws(() => ruim.alternar()); assert.equal(ruim.audivel, false)
})
test('som: reaproveita as gravações e o volume do pacote e a buzina aprovada', () => {
  const b = fonte('bridge.js')
  assert.match(b, /rodagem\.mp3/); assert.match(b, /rodas\.mp3/); assert.match(b, /cordeiros:volume:v1/); assert.match(b, /KeyB/)
  assert.equal((b.match(/new AudioContext/g) || []).length, 1)
})
test('fumaça só no perfil Alto e instâncias reaproveitadas ao encurtar a composição', () => {
  const b = fonte('bridge.js')
  assert.match(b, /ehAlto\(quality\.profile\)/); assert.match(b, /m\.visible=j<count/)
})
