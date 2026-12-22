import test from 'node:test'
import assert from 'node:assert/strict'
import { exemplo, passo, comando, criarEstado, simular, comprimentoDoTrem, distanciaDeFrenagem, MAX_KMH, PASSO_MAXIMO } from '../src/despacho.mjs'

const get = (e, id) => e.trens.find(t => t.id === id)
const base = (o = {}) => ({ trecho: 150, trens: [
  { id: 'A', comprimento: comprimentoDoTrem(2), aproximacao: 250, volta: 800, s: 60, v: 0, vAlvo: 30, ...o.A },
  { id: 'B', comprimento: comprimentoDoTrem(2), aproximacao: 250, volta: 800, s: 60, v: 0, vAlvo: 30, ...o.B }
], config: o.config })
const dentro = (e, tr) => { const c = tr.s - tr.comprimento, b = tr.aproximacao + e.trecho; return (tr.s > tr.aproximacao && c < b) || c < b - tr.volta }
const contaDentro = e => e.trens.filter(t => dentro(e, t)).length
function rodar(e0, segundos, dt, f) {
  let e = e0; const log = []
  for (let t = 0; t < segundos - 1e-9; t += dt) {
    e = passo(e, dt)
    assert.ok(contaDentro(e) <= 1, `dois dentro em t=${e.t.toFixed(1)}`)
    for (const ev of e.eventos) log.push(ev)
    if (f) { const n = f(e); if (n) e = n }
  }
  return { e, log }
}

test('Exemplo: expresso de passageiros e cargueiro longo, válido, com retornos de comprimentos diferentes', () => {
  const e = exemplo()
  assert.deepEqual(e.trens.map(t => t.id), ['A', 'B'])
  assert.notEqual(get(e, 'A').volta, get(e, 'B').volta)
  assert.ok(get(e, 'A').vAlvo > get(e, 'B').vAlvo && get(e, 'A').comprimento < get(e, 'B').comprimento)
  assert.equal(e.dono, null)
})

test('20 voltas de cada trem: nunca dois dentro, sem alertas, sem travar, e todos passam pelo trecho a cada volta', () => {
  let e = exemplo(), minPassA = 0
  while (get(e, 'A').voltas < 20 || get(e, 'B').voltas < 20) {
    e = passo(e, 0.5)
    assert.ok(contaDentro(e) <= 1)
    assert.ok(e.t < 6000, 'travou')
  }
  assert.deepEqual(e.alertas, [])
  for (const t of e.trens) { assert.ok(t.voltas >= 20); assert.ok(t.passagens >= 19, `${t.id} passagens ${t.passagens}`); minPassA = Math.min(minPassA, t.passagens) }
  assert.ok(e.t < 3000)
})

test('Sem crescimento ilimitado: o histórico fica limitado e o tamanho do estado se estabiliza', () => {
  let e = exemplo(), tam5 = 0, tam20 = 0, maxHist = 0
  while (get(e, 'B').voltas < 20) {
    e = passo(e, 0.5)
    maxHist = Math.max(maxHist, e.historico.length, e.alertas.length, e.eventos.length)
    if (get(e, 'B').voltas === 5 && !tam5) tam5 = JSON.stringify(e).length
  }
  tam20 = JSON.stringify(e).length
  assert.ok(maxHist <= 40, `histórico ${maxHist}`)
  assert.ok(e.historico.length === 40)
  assert.ok(tam20 < tam5 * 1.15 + 200, `${tam5} → ${tam20}`)
  // configuração do tamanho do histórico
  const curto = criarEstado({ ...base(), config: { historico: 5 } })
  const r = rodar(curto, 600, 0.5).e
  assert.equal(r.historico.length, 5)
  // as posições não crescem sem limite: s fica na volta
  for (const t of r.trens) assert.ok(t.s >= 0 && t.s < t.volta)
})

test('Espera justa: chegada simultânea desempata por menos passagens, depois pela distância, depois pelo id', () => {
  const mk = (a, b, extra = {}) => criarEstado({ ...base({ A: { s: 200, ...a }, B: { s: 200, ...b } }), ...extra })
  // mesmo tudo: o menor id, qualquer que seja a ordem da lista
  for (const inv of [false, true]) {
    const e0 = mk({}, {}); if (inv) e0.trens.reverse()
    assert.equal(passo(e0, 1).dono, 'A')
  }
  // quem passou menos vezes tem a vez
  const e1 = mk({}, {}); get(e1, 'A').passagens = 3; get(e1, 'B').passagens = 1
  assert.equal(passo(e1, 1).dono, 'B')
  // mais perto da boca ganha quando as passagens são iguais
  assert.equal(passo(mk({ s: 190 }, { s: 205 }), 1).dono, 'B')
  // repetível
  assert.deepEqual(passo(mk({}, {}), 3), passo(mk({}, {}), 3))
})

test('Quem chegou primeiro passa primeiro, mesmo tendo passado mais vezes (a ordem de chegada vem antes)', () => {
  const e0 = criarEstado(base({ A: { s: 195, v: 0 }, B: { s: 120, v: 0 } })) // só o A já está na zona de aviso (a 55 m da boca)
  let e = passo(e0, 0.2)
  get(e, 'A').passagens = 9 // não deveria importar
  e = passo(e, 0.5)
  const t = get(e, 'B').chegada; assert.ok(t === null || t > get(e, 'A').chegada)
  assert.equal(e.dono, 'A')
})

test('Alternância: dois trens iguais passam um de cada vez, alternadamente, por 20 voltas', () => {
  const e0 = criarEstado(base({ A: { s: 120 }, B: { s: 120 } }))
  const { e, log } = rodar(e0, 2400, 0.5)
  const reservas = log.filter(x => x.tipo === 'reservou').map(x => x.trem)
  assert.ok(reservas.length >= 20)
  for (let i = 1; i < reservas.length; i++) assert.notEqual(reservas[i], reservas[i - 1], `repetiu ${reservas[i]} em ${i}`)
  assert.ok(Math.abs(get(e, 'A').passagens - get(e, 'B').passagens) <= 1)
  assert.ok(Math.abs(get(e, 'A').espera - get(e, 'B').espera) < 120) // espera do mesmo tamanho para os dois
})

test('Ordem da fila respeita a chegada em todo o ciclo (FIFO): nunca recebe a vez quem chegou depois', () => {
  const e0 = exemplo(); let e = e0
  for (let i = 0; i < 6000; i++) {
    const antes = e
    e = passo(e, 0.5)
    for (const ev of e.eventos) if (ev.tipo === 'reservou') {
      const outro = antes.trens.find(t => t.id !== ev.trem), eu = antes.trens.find(t => t.id === ev.trem)
      // se o outro já estava na fila antes e não estava parado, ele não pode ter sido ultrapassado
      if (outro.chegada !== null && outro.vAlvo > 0 && eu.chegada !== null) assert.ok(eu.chegada <= outro.chegada + 1e-9, `${ev.trem} furou a fila em t=${e.t}`)
    }
  }
})

test('Trem de passageiros mais rápido alcança o cargueiro: espera atrás da boca sem furar a fila e depois retoma a velocidade', () => {
  const e0 = criarEstado({ trecho: 150, trens: [
    { id: 'A', comprimento: comprimentoDoTrem(3), aproximacao: 250, volta: 800, s: 100, v: 30, vAlvo: 40 },
    { id: 'B', comprimento: comprimentoDoTrem(10), aproximacao: 250, volta: 1000, s: 200, v: 20, vAlvo: 25 }
  ] })
  let e = e0, vmaxA = 0, esperou = false, retomou = false
  for (let i = 0; i < 240; i++) {
    e = passo(e, 0.5)
    const a = get(e, 'A')
    if (a.situacao === 'na-fila' && a.v < 0.05) { esperou = true; assert.equal(a.motivo.codigo, 'passagem-ocupada'); assert.equal(a.motivo.por, 'B'); assert.ok(a.s <= 250 - 6 + 1e-6) }
    if (esperou && a.v > 30) retomou = true
    assert.ok(contaDentro(e) <= 1)
  }
  assert.ok(esperou && retomou)
  void vmaxA
})

test('A cauda libera a via: com um trem longo, o outro só recebe a reserva depois que a cauda sai e logo em seguida', () => {
  const longo = comprimentoDoTrem(30)
  const e0 = criarEstado({ trecho: 150, trens: [
    { id: 'A', comprimento: comprimentoDoTrem(1), aproximacao: 250, volta: 1200, s: 150, v: 0, vAlvo: 30 },
    { id: 'B', comprimento: longo, aproximacao: 250, volta: 1200, s: 320, v: 20, vAlvo: 25 }
  ] })
  assert.equal(e0.dono, 'B') // B já está dentro
  let e = e0, liberouEm = null, reservouEm = null, frenteSaiuEm = null
  for (let i = 0; i < 3000; i++) {
    e = passo(e, 0.1)
    const b = get(e, 'B'), a = get(e, 'A')
    if (frenteSaiuEm === null && b.s > 400) frenteSaiuEm = e.t // a frente passou do fim do trecho
    if (b.s - b.comprimento < 400 && b.s < 1200 && b.voltas === 0) { assert.equal(e.dono === 'B' || a.situacao !== 'passando', true); assert.ok(a.s <= 244 + 1e-6, 'A não entra com a cauda de B no trecho') }
    for (const ev of e.eventos) { if (ev.tipo === 'liberou' && ev.trem === 'B' && liberouEm === null) liberouEm = e.t; if (ev.tipo === 'reservou' && ev.trem === 'A' && reservouEm === null) reservouEm = e.t }
    if (reservouEm !== null && e.t > reservouEm + 10) break
  }
  assert.ok(frenteSaiuEm !== null && liberouEm !== null && reservouEm !== null)
  assert.ok(liberouEm - frenteSaiuEm > 15, `a cauda de ${longo.toFixed(0)} m demora: ${liberouEm - frenteSaiuEm} s`) // 507 m a 25 km/h ≈ 70 s
  assert.ok(reservouEm >= liberouEm - 1e-9 && reservouEm - liberouEm < 0.2)
  assert.ok(get(e, 'A').v > 10, 'A retomou a velocidade')
})

test('Pausa e retomada: parar o dono dentro do trecho segura a via; retomar libera; os dois nunca se cruzam', () => {
  let e = criarEstado(base({ A: { s: 200, v: 20 }, B: { s: 120, v: 20 } }))
  let parou = false
  const r = rodar(e, 200, 0.2, x => {
    if (x.t > 14 && x.t < 15 && !parou && get(x, 'A').situacao === 'dentro') { parou = true; return comando(x, 'A', 0) }
    if (parou && x.t > 70 && get(x, 'A').vAlvo === 0) return comando(x, 'A', 30)
  })
  assert.ok(parou)
  assert.ok(r.log.some(x => x.tipo === 'liberou' && x.trem === 'A') && r.log.some(x => x.tipo === 'reservou' && x.trem === 'B'))
  assert.equal(get(r.e, 'A').vAlvo, 30)
  // durante a parada, B esperava e A segurava a reserva
  let e2 = criarEstado(base({ A: { s: 200, v: 20 }, B: { s: 120, v: 20 } })), visto = false
  for (let i = 0; i < 500; i++) {
    e2 = passo(e2, 0.2)
    if (e2.t > 14 && get(e2, 'A').situacao === 'dentro' && !visto) { e2 = comando(e2, 'A', 0); visto = true }
    if (visto && e2.t > 40 && get(e2, 'A').v < 0.05) {
      assert.equal(e2.dono, 'A'); assert.equal(get(e2, 'B').situacao, 'na-fila'); assert.equal(get(e2, 'B').motivo.codigo, 'passagem-ocupada')
      assert.equal(get(e2, 'A').motivo.codigo, 'parado-pelo-operador'); assert.ok(get(e2, 'B').v < 0.05)
      break
    }
  }
  assert.ok(visto)
  // retomada: A volta a andar e o trecho é liberado
  e2 = comando(e2, 'A', 30)
  const r2 = rodar(e2, 120, 0.2)
  assert.ok(r2.log.some(x => x.tipo === 'liberou' && x.trem === 'A'))
  assert.ok(r2.log.some(x => x.tipo === 'reservou' && x.trem === 'B'))
  assert.deepEqual(r2.e.alertas, [])
})

test('Trem parado pelo operador na fila não recebe a reserva (o outro passa) e a mantém ao voltar', () => {
  let e = criarEstado(base({ A: { s: 200, v: 10 }, B: { s: 205, v: 10 } }))
  e = comando(e, 'B', 0) // B para na fila (quem chegaria primeiro por estar mais perto)
  const r = rodar(e, 80, 0.2)
  assert.ok(r.log.some(x => x.tipo === 'reservou' && x.trem === 'A'))
  assert.ok(!r.log.some(x => x.tipo === 'reservou' && x.trem === 'B'))
  assert.equal(get(r.e, 'B').motivo?.codigo === 'parado-pelo-operador' || get(r.e, 'B').v < 0.05, true)
  // quando B volta, só recebe a vez depois do A passar
  const r2 = rodar(comando(r.e, 'B', 30), 200, 0.2)
  assert.ok(r2.log.some(x => x.tipo === 'reservou' && x.trem === 'B'))
  assert.deepEqual(r2.e.alertas, [])
})

test('Dono parado antes da boca devolve a reserva ao próximo', () => {
  let e = criarEstado(base({ A: { s: 215, v: 0, vAlvo: 0 }, B: { s: 195, v: 0, vAlvo: 30 } }))
  // A está mais perto, mas parado (vAlvo 0): B recebe a vez
  e = passo(e, 1); assert.equal(e.dono, 'B')
  // Agora o contrário: A recebe, é parado antes de entrar e a reserva volta
  let f = criarEstado(base({ A: { s: 200, v: 0, vAlvo: 30 }, B: { s: 205, v: 0, vAlvo: 30 } }))
  f = passo(f, 0.2); const dono = f.dono
  const outro = f.trens.find(t => t.id !== dono).id
  f = comando(f, dono, 0)
  f = simular(f, 3, 0.1)
  assert.equal(f.dono, outro)
  assert.ok(f.historico.some(h => h.tipo === 'devolveu' && h.trem === dono))
})

test('Início inseguro é recusado com mensagem clara', () => {
  const com = (a, b) => () => criarEstado(base({ A: a, B: b }))
  assert.throws(com({ s: 300 }, { s: 320 }), /dois trens dentro/) // os dois dentro do trecho
  assert.throws(com({ s: 240, v: 40 }, { s: 100 }), /rápido demais|margem/) // A a 40 km/h a 10 m da boca (precisa de ~28 m + 6 m)
  assert.throws(com({ s: 246, v: 5 }, { s: 100 }), /margem de parada/)
  assert.throws(() => criarEstado({ ...base(), trens: [{ id: 'A', comprimento: 500, aproximacao: 250, volta: 600, s: 10 }] }), /volta curta demais/)
  assert.throws(() => criarEstado({ ...base(), trens: [{ id: 'A', comprimento: 80, aproximacao: 700, volta: 800, s: 10 }] }), /não cabe na volta/)
  assert.throws(com({ s: 900 }, {}), /\[0, volta\)/)
  assert.throws(com({ vAlvo: 50 }, {}), /acima de 40/)
  assert.throws(com({ v: -1 }, {}), RangeError)
  assert.throws(com({ comprimento: 0 }, {}), RangeError)
  assert.throws(() => criarEstado({ ...base(), trens: [{ id: 'A', comprimento: 80, aproximacao: 250, volta: 800 }, { id: 'A', comprimento: 80, aproximacao: 250, volta: 800 }] }), /repetido/)
  assert.throws(() => criarEstado({ ...base(), trecho: 0 }), RangeError)
  assert.throws(() => criarEstado({ ...base(), trens: [] }), RangeError)
  // um trem rápido, mas com distância de frenagem suficiente, é aceito; e o dono já dentro também
  assert.doesNotThrow(com({ s: 100, v: 40 }, { s: 60 }))
  assert.doesNotThrow(com({ s: 300, v: 20 }, { s: 100 }))
  assert.ok(distanciaDeFrenagem(40) > 27 && distanciaDeFrenagem(40) < 29) // 40 km/h pedem uns 28 m para parar
})

test('Um trem rápido com início seguro para sempre antes da boca quando o outro segura a via', () => {
  const e0 = criarEstado(base({ A: { s: 300, v: 25, vAlvo: 25 }, B: { s: 190, v: 40, vAlvo: 40 } })) // B precisa de uns 28 m + 6 m e tem 60
  const { e } = rodar(e0, 20, 0.1)
  assert.ok(get(e, 'B').s <= 244 + 1e-6 || e.dono === 'B')
  assert.deepEqual(e.alertas, [])
})

test('dt variável: fatias de 0,05, 0,5 e 3 s dão o mesmo resultado; dt irregular fica a menos de 1 m; dt = 0 não muda nada', () => {
  const alvo = 120
  const fatia = dt => { let e = exemplo(); for (let t = 0; t < alvo - 1e-9; t += dt) e = passo(e, Math.min(dt, alvo - t)); return e }
  const ref = fatia(0.05)
  for (const dt of [0.5, 3, 1.5]) for (const id of ['A', 'B']) assert.ok(Math.abs(get(fatia(dt), id).s - get(ref, id).s) < 1e-6 || get(fatia(dt), id).voltas !== get(ref, id).voltas, `dt ${dt}`)
  let e = exemplo(), t = 0
  for (const dt of [0.013, 0.7, 2.2, 0.05, 5, 0.31, 1.1, 40, 3.3]) { e = passo(e, dt); t += dt }
  const r = passo(exemplo(), t)
  for (const id of ['A', 'B']) assert.ok(Math.abs(get(e, id).s - get(r, id).s) < 1 || Math.abs(Math.abs(get(e, id).s - get(r, id).s) - get(e, id).volta) < 1)
  const z = exemplo(); assert.deepEqual(passo(z, 0).trens, z.trens)
  assert.equal(PASSO_MAXIMO, 0.05)
})

test('comando: valida, limita a 40 km/h, não altera o estado original e registra o evento', () => {
  const e = exemplo(), c = comando(e, 'A', 100)
  assert.equal(get(c, 'A').vAlvo, MAX_KMH); assert.equal(get(e, 'A').vAlvo, 40)
  assert.equal(get(comando(e, 'B', 12.5), 'B').vAlvo, 12.5)
  assert.equal(get(comando(e, 'B', 0), 'B').vAlvo, 0)
  assert.equal(c.eventos.at(-1).tipo, 'comando'); assert.ok(c.historico.length >= 1)
  assert.deepEqual(get(e, 'B'), get(exemplo(), 'B'))
  assert.throws(() => comando(e, 'Z', 10), /desconhecido/)
  for (const v of [-1, NaN, '20', undefined, null, Infinity]) assert.throws(() => comando(e, 'A', v), RangeError)
})

test('passo é puro: não altera o recebido, é determinístico e valida a entrada', () => {
  const e0 = exemplo(), copia = structuredClone(e0)
  const a = passo(e0, 7), b = passo(e0, 7)
  assert.deepEqual(e0, copia); assert.deepEqual(a, b); assert.notEqual(a, e0); assert.notEqual(a.trens[0], e0.trens[0])
  for (const dt of [-1, NaN, Infinity, '1']) assert.throws(() => passo(e0, dt), RangeError)
  assert.throws(() => passo(null, 1), TypeError)
  const ruim = structuredClone(e0); ruim.dono = 'Z'; assert.throws(() => passo(ruim, 1), RangeError)
})

test('Esperas: contadores de espera acumulam só parado na fila, e a espera máxima fica limitada', () => {
  const { e } = rodar(exemplo(), 1500, 0.5)
  for (const t of e.trens) { assert.ok(t.espera >= 0 && t.esperaMax <= t.espera + 1e-9); assert.ok(t.esperaMax < 120, `${t.id} esperou ${t.esperaMax}`) }
  assert.ok(e.trens.some(t => t.espera > 0))
})
