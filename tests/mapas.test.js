import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { criarMapa, viasParaPoses, viasParaLand, MAPAS, LIMITES } from '../src/mapas.mjs'
import { poses, distanciaRetangulos } from '../src/poses.mjs'
import { conflict, footprint } from '../src/layout.js'
import { validarComposicao } from '../src/composicao.mjs'
import { indiceDePontos, amostrar } from '../src/geo.mjs'

const mapas = { blocos: criarMapa('blocos'), encontro: criarMapa('encontro') }

test('contrato: campos, composições mistas e motores distintos, instância nova a cada chamada', () => {
  assert.deepEqual([...MAPAS], ['blocos', 'encontro', 'ultrapassagens'])
  for (const [id, m] of Object.entries(mapas)) {
    assert.equal(m.id, id)
    for (const k of ['nome', 'descricao', 'tabuleiro', 'track', 'items', 'viasExtras', 'rotas', 'trens', 'blocos', 'agulhas', 'sinais', 'limites']) assert.ok(m[k] !== undefined, `${id}.${k}`)
    assert.equal(m.trens.length, 2); assert.notEqual(m.trens[0].motor, m.trens[1].motor, 'motores distintos')
    for (const t of m.trens) { const c = validarComposicao(t.composicao); assert.ok(c.ok && Math.abs(c.comprimentoM - t.comprimentoM) < 1e-9 && t.vAlvoKmh > 0 && t.vAlvoKmh <= 40) }
    assert.ok(new Set(m.trens.flatMap(t => t.composicao)).size >= 2, 'composições mistas')
    for (const r of Object.values(m.rotas)) { assert.ok(Math.abs(r.voltaM - r.volta * 3) < 1e-9); const a = r.metros(10), b = r.nativa(r.cabeca + 10 / 3); assert.deepEqual(a, b) }
  }
  const a = criarMapa('blocos'), b = criarMapa('blocos')
  assert.notEqual(a, b); assert.notEqual(a.items, b.items); a.items.pop(); assert.equal(b.items.length, mapas.blocos.items.length)
  assert.throws(() => criarMapa('x'), RangeError)
})

test('blocos: o desvio é do jogo; os blocos particionam a volta de cada trem sem buracos nem sobreposição', () => {
  const m = mapas.blocos
  assert.ok(m.track.siding && m.viasExtras.length === 0 && m.tabuleiro === 1)
  for (const id of ['A', 'B']) {
    const V = m.rotas[id].voltaM, iv = m.blocos.flatMap(b => b.uso[id].map(i => ({ ...i, b: b.id }))).sort((x, y) => x.inicio - y.inicio)
    let fim = iv[0].inicio
    for (const i of iv) { assert.ok(Math.abs(i.inicio - fim) < 0.05 || (fim - i.inicio) % V < 1e-6, `${id}: buraco/sobreposição em ${i.b}: ${i.inicio} vs ${fim}`); fim = i.inicio + i.comp }
    assert.ok(Math.abs((fim - iv[0].inicio) - V) < 0.1 || Math.abs(fim - V - iv[0].inicio) < 0.1, `${id}: cobre a volta inteira (${fim.toFixed(1)} de ${V.toFixed(1)})`)
  }
  // o cargueiro cabe esperando no desvio e o expresso cabe esperando na principal, sem a cauda ficar na agulha de saída
  const D = m.blocos.find(b => b.id === 'D').uso.B[0].comp, P = m.blocos.find(b => b.id === 'P').uso.A[0].comp, [a, b] = m.trens
  assert.ok(b.comprimentoM + LIMITES.folgaCaudaM + LIMITES.margemParadaM <= D, `desvio ${D.toFixed(1)} m para ${b.comprimentoM.toFixed(1)} m`)
  assert.ok(a.comprimentoM + LIMITES.folgaCaudaM + LIMITES.margemParadaM <= P)
  assert.deepEqual(m.agulhas.map(x => x.id), ['J1', 'J2'])
})

test('encontro: trilhos próprios de B não repetem o trecho comum; A e B se espelham; sem editor genérico', () => {
  const m = mapas.encontro, [v] = m.viasExtras, comumU = m.geometria.comumU
  assert.equal(m.viasExtras.length, 1); assert.ok(Math.abs(v.length - (m.geometria.voltaU - comumU)) < 1e-9, 'comprimento = volta − trecho reto comum')
  const reta = amostrar(u => m.track.base.route(u), m.track.base.length, 0.05).slice(Math.round(0.5 / 0.05), Math.round((comumU - 0.5) / 0.05)) // o trecho reto central de A, sem as pontas (onde os trilhos se encontram)
  const idx = indiceDePontos(reta, 2)
  assert.ok(v.path.every(p => idx.distancia(p[0], p[1], 1) > 0.019), 'nenhum ponto do trilho extra sobre o trecho reto comum')
  assert.ok(idx.distancia(v.at(0)[0], v.at(0)[1], 1) < 0.8 && idx.distancia(v.at(v.length - 0.001)[0], v.at(v.length - 0.001)[1], 1) < 0.8, 'as pontas encostam nas duas agulhas')
  // espelho: a posição de B em c metros do trecho único = a de A em (compM − c)
  const T = m.blocos[0].uso.A[0].comp
  for (const f of [0.3, 0.5, 0.7]) { const a = m.rotas.A.metros(T * f), b = m.rotas.B.metros(T * (1 - f)); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.35, `espelho no trecho único f=${f}`) }
  assert.equal(m.blocos.length, 1); assert.equal(m.blocos[0].tipo, 'trecho-unico')
  // a geometria divide o espaço: A fica em z<0 fora do trecho único e B em z>0
  const pa = amostrar(m.rotas.A.nativa, m.rotas.A.volta, 1), pb = amostrar(m.rotas.B.nativa, m.rotas.B.volta, 1)
  assert.ok(pa.every(p => p[1] <= 1e-6) && pb.every(p => p[1] >= -1e-6))
})

test('decoração: nada sobre trilhos nem na segunda linha; encontro mantém a faixa central livre', () => {
  for (const [id, m] of Object.entries(mapas)) {
    assert.ok(m.items.length >= 40 && m.items.length <= m.track.board.maxItems, `${id}: ${m.items.length} peças`)
    assert.ok(m.items.some(i => i[0] === 6), 'estação'); assert.ok(m.items.some(i => i[0] === 2) && m.items.some(i => i[0] < 2))
    m.items.forEach((it, i) => assert.equal(conflict(it, m.items, i, m.track), '', `${id} item ${i} ${it}`))
    const linhas = [indiceDePontos(amostrar(m.rotas.A.nativa, m.rotas.A.volta)), indiceDePontos(amostrar(m.rotas.B.nativa, m.rotas.B.volta))]
    for (const it of m.items) { const [w, h] = footprint(it); for (const l of linhas) assert.ok(l.distancia(it[1], it[2], 8) >= Math.hypot(w, h) + LIMITES.folgaTrilho - 0.01 - 0, `${id} ${it} perto do trilho`) }
  }
  for (const it of mapas.encontro.items) assert.ok(Math.abs(it[2]) - footprint(it)[1] >= 8 - 1e-9, `faixa central: ${it}`)
})

test('adaptador land.js e poses.mjs: trilhos extras com at/length/path; poses iniciais sem sobreposição', () => {
  const m = mapas.encontro, [v] = viasParaLand(m)
  assert.ok(typeof v.at === 'function' && v.length > 100 && v.path.length > 500 && v.agulhas.length === 2)
  const [x, z] = v.at(v.length / 2); assert.equal(m.track.touches(x, z, 0.1, 0.1), true, 'o jogo reconhece o trilho de B')
  assert.equal(viasParaLand(mapas.blocos).length, 0)
  for (const m2 of Object.values(mapas)) {
    const vias = viasParaPoses(m2), estado = { trens: m2.trens.map(t => ({ id: t.id, comprimento: t.comprimentoM, s: t.s0 })) }
    const P = Object.fromEntries(m2.trens.map(t => [t.id, poses(vias, estado, t.id, t.composicao)]))
    for (const a of P.A.unidades) for (const b of P.B.unidades) assert.ok(distanciaRetangulos(a.retangulo, b.retangulo) > 0.5, `${m2.id}: início com trens muito próximos`)
    for (const id of ['A', 'B']) for (const e of P[id].engates) assert.ok(e.desalinho < 0.5 && e.folgaCorpos > 0)
  }
})

test('sinais e agulhas dentro da mesa e longe dos trilhos; sem DOM', () => {
  for (const m of Object.values(mapas)) {
    const linhas = [indiceDePontos(amostrar(m.rotas.A.nativa, m.rotas.A.volta)), indiceDePontos(amostrar(m.rotas.B.nativa, m.rotas.B.volta))]
    for (const s of m.sinais) { assert.ok(Math.abs(s.x) < m.track.board.x && Math.abs(s.z) < m.track.board.z); assert.ok(m.blocos.some(b => b.id === s.bloco)); assert.ok(['principal', 'avanco'].includes(s.tipo)); for (const l of linhas) assert.ok(l.distancia(s.x, s.z, 6) >= 1.35, `${s.id} muito perto do trilho`) }
    assert.ok(m.sinais.filter(s => s.tipo === 'principal').length >= m.blocos.length * (m.id === 'encontro' ? 2 : 1))
  }
  for (const f of ['mapas.mjs', 'nucleo.mjs', 'geo.mjs']) assert.ok(!/\bprocess\b|import\.meta|document\.|window\.|localStorage/.test(readFileSync(new URL('../src/' + f, import.meta.url), 'utf8')), f)
})

test('Expresso e cargueiro mantém os avisos separados dos demais postes', () => {
  const { sinais } = mapas.blocos
  assert.equal(sinais.filter(s => s.tipo === 'avanco').length, 13)
  for (const [i, a] of sinais.entries()) {
    for (const b of sinais.slice(i + 1)) {
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 4, a.id + ' perto de ' + b.id)
    }
  }
})
