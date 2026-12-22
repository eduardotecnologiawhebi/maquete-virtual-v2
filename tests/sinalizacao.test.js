import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decode } from '../src/storage.js'
import { exemplos } from '../src/exemplos.mjs'
import { criarVias } from '../src/vias.mjs'
import { passo, comando } from '../src/despacho.mjs'
import { sinalizacao, DISTANCIA_LATERAL } from '../src/sinalizacao.mjs'

const patio = decode(exemplos[1].codigo).track
const mod = (d, n) => ((d % n) + n) % n
const vias = (a = 3, b = 3) => criarVias(patio, a, b)
const s0 = (r, id) => r.sinais.find(s => s.id === id)

// roda e entrega cada passo com o estado e a sinalização
function rodar(v, segundos, fn, dt = 0.2) {
  let e = v.estado, prev = null, anteriorEstado = null
  fn(e, (prev = sinalizacao(v, e)), null, null)
  for (let i = 0; i < segundos / dt; i++) {
    anteriorEstado = e; e = passo(e, dt)
    const r = sinalizacao(v, e, { anterior: prev })
    fn(e, r, prev, anteriorEstado); prev = r
  }
  return e
}

test('Invariantes durante 3 000 s: verde só com a reserva, no máximo um verde, nenhuma agulha em conflito', () => {
  const v = vias(); let verdes = 0, donos = new Set()
  rodar(v, 3000, (e, r) => {
    const g = ['entrada-A', 'entrada-B'].filter(id => s0(r, id).aspecto === 'livre')
    assert.ok(g.length <= 1, `dois verdes em t=${e.t}`)
    for (const id of g) assert.equal(id.at(-1), e.dono)
    if (e.dono) { assert.equal(s0(r, `entrada-${e.dono}`).aspecto, 'livre'); donos.add(e.dono) } else assert.ok(g.length === 0)
    verdes += g.length
    const sd = s0(r, 'saida'), dentro = e.dono && e.trens.find(t => t.id === e.dono).situacao === 'dentro'
    if (!e.dono) assert.equal(sd.aspecto, 'pare'); else assert.equal(sd.aspecto, dentro ? 'livre' : 'atencao')
    for (const a of r.agulhas) assert.equal(a.conflito, false, `conflito em ${a.id} t=${e.t}`)
    const outro = e.dono === 'A' ? 'B' : 'A', t = e.trens.find(x => x.id === outro)
    if (e.dono && t.situacao === 'na-fila') assert.equal(s0(r, `entrada-${outro}`).aspecto, 'pare')
  })
  assert.deepEqual([...donos].sort(), ['A', 'B']); assert.ok(verdes > 1000)
})

test('Liberação pela cauda: o verde só muda de linha depois que a cauda do dono saiu do trecho', () => {
  const v = vias(); let trocas = 0
  rodar(v, 3000, (e, r, prev, anterior) => {
    if (!prev || prev.dono === e.dono || !prev.dono) return
    trocas++
    const t = e.trens.find(x => x.id === prev.dono), ta = anterior.trens.find(x => x.id === prev.dono)
    const caudaRel = x => mod(x.s - x.comprimento - x.aproximacao, x.volta) // posição da cauda desde a boca
    assert.ok(caudaRel(t) >= e.trecho - 1e-6 && caudaRel(t) < e.trecho + 3, `cauda em ${caudaRel(t).toFixed(2)} de ${e.trecho.toFixed(2)}`)
    assert.ok(caudaRel(ta) < e.trecho + 1e-6 || caudaRel(ta) > e.trecho, 'no passo anterior a cauda ainda estava dentro')
    assert.equal(s0(prev, `entrada-${prev.dono}`).aspecto, 'livre'); assert.notEqual(s0(r, `entrada-${prev.dono}`).aspecto, 'livre')
    if (e.dono) assert.equal(s0(r, `entrada-${e.dono}`).aspecto, 'livre')
  })
  assert.ok(trocas >= 10, `trocas ${trocas}`)
})

test('Agulhas: seguem o dono, travam com trem em cima e nunca mudam de posição travadas', () => {
  const v = vias(); let travadas = 0, mudancas = 0
  rodar(v, 3000, (e, r, prev) => {
    for (const a of r.agulhas) {
      assert.ok(a.abertura === (a.posicao === 'desvio' ? 1 : 0)); assert.ok(['principal', 'desvio'].includes(a.posicao))
      if (a.travada) travadas++
      const antes = prev?.agulhas.find(g => g.id === a.id)
      // soltar e mudar no mesmo passo é permitido: o trem acabou de sair
      if (antes && antes.posicao !== a.posicao) { mudancas++; assert.equal(a.travada, false, `${a.id} mudou com trem em cima em t=${e.t}`) }
      if (a.travada) assert.equal(a.posicao, a.alinhadaPara === 'B' ? 'desvio' : 'principal')
    }
    if (e.dono && !r.agulhas.some(a => a.travada)) for (const a of r.agulhas) assert.equal(a.posicao, e.dono === 'B' ? 'desvio' : 'principal')
  })
  assert.ok(travadas > 100 && mudancas >= 10, `travadas ${travadas}, mudanças ${mudancas}`)
})

test('O trem parado na fila pára exatamente no sinal de entrada da sua linha', () => {
  const v = vias(); let conferidos = 0
  rodar(v, 1500, (e, r) => {
    for (const t of e.trens) if (t.situacao === 'na-fila' && t.v < 1e-3) {
      const sinal = s0(r, `entrada-${t.id}`), frente = v.cabecas[t.id] + t.s / 3, volta = v.voltas[t.id]
      assert.ok(Math.abs(mod(frente - sinal.percurso + volta / 2, volta) - volta / 2) < 0.35, `${t.id} parado a ${frente - sinal.percurso} do sinal`)
      assert.equal(sinal.aspecto, 'pare'); conferidos++
    }
  })
  assert.ok(conferidos > 20, `conferidos ${conferidos}`)
})

test('Posição e yaw: ao lado da linha certa, de frente para o trem, longe da outra linha e das lâmpadas de agulha', () => {
  const v = vias(), r = sinalizacao(v, v.estado), d = patio.siding
  assert.deepEqual(r.sinais.map(s => s.id), ['entrada-A', 'entrada-B', 'saida'])
  for (const s of r.sinais) {
    const rota = s.id === 'entrada-B' ? v.rotas.B : v.rotas.A, [x, z, yaw] = rota(mod(s.percurso, s.id === 'entrada-B' ? v.voltas.B : v.voltas.A))
    assert.ok(Math.abs(Math.hypot(s.x - x, s.z - z) - DISTANCIA_LATERAL) < 1e-9, `${s.id} a ${Math.hypot(s.x - x, s.z - z)} do eixo`)
    assert.equal(s.rotacaoY, yaw)
    const [x2, z2] = rota(mod(s.percurso + 0.01, s.id === 'entrada-B' ? v.voltas.B : v.voltas.A)), fw = [x2 - x, z2 - z], n = Math.hypot(...fw)
    const olhar = [Math.cos(s.rotacaoY), -Math.sin(s.rotacaoY)] // X local do sinal.js no mundo
    assert.ok(Math.abs(olhar[0] * fw[0] / n + olhar[1] * fw[1] / n + 1) < 1e-3, 'lentes viradas contra o sentido do percurso')
  }
  const dist = (p, lista) => Math.min(...lista.map(q => Math.hypot(p.x - q[0], p.z - q[1])))
  assert.ok(dist(s0(r, 'entrada-A'), d.path) > 1.1 && dist(s0(r, 'entrada-B'), patio.base.path) > 1.1, 'longe da outra linha')
  for (const g of r.agulhas) for (const s of r.sinais) assert.ok(Math.hypot(g.x - s.x, g.z - s.z) > 3, 'longe das lâmpadas de agulha')
  const [e0, s1] = [r.agulhas[0], r.agulhas[1]]
  assert.deepEqual([e0.id, s1.id], ['entrada', 'saida'])
  assert.ok(Math.hypot(e0.x - v.rotas.A(d.end)[0], e0.z - v.rotas.A(d.end)[1]) < 1e-9 && Math.hypot(s1.x - v.rotas.A(d.start)[0], s1.z - v.rotas.A(d.start)[1]) < 1e-9)
  // a distância até a boca é a margem de parada
  assert.equal(s0(r, 'entrada-A').distanciaDaBocaM, v.margemParadaM)
})

test('Sem dono: a agulha segue o primeiro da fila, depois mantém a última posição (anterior) ou volta à principal', () => {
  const v = vias(0, 0), e = v.estado // só locomotivas: curtas o bastante para ficarem fora das duas agulhas
  const longe = { ...e, dono: null, trens: e.trens.map(t => ({ ...t, s: 60, situacao: 'retornando', motivo: null, ordem: 0 })) }
  const sem = sinalizacao(v, longe); assert.deepEqual(sem.agulhas.map(a => a.posicao), ['principal', 'principal'])
  assert.equal(s0(sem, 'saida').aspecto, 'pare'); assert.equal(s0(sem, 'entrada-A').aspecto, 'atencao'); assert.equal(s0(sem, 'entrada-B').aspecto, 'atencao')
  const mantem = sinalizacao(v, longe, { anterior: { agulhas: [{ id: 'entrada', posicao: 'desvio' }, { id: 'saida', posicao: 'desvio' }] } })
  assert.deepEqual(mantem.agulhas.map(a => [a.posicao, a.travada]), [['desvio', false], ['desvio', false]])
  const fila = { ...longe, trens: longe.trens.map(t => t.id === 'B' ? { ...t, situacao: 'na-fila', ordem: 1, motivo: { codigo: 'vez-de-outro', texto: 'Aguardando a vez na fila.' } } : t) }
  const f = sinalizacao(v, fila); assert.equal(f.agulhas[0].posicao, 'desvio'); assert.equal(s0(f, 'entrada-B').aspecto, 'pare')
  assert.ok(!f.agulhas[0].travada)
})

test('Operador pára o trem na fila: o sinal continua vermelho', () => {
  const v = vias(); let e = v.estado
  for (let i = 0; i < 400 && !e.trens.some(t => t.situacao === 'na-fila'); i++) e = passo(e, 0.2)
  const espera = e.trens.find(t => t.situacao === 'na-fila'); assert.ok(espera)
  e = comando(e, espera.id, 0)
  for (let i = 0; i < 50; i++) e = passo(e, 0.2)
  assert.equal(s0(sinalizacao(v, e), `entrada-${espera.id}`).aspecto, 'pare')
})

test('Erros e ausência de DOM/three', () => {
  const v = vias(), e = v.estado
  assert.throws(() => sinalizacao(null, e), TypeError); assert.throws(() => sinalizacao({ ok: false }, e), TypeError)
  assert.throws(() => sinalizacao(v, null), TypeError); assert.throws(() => sinalizacao(v, { ...e, trens: [e.trens[0]] }), TypeError)
  assert.throws(() => sinalizacao(v, { ...e, trens: e.trens.map(t => ({ ...t, id: 'X' + t.id })) }), RangeError)
  const antes = JSON.stringify(e); sinalizacao(v, e); assert.equal(JSON.stringify(e), antes)
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\.|from 'three'/m.test(readFileSync(new URL('../src/sinalizacao.mjs', import.meta.url), 'utf8')))
})
