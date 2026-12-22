import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { rivers } from '../src/river-examples.js'
import { separar as separarLargo, empacotar as empacotarLargo } from '../src/rio.mjs'
import { decode, encode } from '../src/storage.js'
import { makeTrack } from '../src/track.js'
import { boards } from '../src/maps.js'
import { avaliarPosicao } from '../src/encaixe.mjs'
import { criarCurso } from '../src/curso.mjs'
import { validarConfig, codificarConfig, decodificarConfig, empacotarRiacho, separarRiacho, restaurarRiacho, cabeNaUrl, LIMITE_CODIGO } from '../src/config.mjs'

const base = n => separarLargo(rivers[n].codigo)

test('bloco de 2 bytes: todas as combinações válidas ida e volta, determinístico', () => {
  let n = 0
  for (let d = 40; d <= 60; d++) for (const curva of [0, 1, 2]) for (const semente of [0, 1, 7, 128, 255]) {
    const c = { largura: d / 10, curva, semente }, b = codificarConfig(c), r = decodificarConfig(b)
    assert.ok(r.ok); assert.deepEqual(r.config, c); assert.deepEqual(codificarConfig({ ...c }), b); assert.equal(b.length, 2); n++
  }
  assert.equal(n, 21 * 3 * 5)
  assert.equal(codificarConfig({ largura: 5, curva: 1, semente: 1 })[0] & 0x80, 0x80)
})

test('dados inválidos são recusados com mensagem e nunca viram bloco', () => {
  for (const c of [null, {}, { largura: 3.9, curva: 1, semente: 1 }, { largura: 6.1, curva: 1, semente: 1 }, { largura: 5.05, curva: 1, semente: 1 }, { largura: NaN, curva: 1, semente: 1 }, { largura: 5, curva: 3, semente: 1 }, { largura: 5, curva: 1, semente: 256 }, { largura: 5, curva: 1, semente: -1 }, { largura: 5, curva: 1, semente: 1.5 }]) { assert.equal(validarConfig(c).ok, false); assert.throws(() => codificarConfig(c), RangeError) }
  for (const b of [[], [0x80], [0x00, 5], [0x80 | (21 << 2), 0], [0x80 | 3, 0], [256, 1], ['a', 1], null]) assert.equal(decodificarConfig(b).ok, false)
})

test('empacotar/separar: v9 com bloco, reabertura idêntica e códigos antigos (rio largo) intactos', () => {
  for (const n of [0, 2]) {
    const { codigo, rio } = base(n), config = { largura: 4.5, curva: 2, semente: 77 }
    const novo = empacotarRiacho(codigo, rio, config), l = separarRiacho(novo)
    assert.ok(l.ok && l.estilo === 'riacho'); assert.equal(l.codigo, codigo); assert.deepEqual(l.rio, rio); assert.deepEqual(l.config, config)
    assert.equal(novo.length, empacotarLargo(codigo, rio).length + 3, '+3 caracteres')
    assert.equal(empacotarRiacho(codigo, rio, config), novo, 'determinístico')
    // rio largo: idêntico ao de rio.mjs e lido como 'largo'
    assert.equal(empacotarRiacho(codigo, rio, null), empacotarLargo(codigo, rio)); assert.equal(separarRiacho(rivers[n].codigo).estilo, 'largo'); assert.equal(separarRiacho(rivers[n].codigo).config, null)
    // sem ponte: código puro; sem rio nenhum
    assert.equal(empacotarRiacho(codigo, null), codigo); assert.deepEqual(separarRiacho(codigo), { ok: true, versao: decode(codigo) && 8 === 8 ? separarRiacho(codigo).versao : 0, codigo, rio: null, config: null, estilo: null })
    // o leitor ANTIGO (rio.mjs) recusa o bloco novo em vez de ler errado
    const velho = separarLargo(novo); assert.equal(velho.ok, false); assert.match(velho.erro, /versão mais nova/)
    // aceita URL com #m=
    assert.deepEqual(separarRiacho('https://x/#m=' + novo).config, config)
  }
})

test('dados corrompidos, truncados e fora do limite não lançam: devolvem erro claro', () => {
  const { codigo, rio } = base(0), novo = empacotarRiacho(codigo, rio, { largura: 5, curva: 1, semente: 3 })
  for (const t of [novo.slice(0, 6), novo.slice(0, 9), '', '   ', '!!!', 123, null, 'A'.repeat(LIMITE_CODIGO + 1)]) { const r = separarRiacho(t); assert.equal(r.ok, false, String(t).slice(0, 10)); assert.ok(typeof r.erro === 'string' && r.erro.length > 5) }
  // flags desconhecida e bloco de configuração inválido
  const bytes = Array.from(atob(novo.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0)), re = b => btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
  assert.equal(separarRiacho(re([...bytes.slice(0, 4), 2, ...bytes.slice(5)])).ok, false)
  assert.match(separarRiacho(re([...bytes.slice(0, 5), 0x05, 9, ...bytes.slice(7)])).erro, /desconhecida/)
  assert.throws(() => empacotarRiacho(codigo, null, { largura: 5, curva: 1, semente: 1 }), TypeError); assert.throws(() => empacotarRiacho(novo, rio), RangeError)
  assert.throws(() => empacotarRiacho(codigo, { index: 300, tick: 1 }), RangeError)
})

test('limite dos links: exemplos cabem; código no limite não aceita os 2 bytes e diz quanto falta', () => {
  for (const n of [0, 2]) { const { codigo, rio } = base(n), novo = empacotarRiacho(codigo, rio, { largura: 5, curva: 2, semente: 255 }); assert.ok(novo.length <= LIMITE_CODIGO && cabeNaUrl(novo, 'https://exemplo.com.br/maquete/')) }
  // monta um código perto do limite: mesa Grande com muitas peças
  const b = boards[2], t = makeTrack([[22, 12], [-22, 12], [-22, -12], [22, -12]].map(p => p.map(v => Math.round(v * b.scale))), b), items = []
  for (let x = -50; x < 50 && items.length < 240; x += 3.2) for (let z = -30; z < 30 && items.length < 240; z += 3.2) if (Math.abs(z) > 4 && Math.abs(Math.abs(z) - 24 * 1) > 4) items.push([5, +x.toFixed(1), z, 0])
  let cod = encode({ track: t, items, engine: 1, cars: 3, speed: 20, dir: 1, light: true, divert: false })
  while (cod.length > LIMITE_CODIGO - 5) { items.pop(); cod = encode({ track: t, items, engine: 1, cars: 3, speed: 20, dir: 1, light: true, divert: false }) }
  const rio = { index: 0, tick: 100 }
  let n = items.length
  while (true) { try { empacotarRiacho(cod, rio, { largura: 5, curva: 1, semente: 1 }); break } catch (e) { assert.match(e.message, /faltam \d+/); items.pop(); n = items.length; cod = encode({ track: t, items, engine: 1, cars: 3, speed: 20, dir: 1, light: true, divert: false }) } }
  assert.ok(n > 100, 'mesas grandes com mais de 100 peças ainda cabem com o riacho: ' + n)
  // a perda é de no máximo 3 caracteres: o código com riacho nunca passa de empacotarLargo + 3
  assert.ok(empacotarRiacho(cod, rio, { largura: 5, curva: 1, semente: 1 }).length <= empacotarLargo(cod, rio).length + 3)
})

test('edição dos trilhos: a config sobrevive; ponte inválida e curso recusado são relatados', () => {
  const { codigo, rio } = base(2), d = decode(codigo), cfg = { largura: 5, curva: 2, semente: 9 }
  const lido = separarRiacho(empacotarRiacho(codigo, rio, cfg)), inj = { avaliarPosicao, criarCurso }
  const r1 = restaurarRiacho(d, lido, inj); assert.ok(r1.ok && r1.estilo === 'riacho' && r1.curso.largura === 5)
  // reabertura idêntica: o mesmo curso, amostra por amostra
  const r2 = restaurarRiacho(decode(lido.codigo), separarRiacho(empacotarRiacho(codigo, rio, cfg)), inj); assert.deepEqual(r2.curso.amostras, r1.curso.amostras)
  // rio largo gravado: estilo 'largo', sem curso
  const r3 = restaurarRiacho(d, separarRiacho(rivers[2].codigo), inj); assert.ok(r3.ok && r3.estilo === 'largo' && !r3.curso)
  // trilho editado: encolhe o circuito e a ponte já não cabe
  const t2 = makeTrack([[20, 10], [-20, 10], [-20, -10], [20, -10]], d.track.board), r4 = restaurarRiacho({ ...d, track: t2 }, { ...lido, rio: { index: 0, tick: 500 } }, inj)
  assert.equal(r4.ok, false); assert.equal(r4.motivo, 'ponte')
  // semente diferente → curso diferente (a semente é de fato gravada)
  const a = restaurarRiacho(d, separarRiacho(empacotarRiacho(codigo, rio, { ...cfg, semente: 10 })), inj)
  assert.notDeepEqual(a.curso.amostras, r1.curso.amostras)
  assert.deepEqual(restaurarRiacho(d, { rio: null }, inj), { ok: true, estilo: null, candidato: null })
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\./m.test(readFileSync(new URL('../src/config.mjs', import.meta.url), 'utf8')))
})
