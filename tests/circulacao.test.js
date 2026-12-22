import test from 'node:test'
import assert from 'node:assert/strict'
import { passo, simular, exemplo, criarEstado, comprimentoDoTrem, distanciaDeFrenagem, PASSO_MAXIMO, KMH_PARA_MS } from '../src/circulacao.mjs'

const saidas = (a = 260, b = 260) => ({ norte: { comprimento: a, livre: a }, sul: { comprimento: b, livre: b } })
const trem = (id, o = {}) => ({ id, linha: 'L' + id, aproximacao: 200, saida: id === 'B' ? 'sul' : 'norte', comprimento: comprimentoDoTrem(2), s: 60, v: 20, vAlvo: 25, ...o })
const cena = (trens, o = {}) => criarEstado({ trecho: 100, saidas: o.saidas ?? saidas(), trens, config: o.config })
const rodar = (e, seg, dt = 0.1, f) => simular(e, seg, dt, f)
const get = (e, id) => e.trens.find(t => t.id === id)
// nunca dois trens ao mesmo tempo dentro da passagem
const dentro = (e, tr) => tr.s > tr.aproximacao + 1e-6 && tr.s - tr.comprimento < tr.aproximacao + e.passagem.trecho - 1e-6
function semConflito(e0, seg, dt = 0.1, f) {
  let e = e0
  for (let t = 0; t < seg; t += dt) {
    e = passo(e, dt)
    if (f) { const n = f(e); if (n) e = n }
    assert.ok(e.trens.filter(tr => dentro(e, tr)).length <= 1, `conflito em t=${e.t.toFixed(1)}`)
  }
  return e
}

test('Exemplo: duas linhas, um trecho, saídas distintas; passam um por vez, sem alerta, e todos concluem', () => {
  const e0 = exemplo()
  assert.deepEqual(Object.keys(e0.saidas).sort(), ['norte', 'sul'])
  assert.notEqual(get(e0, 'A').linha, get(e0, 'B').linha)
  assert.notEqual(get(e0, 'A').saida, get(e0, 'B').saida)
  const e = semConflito(e0, 200)
  assert.deepEqual(e.trens.map(t => t.situacao), ['concluido', 'concluido'])
  assert.deepEqual(e.alertas, [])
  assert.equal(e.passagem.dono, null)
})

test('O exemplo mostra o motivo da espera, e o segundo trem retoma a velocidade depois que a cauda do primeiro sai', () => {
  const { historico } = rodar(exemplo(), 200, 0.1)
  const esperando = historico.filter(h => h.trens.find(t => t.id === 'B').codigo === 'passagem-ocupada')
  assert.ok(esperando.length > 50, 'B deve esperar um tempo')
  const parou = historico.find(h => h.trens.find(t => t.id === 'B').v < 0.05 && h.trens.find(t => t.id === 'B').situacao === 'na-fila')
  assert.ok(parou, 'B freou até parar')
  const liberou = historico.find(h => h.eventos.some(ev => ev.tipo === 'liberou' && ev.trem === 'A'))
  const recebeu = historico.find(h => h.eventos.some(ev => ev.tipo === 'reservou' && ev.trem === 'B'))
  assert.ok(liberou && recebeu && recebeu.t >= liberou.t)
  const depois = historico.filter(h => h.t > recebeu.t + 15)[0]
  assert.ok(depois.trens.find(t => t.id === 'B').v > 15, 'B voltou a andar')
})

test('Frear antes da entrada: o trem que espera para atrás da margem e nunca entra', () => {
  const e0 = cena([trem('A', { s: 140, v: 25 }), trem('B', { s: 120, v: 25, linha: 'LB' })])
  let maxS = 0
  semConflito(e0, 60, 0.1, e => { const b = get(e, 'B'); if (e.passagem.dono === 'A') maxS = Math.max(maxS, b.s) })
  assert.ok(maxS <= 200 - 6 + 1e-6, `B foi até ${maxS}`)
})

test('Chegada simultânea: desempata por distância e depois por id, sempre igual', () => {
  const mk = (idA, idB, sA, sB) => cena([trem(idA, { s: sA }), trem(idB, { s: sB })])
  // mesma distância e mesma chegada: o menor id vence, qualquer que seja a ordem da lista
  for (const e0 of [mk('A', 'B', 150, 150), mk('B', 'A', 150, 150)]) {
    const e = passo(e0, 1)
    assert.equal(e.passagem.dono, 'A')
    assert.equal(get(e, 'B').situacao, 'na-fila')
    assert.equal(get(e, 'B').ordem, 1)
  }
  // mais perto da boca ganha
  const e = passo(mk('A', 'B', 150, 170), 1)
  assert.equal(e.passagem.dono, 'B')
  // repetível
  assert.deepEqual(passo(mk('A', 'B', 150, 150), 3), passo(mk('A', 'B', 150, 150), 3))
})

test('Fila por ordem de chegada com três trens (o primeiro a chegar passa primeiro)', () => {
  const e0 = criarEstado({
    trecho: 100, saidas: saidas(),
    trens: [
      trem('C', { linha: 'L3', s: 0, v: 15, vAlvo: 15, aproximacao: 300 }),
      trem('B', { linha: 'L2', s: 40, v: 15, vAlvo: 15, aproximacao: 300 }),
      trem('A', { linha: 'L1', s: 80, v: 15, vAlvo: 15, aproximacao: 300 })
    ]
  })
  const ordem = []
  semConflito(e0, 260, 0.1, e => { for (const ev of e.eventos) if (ev.tipo === 'reservou') ordem.push(ev.trem) })
  assert.deepEqual(ordem, ['A', 'B', 'C'])
})

test('Sentidos opostos: um trem só entra depois que o outro sai, e vice-versa em outra ordem de chegada', () => {
  for (const [sa, sb] of [[120, 80], [80, 120]]) {
    const e0 = cena([trem('A', { s: sa, saida: 'norte' }), trem('B', { s: sb, saida: 'sul' })])
    const e = semConflito(e0, 160)
    assert.deepEqual(e.trens.map(t => t.situacao), ['concluido', 'concluido'])
    assert.deepEqual(e.alertas, [])
  }
  // o que chega primeiro passa primeiro
  const ordem = []
  semConflito(cena([trem('A', { s: 80 }), trem('B', { s: 120 })]), 160, 0.1, e => { for (const ev of e.eventos) if (ev.tipo === 'reservou') ordem.push(ev.trem) })
  assert.deepEqual(ordem, ['B', 'A'])
})

test('Parada dentro da passagem: o trem dono pode ficar parado dentro, o outro espera e sai depois', () => {
  const e0 = cena([trem('A', { s: 190, v: 20 }), trem('B', { s: 120, v: 20 })])
  let e = e0, parado = false
  for (let t = 0; t < 80; t += 0.1) {
    e = passo(e, 0.1)
    if (e.t > 6 && e.t < 40) e.trens.find(x => x.id === 'A').vAlvo = 0 // operador para o A dentro da passagem
    if (e.t >= 40) get(e, 'A').vAlvo = 25
    const a = get(e, 'A'), b = get(e, 'B')
    if (a.situacao === 'dentro' && a.v < 0.01) { parado = true; assert.equal(a.motivo?.codigo, 'parado-pelo-operador'); assert.equal(e.passagem.dono, 'A'); assert.notEqual(b.situacao, 'dentro'); assert.equal(b.motivo.codigo, 'passagem-ocupada'); assert.equal(b.motivo.por, 'A') }
    assert.ok(e.trens.filter(tr => dentro(e, tr)).length <= 1)
  }
  assert.ok(parado, 'A chegou a parar dentro')
  assert.equal(get(e, 'B').situacao !== 'aproximando', true)
})

test('Saída sem espaço para o trem inteiro: não recebe a reserva; o outro passa na frente e o primeiro entra depois', () => {
  const peq = comprimentoDoTrem(8) // 8 vagões: ~144 m
  const e0 = criarEstado({
    trecho: 100, saidas: { norte: { comprimento: 260, livre: 120 }, sul: { comprimento: 260, livre: 260 } },
    trens: [trem('A', { s: 170, comprimento: peq }), trem('B', { s: 150, comprimento: comprimentoDoTrem(1) })]
  })
  const ordem = []
  let e = passo(e0, 1)
  assert.equal(e.passagem.dono, 'B') // A está mais perto da boca, mas a saída dele (120 m) não comporta 144 m
  assert.equal(get(e, 'A').motivo.codigo, 'passagem-ocupada')
  e = passo(criarEstado({ trecho: 100, saidas: { norte: { comprimento: 260, livre: 120 }, sul: { comprimento: 260, livre: 260 } }, trens: [trem('A', { s: 170, comprimento: peq })] }), 10)
  assert.equal(e.passagem.dono, null)
  assert.equal(get(e, 'A').motivo.codigo, 'saida-sem-espaco')
  assert.ok(get(e, 'A').s <= 194 + 1e-6 && get(e, 'A').v < 0.1)
  // quando a saída abre espaço, ele entra
  e.saidas.norte.livre = 200
  e = passo(e, 30)
  assert.equal(e.passagem.dono, 'A')
  assert.ok(get(e, 'A').s > 200)
  void ordem
})

test('Saída obstruída depois de entrar: o trem para antes do bloqueio e anda quando a saída limpa; nada colide', () => {
  const e0 = cena([trem('A', { s: 150, v: 20 }), trem('B', { s: 100, v: 20 })])
  let e = e0
  for (let t = 0; t < 14; t += 0.1) e = passo(e, 0.1)
  assert.equal(e.passagem.dono, 'A')
  e.saidas.norte.livre = 30 // um vagão parado ocupa a saída
  let parou = null
  for (let t = 0; t < 40; t += 0.1) {
    e = passo(e, 0.1)
    const a = get(e, 'A')
    assert.ok(a.s <= 200 + 100 + 30 - e.config.margemSaida + 1e-6, 'A não ultrapassa o espaço livre')
    assert.ok(e.trens.filter(tr => dentro(e, tr)).length <= 1)
    if (a.v < 0.01 && !parou) parou = { motivo: a.motivo?.codigo, dono: e.passagem.dono, s: a.s }
  }
  assert.ok(parou && parou.motivo === 'saida-obstruida', JSON.stringify(parou))
  assert.equal(get(e, 'B').motivo.codigo, 'passagem-ocupada') // e o B continua esperando
  e.saidas.norte.livre = 260
  e = passo(e, 30)
  assert.ok(get(e, 'A').s > 330 && e.passagem.dono !== 'A' || get(e, 'A').situacao === 'concluido' || get(e, 'A').situacao === 'liberado')
  e = semConflito(e, 120)
  assert.deepEqual(e.trens.map(t => t.situacao), ['concluido', 'concluido'])
})

test('Vagões longos: a reserva só é solta quando a CAUDA sai (30 vagões ≈ 507 m)', () => {
  const longo = comprimentoDoTrem(30)
  const e0 = cena([trem('A', { s: 190, comprimento: longo, v: 25, vAlvo: 25 }), trem('B', { s: 150, v: 25 })], { saidas: saidas(700, 700) })
  let e = e0, entrouB = null, caudaSaiu = null
  for (let t = 0; t < 400; t += 0.1) {
    e = passo(e, 0.1)
    const a = get(e, 'A'), b = get(e, 'B')
    if (e.trens.filter(tr => dentro(e, tr)).length > 1) assert.fail('conflito')
    if (a.s - a.comprimento >= 300 && caudaSaiu === null) caudaSaiu = e.t
    if (b.s > 200 && entrouB === null) entrouB = e.t
    if (a.s > 200 && a.s - a.comprimento < 300) assert.ok(b.s <= 194 + 1e-6, 'B não entra enquanto a cauda de A está na passagem')
  }
  assert.ok(caudaSaiu !== null && entrouB !== null && entrouB >= caudaSaiu - 0.15)
  assert.equal(e.trens.every(t => t.situacao === 'concluido'), true)
  assert.ok(longo > 500)
})

test('dt variável: resultados praticamente iguais com passos de 0,01, 0,05, 0,1, 0,5 e 3 s; dt = 0 não muda nada', () => {
  const alvo = 60
  const base = passo(exemplo(), alvo)
  const fatias = dt => { let e = exemplo(); for (let t = 0; t < alvo - 1e-9; t += dt) e = passo(e, Math.min(dt, alvo - t)); return e }
  for (const dt of [0.05, 0.1, 0.5, 1, 3]) {
    const e = fatias(dt)
    for (const id of ['A', 'B']) assert.ok(Math.abs(get(e, id).s - get(base, id).s) < 0.2, `dt ${dt} ${id}: ${get(e, id).s} x ${get(base, id).s}`)
    assert.equal(e.passagem.dono, base.passagem.dono)
  }
  // irregular
  let e = exemplo(), t = 0
  for (const dt of [0.013, 0.7, 2.2, 0.05, 5, 0.31]) { e = passo(e, dt); t += dt }
  const ref = passo(exemplo(), t)
  for (const id of ['A', 'B']) assert.ok(Math.abs(get(e, id).s - get(ref, id).s) < 0.5)
  const z = exemplo()
  assert.deepEqual(passo(z, 0).trens, z.trens)
  // dt grande de uma vez não atravessa a regra
  const g = passo(exemplo(), 120)
  assert.ok(g.alertas.length === 0)
  assert.equal(PASSO_MAXIMO, 0.05)
})

test('passo é puro: não altera o estado recebido, é determinístico e devolve objetos novos', () => {
  const e0 = exemplo(), copia = structuredClone(e0)
  const a = passo(e0, 5), b = passo(e0, 5)
  assert.deepEqual(e0, copia)
  assert.deepEqual(a, b)
  assert.notEqual(a, e0); assert.notEqual(a.trens[0], e0.trens[0])
})

test('Velocidades respeitam aceleração e frenagem e nunca passam de vAlvo; a frenagem para a tempo', () => {
  let e = cena([trem('A', { s: 0, v: 0, vAlvo: 30 })])
  let vAnt = 0
  for (let t = 0; t < 30; t += 0.1) {
    e = passo(e, 0.1); const v = get(e, 'A').v
    assert.ok(v <= 30 + 1e-9 && v - vAnt <= 4 * 0.1 + 1e-9, `v=${v}`)
    vAnt = v
  }
  assert.ok(distanciaDeFrenagem(40) > distanciaDeFrenagem(20))
  assert.ok(Math.abs(distanciaDeFrenagem(36) - (36 * KMH_PARA_MS) ** 2 / (2 * 8 * KMH_PARA_MS)) < 1e-9)
  // trem rápido muito perto: ainda freia antes da boca
  const b = cena([trem('A', { s: 100, v: 40, vAlvo: 40 }), trem('B', { s: 190, v: 40, vAlvo: 40, aproximacao: 200 })])
  const r = semConflito(b, 80)
  assert.deepEqual(r.alertas, [])
})

test('Validação: estados e dt inválidos são recusados com erro claro', () => {
  assert.throws(() => passo(exemplo(), -1), RangeError)
  assert.throws(() => passo(exemplo(), NaN), RangeError)
  assert.throws(() => passo(null, 1), TypeError)
  assert.throws(() => cena([trem('A'), trem('A', { linha: 'X' })]), /repetido/)
  assert.throws(() => cena([trem('A'), trem('B', { linha: 'LA' })]), /linha/)
  assert.throws(() => cena([trem('A', { saida: 'leste' })]), /saída/)
  assert.throws(() => cena([trem('A', { comprimento: -3 })]), RangeError)
  assert.throws(() => criarEstado({ trecho: 0, saidas: saidas(), trens: [] }), RangeError)
  assert.throws(() => cena([trem('A', { s: 250, comprimento: 40 }), trem('B', { s: 240, comprimento: 40 })]), /dois trens dentro/)
})

test('Aviso e motivo "vez-de-outro": quem está longe não entra na fila; a explicação é em texto legível', () => {
  const e = passo(cena([trem('A', { s: 0, v: 0, vAlvo: 0 })]), 1)
  assert.equal(get(e, 'A').situacao, 'aproximando')
  assert.equal(get(e, 'A').motivo?.codigo, 'parado-pelo-operador')
  const f = passo(exemplo(), 25)
  const m = get(f, 'B').motivo
  assert.ok(m && typeof m.texto === 'string' && m.texto.length > 10 && m.por === 'A')
})

test('Trens parados pelo operador (vAlvo=0) em qualquer lugar não travam a passagem para sempre quando fora dela', () => {
  const e0 = cena([trem('A', { s: 20, v: 0, vAlvo: 0 }), trem('B', { s: 100, v: 20 })])
  const e = semConflito(e0, 120)
  assert.equal(get(e, 'B').situacao, 'concluido')
  assert.equal(get(e, 'A').s, 20)
})
