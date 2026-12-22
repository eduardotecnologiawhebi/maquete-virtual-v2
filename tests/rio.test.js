import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { encode, decode } from '../src/storage.js'
import { exemplos } from '../src/exemplos.mjs'
import { makeTrack, presetsFor, original } from '../src/track.js'
import { boards } from '../src/maps.js'
import { addSiding } from '../src/siding.js'
import { setMountain } from '../src/mountain.js'
import { avaliarPosicao, avaliarTodas } from '../src/encaixe.mjs'
import { empacotar, separar, capacidade, restaurar, cabeNaUrl, VERSAO_RIO, LIMITE_CODIGO, LIMITES } from '../src/rio.mjs'

const bytesDe = s => Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
const base = { items: [], engine: 1, cars: 2, speed: 10, dir: 1, light: true, divert: false }
const amplo = b => makeTrack([[22, 12], [-22, 12], [-22, -12], [22, -12]].map(p => p.map(v => Math.round(v * b.scale))), b)
const estados = () => [
  { ...base, track: original },
  { ...base, track: amplo(boards[1]), cars: 4 },
  { ...base, track: addSiding(amplo(boards[0]), 0, 1), cars: 5 },
  { ...base, track: addSiding(amplo(boards[1]), 0, 1, [20, 100]) },
  { ...base, track: setMountain(amplo(boards[1]), { index: 0, tick: 40 }), cars: 3 },
  { ...base, track: amplo(boards[0]), cars: 3, types: ['carga', 'tanque', 'passageiros'] } // v8
]

test('Ida e volta com códigos reais de storage.encode (versões 3 a 8): o código interno sai idêntico e o decode abre', () => {
  const vistos = new Set()
  for (const s of estados()) {
    const codigo = encode(s), v = bytesDe(codigo)[0]; vistos.add(v)
    const env = empacotar(codigo, { index: 0, tick: 100 })
    const b = bytesDe(env)
    assert.equal(b[0], VERSAO_RIO); assert.deepEqual(b.slice(1, 5), [0, 100, 0, 0]); assert.deepEqual(b.slice(5), bytesDe(codigo))
    const r = separar(env)
    assert.ok(r.ok && r.versao === 9); assert.equal(r.codigo, codigo); assert.deepEqual(r.rio, { index: 0, tick: 100 })
    const d = decode(r.codigo); assert.equal(d.cars, s.cars)
    if (s.types) assert.deepEqual(d.types, s.types)
    const candidate=avaliarPosicao(d.track,d.items,0,100)
    if(candidate.ok && !candidate.pecasAfetadas.length)assert.equal(encode(decode(env)),env)
    else assert.throws(()=>decode(env))
  }
  assert.deepEqual([...vistos].sort(), [3, 4, 5, 6, 7, 8]) // cobre todas as versões encapsuláveis
})

test('Os três exemplos de exemplos.mjs: ida e volta e a ponte restaurada pelo encaixe', () => {
  for (const e of exemplos) {
    const s = decode(e.codigo), c = avaliarTodas(s.track, s.items).aceitos[0]
    assert.ok(c)
    const env = empacotar(e.codigo, c), r = separar(env)
    assert.equal(r.codigo, e.codigo); assert.deepEqual(r.rio, { index: c.index, tick: c.tick })
    const de = decode(r.codigo), cand = restaurar(de, r.rio, avaliarPosicao)
    assert.ok(cand.ok); assert.equal(cand.index, c.index); assert.equal(cand.tick, c.tick); assert.deepEqual(cand.pontes.map(p => p.tick), c.pontes.map(p => p.tick))
  }
})

test('Sem rio: nada muda; links antigos e "#m=" continuam válidos', () => {
  const codigo = encode(estados()[1])
  assert.equal(empacotar(codigo, null), codigo); assert.equal(empacotar(codigo, undefined), codigo); assert.equal(empacotar(`  ${codigo}  `, null), codigo)
  for (const t of [codigo, '#m=' + codigo, 'https://exemplo.com/maquete/#m=' + codigo, ` ${codigo} `, '#' + codigo]) {
    const r = separar(t); assert.ok(r.ok, t); assert.equal(r.rio, null); assert.equal(r.codigo, codigo); assert.equal(r.versao, bytesDe(codigo)[0])
  }
  const env = empacotar(codigo, { index: 2, tick: 33 })
  assert.deepEqual(separar('https://x.y/#m=' + env).rio, { index: 2, tick: 33 })
})

test('Limites de index e tick: aceita os extremos e recusa o resto, sem arredondar', () => {
  const codigo = encode(estados()[0])
  for (const [i, t] of [[0, 0], [255, 65535], [0, 65535], [255, 0], [7, 256], [7, 255], [1, 1024]]) { const r = separar(empacotar(codigo, { index: i, tick: t })); assert.deepEqual(r.rio, { index: i, tick: t }) }
  for (const c of [{ index: -1, tick: 0 }, { index: 256, tick: 0 }, { index: 0, tick: 65536 }, { index: 0, tick: -1 }, { index: 1.5, tick: 0 }, { index: 0, tick: 2.25 }, { index: '1', tick: 0 }, { index: 0, tick: NaN }, { index: 0, tick: Infinity }, { index: 0 }, { tick: 0 }, {}]) assert.throws(() => empacotar(codigo, c), RangeError, JSON.stringify(c))
  for (const c of [5, 'x', true, { ok: false, index: 0, tick: 0 }]) assert.throws(() => empacotar(codigo, c), TypeError)
  assert.equal(LIMITES.index, 255); assert.equal(LIMITES.tick, 65535)
})

test('Entradas inválidas em empacotar e separar (separar nunca lança)', () => {
  for (const c of [null, undefined, '', '   ', 5, {}, 'a b', 'abc$', '@@@']) if (c !== null && c !== undefined) assert.throws(() => empacotar(c, { index: 0, tick: 0 }), c === '' || c === '   ' || typeof c !== 'string' || /[^A-Za-z0-9_-]/.test(c.trim()) ? TypeError : RangeError)
  assert.throws(() => empacotar(null, { index: 0, tick: 0 }), TypeError)
  assert.throws(() => empacotar('AAAAAA', { index: 0, tick: 0 }), RangeError) // versão 0
  assert.throws(() => empacotar(codigoVersao(2), { index: 0, tick: 0 }), RangeError) // v2 não é encapsulável
  assert.throws(() => empacotar(codigoVersao(9), { index: 0, tick: 0 }), RangeError) // sem envelope dentro de envelope
  assert.throws(() => empacotar('AAA', { index: 0, tick: 0 }), RangeError) // curto
  for (const t of [undefined, null, 5, {}, '', '   ', '#m=', 'abc$%', 'A'.repeat(LIMITE_CODIGO + 1), '!!!!']) { const r = separar(t); assert.equal(r.ok, false); assert.ok(r.erro.endsWith('.') && r.rio === null && r.codigo === null) }
  const env = bytesDe(empacotar(encode(estados()[0]), { index: 1, tick: 2 }))
  const reenc = b => btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
  const flags = env.slice(); flags[4] = 1
  assert.match(separar(reenc(flags)).erro, /mais nova/)
  assert.match(separar(reenc(env.slice(0, 9))).erro, /incompleto/)
  const ruim = env.slice(); ruim[5] = 2; assert.match(separar(reenc(ruim)).erro, /Versão interna 2/)
  const aninhado = env.slice(); aninhado[5] = 9; assert.equal(separar(reenc(aninhado)).ok, false)
})
function codigoVersao(v) { return btoa(String.fromCharCode(v, 0, 1, 10, 2, 1, 4, 0, 0)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '') }

test('Limite máximo do código: 1 414 caracteres; o envelope soma 7 e recusa o que não cabe, com a folga exata', () => {
  const grande = boards[2], track = amplo(grande)
  const itens = n => Array.from({ length: n }, (_, i) => [i % 7, -grande.x + (i % 100) * 0.5, -grande.z + Math.floor(i / 100) * 0.5, i % 4])
  // monta até o maior código que storage ainda aceita
  let n = 0, melhor = null
  for (n = 0; n <= grande.maxItems; n++) {
    const c = encode({ ...base, track, items: itens(n) })
    if (c.length > LIMITE_CODIGO) break
    melhor = { n, c }
  }
  assert.ok(melhor)
  const cap = capacidade(melhor.c)
  assert.equal(cap.caracteresInterno, melhor.c.length)
  assert.equal(cap.folga, LIMITE_CODIGO - cap.caracteresComEnvelope)
  // procura a fronteira: o maior interno que cabe com envelope, e o menor que não cabe
  let cabe = null, naoCabe = null
  for (let k = 0; k <= melhor.n; k++) {
    const c = encode({ ...base, track, items: itens(k) }), cp = capacidade(c)
    if (cp.cabe) cabe = { k, c, cp }; else { naoCabe = { k, c, cp }; break }
  }
  assert.ok(cabe)
  const ok = empacotar(cabe.c, { index: 0, tick: 40 })
  assert.ok(ok.length <= LIMITE_CODIGO && ok.length === cabe.cp.caracteresComEnvelope)
  assert.equal(separar(ok).codigo, cabe.c)
  if (naoCabe) {
    assert.ok(naoCabe.c.length <= LIMITE_CODIGO, 'o interno ainda é aceito por storage.decode')
    assert.throws(() => empacotar(naoCabe.c, { index: 0, tick: 40 }), /faltam \d+/)
    assert.ok(naoCabe.cp.folga < 0)
    assert.deepEqual(empacotar(naoCabe.c, null), naoCabe.c) // sem rio continua funcionando
  }
  assert.ok(cabe.cp.folga >= 0 && cabe.cp.folga < 40 || !naoCabe) // a fronteira está a poucos itens do limite
  // texto maior que o limite é recusado por separar
  assert.equal(separar('A'.repeat(LIMITE_CODIGO + 1)).ok, false); assert.equal(separar('A'.repeat(8)).ok, true || false)
})

test('Fronteira exata do limite com códigos sintéticos: 1 055 bytes internos cabem, 1 056 não', () => {
  const sint = n => btoa(String.fromCharCode(3, 0, 1, 10, 2, 1, ...Array(n - 6).fill(65))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
  const a = sint(1055), b = sint(1056)
  assert.ok(a.length <= LIMITE_CODIGO && b.length <= LIMITE_CODIGO)
  assert.equal(empacotar(a, { index: 0, tick: 1 }).length, LIMITE_CODIGO)
  assert.equal(capacidade(a).folga, 0); assert.equal(capacidade(b).folga, -1); assert.equal(capacidade(b).cabe, false)
  assert.throws(() => empacotar(b, { index: 0, tick: 1 }), /1415 caracteres.*faltam 1/)
  assert.equal(empacotar(b, null), b)
})

test('cabeNaUrl e imutabilidade do código original', () => {
  const codigo = encode(estados()[1]), env = empacotar(codigo, { index: 0, tick: 8 })
  assert.equal(cabeNaUrl(env, 'https://exemplo.com/maquete/'), true)
  assert.equal(cabeNaUrl('A'.repeat(1990), 'https://exemplo.com/x'), false)
  assert.equal(cabeNaUrl(env, 'https://exemplo.com/maquete/#antigo'), true)
  assert.ok(env.length > codigo.length && env.length - codigo.length <= 8)
  assert.equal(codigo, encode(estados()[1]))
  assert.throws(() => restaurar({ track: original }, { index: 0, tick: 40 }), TypeError); assert.equal(restaurar({ track: original }, null, avaliarPosicao), null)
  assert.ok(!/\bprocess\b|import\.meta|^await |^import /m.test(readFileSync(new URL('../src/rio.mjs', import.meta.url), 'utf8')))
})
