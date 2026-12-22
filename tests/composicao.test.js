import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validarComposicao, listarVagoes, textoCompacto, empacotarTipos, desempacotarTipos, lerComposicao, bytesDaV8, versaoMinima, exigirComposicao, TIPOS, limiteVagoes, MAX_VAGOES, comprimentoM } from '../src/composicao.mjs'
import { encode, decode } from '../src/storage.js'
import { original, makeTrack } from '../src/track.js'
import { boards } from '../src/maps.js'
import { addSiding } from '../src/siding.js'
import { setMountain } from '../src/mountain.js'
import * as circ from '../src/circulacao.mjs'

const bytesDe = s => Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
const todas = () => { const out = [[]]; for (let n = 1; n <= MAX_VAGOES; n++) { const prev = out.filter(x => x.length === n - 1); for (const p of prev) for (const t of TIPOS) out.push([...p, t]) } return out }

test('A quantidade antiga vira a formação equivalente de carga, com contagem e comprimento', () => {
  for (let n = 0; n <= 5; n++) {
    const r = validarComposicao(n)
    assert.ok(r.ok && r.legado); assert.deepEqual(r.composicao, Array(n).fill('carga')); assert.equal(r.vagoes, n)
    assert.deepEqual(r.contagem, { carga: n, tanque: 0, passageiros: 0 })
    assert.ok(Math.abs(r.comprimentoM - circ.comprimentoDoTrem(n)) < 1e-9)
    assert.ok(Math.abs(r.comprimentoU * 3 - r.comprimentoM) < 1e-9)
  }
  assert.equal(validarComposicao(0).texto, 'Só a locomotiva.')
  assert.equal(validarComposicao(1).texto, 'Locomotiva e 1 vagão de carga.')
})

test('Composições mistas: contagem por tipo, comprimento em metros e texto', () => {
  const r = validarComposicao(['carga', 'tanque', 'passageiros', 'tanque'])
  assert.ok(r.ok && !r.legado)
  assert.deepEqual(r.contagem, { carga: 1, tanque: 2, passageiros: 1 })
  assert.equal(r.vagoes, 4); assert.ok(Math.abs(r.comprimentoM - (15.54 + 4 * 16.89)) < 1e-9)
  assert.equal(r.texto, 'Locomotiva e 1 vagão de carga, 2 vagões-tanque e 1 carro de passageiros.')
  assert.equal(validarComposicao(['passageiros', 'passageiros']).texto, 'Locomotiva e 2 carros de passageiros.')
})

test('Aceita texto compacto, nomes por extenso e variações de caixa', () => {
  assert.deepEqual(validarComposicao('CTP').composicao, ['carga', 'tanque', 'passageiros'])
  assert.deepEqual(validarComposicao('ctp').composicao, ['carga', 'tanque', 'passageiros'])
  assert.deepEqual(validarComposicao('carga, tanque passageiro').composicao, ['carga', 'tanque', 'passageiros'])
  assert.deepEqual(validarComposicao(['Carga', ' TANQUE ', 'p']).composicao, ['carga', 'tanque', 'passageiros'])
  assert.deepEqual(validarComposicao('').composicao, []); assert.ok(validarComposicao('').ok)
  assert.equal(textoCompacto(['carga', 'tanque', 'passageiros']), 'CTP'); assert.equal(textoCompacto(2), 'CC'); assert.equal(textoCompacto('tp'), 'TP')
})

test('Rejeita entradas inválidas com mensagens em português, sem lançar', () => {
  const casos = [9, -1, 2.5, NaN, null, undefined, {}, true, ['carga', 'trem'], ['carga', 3], 'XYZ', Array(9).fill('tanque'), 'CCCCCCCCC']
  for (const c of casos) {
    const r = validarComposicao(c)
    assert.equal(r.ok, false, JSON.stringify(c)); assert.ok(r.erros.length > 0); assert.ok(r.erros.every(e => /[.]$/.test(e) && !/undefined|NaN \(/.test(e)), r.erros.join('|'))
    assert.deepEqual(r.composicao, []); assert.equal(r.vagoes, 0)
  }
  assert.match(validarComposicao(9).erros[0], /entre 0 e 8/)
  assert.match(validarComposicao(['carga', 'trem']).erros[0], /Vagão 2: tipo desconhecido \("trem"\)/)
  assert.throws(() => exigirComposicao(9), RangeError); assert.throws(() => listarVagoes(['x']), RangeError); assert.throws(() => textoCompacto(9), RangeError)
})

test('listarVagoes: tipo, posição atrás da locomotiva, comprimento e argumentos de models.train', () => {
  const l = listarVagoes(['carga', 'tanque', 'passageiros'])
  assert.deepEqual(l.map(v => v.tipo), ['carga', 'tanque', 'passageiros'])
  l.forEach((v, i) => assert.ok(Math.abs(v.deslocamentoU + (i + 1) * 5.63) < 1e-9))
  assert.deepEqual(l.map(v => v.argumentosTrain), [{ wagon: 0, tanker: false }, { wagon: 1, tanker: true }, { wagon: 2, tanker: 'passageiros' }])
  assert.ok(l.every(v => v.comprimentoU === 5.63 && Math.abs(v.comprimentoM - 16.89) < 1e-9 && v.rotulo && v.letra))
  assert.deepEqual(listarVagoes(0), []); assert.equal(listarVagoes(5).length, 5)
  assert.deepEqual(listarVagoes(2).map(v => v.argumentosTrain.tanker), [false, false]) // legado: carga
})

test('Serialização v8: todas as 9841 composições ida e volta, 2 bits por vagão', () => {
  const lista = todas(); assert.equal(lista.length, 9841)
  const vistos = new Set()
  for (const c of lista) {
    const p = empacotarTipos(c)
    assert.ok(p.tipos < 1 << 16 && p.bytes.every(b => b >= 0 && b < 256) && p.cars === c.length)
    const d = desempacotarTipos(p.cars, p.tipos)
    assert.ok(d.ok); assert.deepEqual(d.composicao, c)
    const chave = p.cars + ':' + p.tipos; assert.ok(!vistos.has(chave)); vistos.add(chave) // injetivo
    assert.equal(p.somenteCarga, c.every(t => t === 'carga'))
    assert.equal(bytesDaV8(c) === null, p.somenteCarga)
    assert.equal(lerComposicao([8, 0, p.cars, 10, 2, 1, ...p.bytes, 4]).composicao.join(), c.join())
  }
  assert.deepEqual(empacotarTipos(['tanque', 'passageiros', 'carga']).bytes, [0b00_10_01, 0]) // vagão 0 nos bits menos significativos
  assert.equal(versaoMinima(['carga', 'carga'], 3), 3); assert.equal(versaoMinima(['carga', 'tanque'], 3), 8)
})

test('Serialização inválida é recusada: tipo 3, bits sobrando, quantidade fora de 0–8', () => {
  assert.equal(desempacotarTipos(2, 0b11).ok, false)
  assert.equal(desempacotarTipos(1, 0b0100).ok, false) // bit de vagão inexistente
  assert.equal(desempacotarTipos(9, 0).ok, false); assert.equal(desempacotarTipos(-1, 0).ok, false); assert.equal(desempacotarTipos(1.5, 0).ok, false)
  assert.equal(desempacotarTipos(2, -1).ok, false)
  assert.equal(lerComposicao([8, 0, 2, 10, 2, 1]).ok, false) // v8 sem os dois bytes
  assert.equal(lerComposicao([9, 0, 2, 10, 2, 1, 0, 0]).ok, false); assert.equal(lerComposicao([0, 0, 2, 10, 2, 1]).ok, false)
  assert.equal(lerComposicao([3, 0, 9, 10, 2, 1]).ok, false) // legado com 9 vagões
  assert.equal(lerComposicao('x').ok, false)
})

test('Leitura das versões 1 a 7: códigos reais de storage.encode viram vagões de carga', () => {
  const siding = addSiding(makeTrack([[22, 12], [-22, 12], [-22, -12], [22, -12]], boards[0]), 0, 1)
  const base = { items: [], engine: 1, speed: 10, dir: 1, light: true, divert: false }
  const amplo = makeTrack([[22, 12], [-22, 12], [-22, -12], [22, -12]], boards[1])
  const casos = [
    [3, { ...base, track: original, cars: 4 }], [4, { ...base, track: amplo, cars: 2 }], [5, { ...base, track: siding, cars: 5 }],
    [6, { ...base, track: addSiding(makeTrack([[22, 12], [-22, 12], [-22, -12], [22, -12]], boards[0]), 0, 1, [20, 100]), cars: 0 }],
    [7, { ...base, track: setMountain(makeTrack([[22, 12], [-22, 12], [-22, -12], [22, -12]], boards[1]), { index: 0, tick: 40 }), cars: 3 }]
  ]
  for (const [v, s] of casos) {
    const bytes = bytesDe(encode(s))
    assert.equal(bytes[0], v, `versão gerada ${bytes[0]}`)
    const r = lerComposicao(bytes)
    assert.ok(r.ok && r.legado && r.versao === v && r.deslocamento === 0)
    assert.deepEqual(r.composicao, Array(s.cars).fill('carga'))
    assert.equal(decode(encode(s)).cars, s.cars) // o decode atual concorda com o legado
  }
  // v1 e v2 (sem pontos): cabeçalho de 6 bytes
  for (const v of [1, 2]) { const r = lerComposicao([v, 0, 3, 50, 2, 1]); assert.ok(r.ok && r.versao === v && r.composicao.length === 3 && r.legado) }
})

test('Proposta de v8 convive com a v7: mesmos primeiros bytes, dois bytes novos e deslocamento 2', () => {
  const s = { track: original, items: [], engine: 0, cars: 3, speed: 10, dir: 1, light: true, divert: false }
  const v3 = bytesDe(encode(s)), tipos = bytesDaV8(['carga', 'tanque', 'passageiros'])
  assert.deepEqual(tipos, [0b10_01_00, 0])
  const v8 = [8, ...v3.slice(1, 6), ...tipos, ...v3.slice(6)] // insere os dois bytes depois de `light`
  const r = lerComposicao(v8)
  assert.ok(r.ok && r.versao === 8 && r.deslocamento === 2 && !r.legado)
  assert.deepEqual(r.composicao, ['carga', 'tanque', 'passageiros'])
  // com o deslocamento, o restante do cabeçalho está onde a v7 o encontraria
  assert.equal(v8[6 + r.deslocamento], v3[6]) // quantidade de pontos
  assert.equal(v8[2], 3)
})

test('Comprimento: acompanha circulacao.comprimentoDoTrem para qualquer mistura (todos os vagões têm o mesmo passo)', () => {
  for (const c of todas()) assert.ok(Math.abs(validarComposicao(c).comprimentoM - circ.comprimentoDoTrem(c.length)) < 1e-9)
  assert.ok(Math.abs(comprimentoM(5) - circ.comprimentoDoTrem(5)) < 1e-9)
})

test('Módulo para navegador e entrada não é alterada', () => {
  assert.ok(!/\bprocess\b|import\.meta|^await |^import /m.test(readFileSync(new URL('../src/composicao.mjs', import.meta.url), 'utf8')))
  const e = ['carga', 'tanque']; const c = structuredClone(e); validarComposicao(e); listarVagoes(e); empacotarTipos(e); assert.deepEqual(e, c)
  const r = validarComposicao(e); r.composicao.push('x'); assert.deepEqual(e, c)
})

test('um trem com oito vagões pode ser salvo e compartilhado, respeitando a via', () => {
  assert.equal(limiteVagoes(original), 8)
  assert.equal(limiteVagoes({length:38}), 5)
  assert.equal(limiteVagoes({length:64,siding:{start:10,end:38}}), 5)
  for (const types of [Array(8).fill('carga'), validarComposicao('CTPCTPTP').composicao]) {
    const code = encode({track:original,engine:0,cars:8,types,items:[],speed:30,dir:1,light:true})
    const saved = decode(code)
    assert.equal(saved.cars, 8)
    assert.deepEqual(saved.types || Array(saved.cars).fill('carga'), types)
  }
})
