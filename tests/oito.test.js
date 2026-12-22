// Percurso Original e Em oito do mapa 'encontro' (rodada 13). Tudo por posição física (poses.mjs) e pelo estado do núcleo; sem navegador.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { criarSimulacao, validarOito, PERCURSOS } from '../src/encontro.mjs'
import { criarMapa, visaoDoMapa, viasParaPoses } from '../src/mapas.mjs'
import { poses, distanciaRetangulos } from '../src/poses.mjs'
import { criarControlador } from '../src/experiencias.mjs'
import { criarCabine } from '../src/cabine.mjs'
import { criarSinais } from '../src/sinais.mjs'
import { explicarParada, statusDeTrens } from '../src/explicar.mjs'

const mod = (a, n) => ((a % n) + n) % n
// Observador: calcula as poses do percurso ativo a cada quadro e acumula medidas físicas.
function observar(sim, { dt = 0.1, ate, tempo, aoQuadro } = {}) {
  let vias = null, mapaVias = null
  const R = { quadros: 0, minimoEntreTrens: Infinity, minimoMesmoTrem: Infinity, maxDesalinho: 0, maxSalto: 0, maxGiro: 0, doisNoTrecho: 0, lobes: { A: [], B: [] }, maxEspera: 0 }
  let anterior = null
  const limite = tempo ?? 20000
  for (let t = 0; t < limite; t += dt) {
    sim.atualizar(dt)
    const e = sim.obterEstado()
    if (mapaVias !== sim.mapa) { mapaVias = sim.mapa; vias = viasParaPoses(mapaVias) }
    const P = Object.fromEntries(sim.mapa.trens.map(tr => [tr.id, poses(vias, e, tr.id, tr.composicao)]))
    for (const a of P.A.unidades) for (const b of P.B.unidades) R.minimoEntreTrens = Math.min(R.minimoEntreTrens, distanciaRetangulos(a.retangulo, b.retangulo))
    for (const id of ['A', 'B']) {
      for (const en of P[id].engates) { R.minimoMesmoTrem = Math.min(R.minimoMesmoTrem, en.folgaCorpos); R.maxDesalinho = Math.max(R.maxDesalinho, en.desalinho) }
      const l = P[id].unidades[0]
      if (Math.abs(l.x) > 20) { const lado = l.z < 0 ? 'N' : 'S', seq = R.lobes[id]; if (seq.at(-1) !== lado) seq.push(lado) }
      if (anterior) P[id].unidades.forEach((u, i) => { const q = anterior[id].unidades[i]; R.maxSalto = Math.max(R.maxSalto, Math.hypot(u.x - q.x, u.z - q.z)); let g = Math.abs(u.rotacaoY - q.rotacaoY); g = Math.min(g, 2 * Math.PI - g); R.maxGiro = Math.max(R.maxGiro, g) })
    }
    const T = e.blocos.find(b => b.id === 'T'); if (T.ocupadoPor.length > 1) R.doisNoTrecho++
    for (const tr of e.trens) R.maxEspera = Math.max(R.maxEspera, tr.espera.max)
    anterior = P; R.quadros++; R.e = e; R.t = t + dt
    aoQuadro?.(e, P)
    if (ate?.(e)) break
  }
  return R
}
const oito = (opc) => { const s = criarSimulacao(undefined, opc); s.definirPercurso('oito'); return s }
const travessias = e => ['A', 'B'].map(id => e.travessias[id].total)
function conferirSeguranca(R, rotulo = '') {
  assert.equal(R.e.violacoes, 0, rotulo + ' violações'); assert.equal(R.e.bloqueio, false, rotulo + ' bloqueio mútuo'); assert.equal(R.doisNoTrecho, 0, rotulo + ' dois trens no trecho único')
  assert.ok(R.minimoEntreTrens > 1, `${rotulo} folga mínima entre os trens ${R.minimoEntreTrens.toFixed(2)} m`)
  assert.ok(R.minimoMesmoTrem > 0.05, `${rotulo} folga mínima entre vagões ${R.minimoMesmoTrem.toFixed(2)} m`)
}

test('mapa: o Original não mudou e o oito é uma visão com os mesmos trens, trilhos e cenário', () => {
  const mapa = criarMapa('encontro'), v = visaoDoMapa(mapa, 'oito')
  assert.equal(visaoDoMapa(mapa, 'original'), mapa); assert.equal(visaoDoMapa(mapa, 'oito'), v, 'visão única por mapa'); assert.deepEqual([...PERCURSOS], ['original', 'oito'])
  assert.equal(mapa.sinais.length, 4); assert.equal(mapa.blocos.length, 1); assert.equal(mapa.agulhas.length, 2)
  assert.equal(v.track, mapa.track); assert.equal(v.items, mapa.items)
  for (const [i, t] of mapa.trens.entries()) for (const k of ['id', 'nome', 'apelido', 'motor', 'comprimentoM', 'vAlvoKmh']) assert.deepEqual(v.trens[i][k], t[k]); assert.deepEqual(v.trens.map(t => t.composicao), mapa.trens.map(t => t.composicao))
  assert.equal(v.rotas.A.voltaM, 2 * mapa.rotas.A.voltaM); assert.deepEqual(validarOito(mapa), []); assert.ok(validarOito({}).length === 1)
  // a reta central entra duas vezes no anel, uma por alça, e cada alça é dividida em seções
  const T = v.blocos[0]; assert.equal(T.uso.A.length, 2); assert.ok(v.blocos.filter(b => b.tipo === 'comum').length >= 8)
  // anel contínuo, sem saltos nem cortes de curva, e o sentido na reta central é o mesmo nas duas passagens
  const r = v.rotas.A, V = r.voltaM; let p = r.metros(0), maxPasso = 0
  for (let m = 0.25; m <= V + 0.25; m += 0.25) { const q = r.metros(m % V); maxPasso = Math.max(maxPasso, Math.hypot(q[0] - p[0], q[1] - p[1]) * 3); p = q }
  assert.ok(maxPasso < 0.26, `passo máximo ${maxPasso}`)
  for (const m of [T.uso.A[0].inicio + 36, T.uso.A[1].inicio + 36]) { const a = r.metros(m), b = r.metros(m + 0.5); assert.ok(Math.abs(a[1]) < 0.7 && b[0] < a[0], `reta central para oeste em ${m}`) }
})

test('Original: cada trem fica sempre no próprio lado, por 20 voltas (posição física longe do centro)', () => {
  const sim = criarSimulacao()
  const R = observar(sim, { dt: 0.1, ate: e => e.trens.every(t => t.voltas >= 21) })
  assert.ok(R.e.trens.every(t => t.voltas >= 21), 'voltas ' + R.e.trens.map(t => t.voltas)); conferirSeguranca(R, 'original')
  assert.deepEqual(R.lobes.A, ['N'], 'A só na alça norte'); assert.deepEqual(R.lobes.B, ['S'], 'B só na alça sul')
  assert.equal(R.e.percurso.modo, 'original'); assert.ok(R.e.encontros.contagem >= 20)
})

test('Em oito: cada composição alterna a alça em CADA passagem por T, por 20+ travessias de cada trem', () => {
  const sim = oito()
  const R = observar(sim, { dt: 0.1, ate: e => travessias(e).every(n => n >= 22) })
  const e = R.e; assert.ok(travessias(e).every(n => n >= 22), 'travessias ' + travessias(e)); conferirSeguranca(R, 'oito')
  for (const id of ['A', 'B']) {
    const seq = R.lobes[id]; assert.ok(seq.length >= 21, `${id} trocou de alça só ${seq.length} vezes`)
    for (let i = 1; i < seq.length; i++) assert.notEqual(seq[i], seq[i - 1], `${id} repetiu a alça na posição ${i}`)
    const s = e.travessias[id].sequencia.map(x => x.lado); for (let i = 1; i < s.length; i++) assert.notEqual(s[i], s[i - 1]); assert.ok(Math.abs(e.travessias[id].sul - e.travessias[id].norte) <= 1)
  }
  // os dois trens usam as duas alças: nenhum fica preso numa
  assert.ok(R.lobes.A.includes('N') && R.lobes.A.includes('S') && R.lobes.B.includes('N') && R.lobes.B.includes('S'))
  assert.ok(R.maxEspera < 60, 'espera máxima ' + R.maxEspera)
  // sem saltos nem cortes de curva (40 km/h × 0,1 s = 1,1 m) e vagões presos à locomotiva (engate)
  assert.ok(R.maxSalto < 1.4, 'salto ' + R.maxSalto); assert.ok(R.maxGiro < 0.35, 'giro ' + R.maxGiro); assert.ok(R.maxDesalinho < 0.8, 'engate ' + R.maxDesalinho) // 0,756 m é o máximo da chicane do mapa também no Original (mesma geometria)
})

test('Em oito: velocidades diferentes (inclusive muito lentas e iguais) mantêm exclusividade, distância e progresso de ambos', () => {
  for (const [a, b] of [[40, 5], [5, 40], [34, 22], [25, 25], [40, 40], [10, 10], [1, 30]]) {
    const sim = oito(); sim.definirVelocidade('A', a); sim.definirVelocidade('B', b)
    const R = observar(sim, { dt: 0.2, tempo: 2400 })
    conferirSeguranca(R, `A=${a} B=${b}`)
    for (const id of ['A', 'B']) { const lobes = R.lobes[id]; for (let i = 1; i < lobes.length; i++) assert.notEqual(lobes[i], lobes[i - 1], `${id}@${a}/${b}`) }
    // progresso: cada trem andou ao menos a fração que a velocidade permite; nenhum ficou parado esperando o outro por muito tempo
    for (const t of R.e.trens) { const dist = t.voltas * 1370.57 + t.s, esperado = Math.min(a, b) / 3.6 * 2400 * 0.25; assert.ok(dist > esperado, `${t.id}@${a}/${b} andou pouco: ${t.voltas} voltas, s=${t.s.toFixed(0)}`); assert.ok(t.espera.max < 208 / (Math.min(a, b) / 3.6) + 60, `${t.id}@${a}/${b} espera ${t.espera.max}`) } // o seguidor espera no máximo duas seções do líder (~104 m cada)
  }
})

test('Em oito: chegada simultânea a T (mesma velocidade, mesma distância): um espera, a cauda libera, 20+ travessias de cada um', () => {
  const mapa = criarMapa('encontro'), o = mapa.oito, V = o.rotas.A.voltaM, LM = V / 2
  o.trens.find(t => t.id === 'A').s0 = V - 95; o.trens.find(t => t.id === 'B').s0 = LM - 95
  const sim = criarSimulacao(mapa); sim.definirPercurso('oito'); sim.definirVelocidade('A', 20); sim.definirVelocidade('B', 20)
  let esperou = 0, liberacoes = 0, dono = null
  const R = observar(sim, { dt: 0.05, ate: e => travessias(e).every(n => n >= 21), aoQuadro: e => {
    if (e.trens.some(t => t.situacao === 'esperando')) esperou++
    const d = e.blocos.find(b => b.id === 'T').dono
    if (dono && d !== dono) { // liberação: a cauda (com a folga) do dono já saiu dos dois intervalos de T
      liberacoes++; const t = e.trens.find(x => x.id === dono), ivs = sim.mapa.geometria.cruzamentos, cauda = mod(t.s - t.comprimento - 1.5, V)
      assert.ok(!ivs.some(iv => mod(cauda - iv.inicio, V) < iv.comp - 1e-6), `liberou com a cauda em T (${cauda.toFixed(1)})`)
    }
    dono = d
  } })
  assert.ok(travessias(R.e).every(n => n >= 21)); conferirSeguranca(R, 'simultânea'); assert.ok(esperou > 20, 'alguém esperou'); assert.ok(liberacoes >= 40)
  for (const id of ['A', 'B']) for (let i = 1; i < R.lobes[id].length; i++) assert.notEqual(R.lobes[id][i], R.lobes[id][i - 1])
})

test('Em oito: agulhas só mudam com T livre, apontam para a alça do cruzamento e os sinais protegem T', () => {
  const sim = oito(), mapa = sim.mapa, G = mapa.geometria, V = G.cicloM
  let anterior = null, trocas = 0, conferidas = 0, vermelhos = 0
  const R = observar(sim, { dt: 0.05, ate: e => travessias(e).every(n => n >= 20), aoQuadro: e => {
    const posAg = Object.fromEntries(e.agulhas.map(a => [a.id, a.posicao]))
    if (anterior) for (const a of e.agulhas) if (anterior[a.id] !== a.posicao) { trocas++; assert.equal(a.ocupada, false, `agulha ${a.id} trocou sob composição`) }
    anterior = posAg
    for (const t of e.trens) G.cruzamentos.forEach((iv, k) => { // ponta dentro de T: as duas agulhas já apontam para o cruzamento k
      if (mod(t.s - iv.inicio, V) < iv.comp && e.blocos.find(b => b.id === 'T').dono === t.id) { conferidas++; assert.equal(posAg.S1, k === 0 ? 'B' : 'A'); assert.equal(posAg.S2, k === 0 ? 'A' : 'B') }
    })
    const dono = e.blocos.find(b => b.id === 'T').dono
    for (const s of e.sinais) if (s.bloco === 'T' && s.tipo === 'principal' && dono && s.trem && s.trem !== dono) { vermelhos++; assert.equal(s.aspecto, 'pare', `${s.id}`) }
    for (const s of e.sinais) if (s.tipo === 'avanco') { const p = e.sinais.find(x => x.tipo === 'principal' && x.bloco === s.bloco && x.id === s.id.replace('av-', 's-')); if (p) assert.equal(s.aspecto, p.aspecto === 'livre' ? 'livre' : 'atencao') }
  } })
  conferirSeguranca(R, 'agulhas'); assert.ok(trocas >= 40 && conferidas > 100 && vermelhos > 50, `${trocas} ${conferidas} ${vermelhos}`)
  assert.deepEqual(sim.mapa.agulhas.map(a => a.id), ['S1', 'S2'])
})

test('Em oito: trem parado e retomado, com a cauda em T, e pausa/reinício mantêm o percurso', () => {
  const sim = oito(), T = () => sim.obterEstado().blocos.find(b => b.id === 'T')
  // roda até uma composição ter a ponta fora de T e a cauda dentro; para essa composição
  let alvo = null
  observar(sim, { dt: 0.05, tempo: 400, ate: e => { const d = T().dono, t = e.trens.find(x => x.id === d); if (t && t.ocupa.includes('T') && mod(t.s - sim.mapa.geometria.cruzamentos[0].inicio, 1370.57) > 60 && mod(t.s - sim.mapa.geometria.cruzamentos[1].inicio, 1370.57) > 60) { alvo = d; return true } } })
  assert.ok(alvo, 'ocasião encontrada'); const outro = alvo === 'A' ? 'B' : 'A'
  sim.definirVelocidade(alvo, 0)
  const R1 = observar(sim, { dt: 0.05, tempo: 90 }); const e = sim.obterEstado()
  assert.equal(e.trens.find(t => t.id === alvo).situacao, 'parado-operador'); assert.equal(e.blocos.find(b => b.id === 'T').dono, alvo, 'o parado continua dono de T com a cauda dentro')
  conferirSeguranca(R1, 'parado')
  // o outro chega e espera (nunca entra): reserva exclusiva
  const esperando = e.trens.find(t => t.id === outro); assert.ok(esperando.situacao === 'esperando' || esperando.v < 40)
  sim.definirVelocidade(alvo, 20); const R2 = observar(sim, { dt: 0.05, tempo: 400 }); conferirSeguranca(R2, 'retomado')
  assert.ok(sim.obterEstado().trens.every(t => t.v > 1 || t.situacao !== 'parado-operador')); assert.ok(travessias(sim.obterEstado()).every(n => n >= 1))
  // pausa: congela e mantém o percurso; reinício: volta ao começo do MESMO percurso
  const s0 = sim.obterEstado().trens.map(t => t.s); sim.pausar(true); observar(sim, { tempo: 5 }); assert.deepEqual(sim.obterEstado().trens.map(t => t.s), s0); assert.equal(sim.percurso, 'oito'); sim.pausar(false)
  const r = sim.reiniciar(); assert.equal(sim.percurso, 'oito'); assert.equal(r.t, 0); assert.equal(r.percurso.modo, 'oito'); assert.deepEqual(r.trens.map(t => Math.round(t.s)), [1275, 590]); assert.deepEqual(travessias(sim.obterEstado()), [0, 0])
  assert.equal(sim.obterEstado().pausado, false); conferirSeguranca(observar(sim, { dt: 0.05, tempo: 300 }), 'reinício')
})

test('quadros lentos: um quadro de 0,5 s, de 1 s ou de 5 s dá o mesmo resultado que 0,05 s, nos dois percursos', () => {
  for (const modo of ['original', 'oito']) {
    const ref = criarSimulacao(); ref.definirPercurso(modo)
    for (let i = 0; i < 2000; i++) ref.atualizar(0.05)
    for (const dt of [0.5, 1, 5]) {
      const s = criarSimulacao(); s.definirPercurso(modo); for (let i = 0; i < 100 / dt; i++) s.atualizar(dt)
      assert.ok(s.obterEstado().trens.every((t, i) => Math.abs(t.s - ref.obterEstado().trens[i].s) < 1e-3), `${modo} dt=${dt}`)
      assert.equal(s.obterEstado().violacoes, 0)
    }
    const lento = criarSimulacao(); lento.definirPercurso(modo); const R = observar(lento, { dt: 1.5, tempo: 3000 }); conferirSeguranca(R, `${modo} quadros de 1,5 s`)
    assert.throws(() => lento.atualizar(-1), RangeError); assert.throws(() => lento.atualizar(NaN), RangeError)
  }
})

test('clique repetido: pedir várias vezes é idempotente, cancelar não muda nada e confirmar aplica uma única vez', () => {
  const sim = criarSimulacao()
  for (let i = 0; i < 6; i++) assert.deepEqual(sim.pedirPercurso('oito'), { ok: true, estado: 'confirmar', modo: 'original', pendente: 'oito', trocas: 0 })
  assert.equal(sim.percurso, 'original'); assert.equal(sim.cancelarPercurso(), true); assert.equal(sim.cancelarPercurso(), false); assert.equal(sim.pendente, null)
  sim.pedirPercurso('oito'); assert.equal(sim.pedirPercurso('original').estado, 'igual'); assert.equal(sim.pendente, null, 'pedir o percurso ativo cancela')
  sim.atualizar(7); const t0 = sim.obterEstado().t
  sim.pedirPercurso('oito'); sim.pedirPercurso('oito'); assert.equal(sim.obterEstado().t, t0, 'pedir não reinicia nada')
  assert.equal(sim.confirmarPercurso().estado, 'aplicado'); assert.equal(sim.confirmarPercurso().ok, false); assert.equal(sim.confirmarPercurso().estado, 'nada')
  assert.equal(sim.percurso, 'oito'); assert.equal(sim.trocas, 1); assert.equal(sim.obterEstado().t, 0)
  for (let i = 0; i < 40; i++) { sim.pedirPercurso(i % 2 ? 'oito' : 'original'); if (i % 3 === 0) sim.cancelarPercurso() }
  assert.ok(sim.percurso === 'oito'); assert.throws(() => sim.pedirPercurso('x'), RangeError)
  for (let i = 0; i < 9; i++) { sim.definirPercurso(sim.percurso === 'oito' ? 'original' : 'oito'); observar(sim, { dt: 0.1, tempo: 20 }) }
  assert.equal(sim.trocas, 10); conferirSeguranca(observar(sim, { dt: 0.1, tempo: 200 }), 'após 10 trocas')
})

test('troca antes, durante e depois de T (com a cauda ocupando a via), nos dois sentidos: segura, mantém velocidades e pausa', () => {
  const momentos = {
    antes: (e, mapa) => e.trens.some(t => t.reservados.includes('T') && !t.ocupa.includes('T')),
    durante: (e, mapa) => e.trens.some(t => t.ocupa.includes('T') && mapa.blocos[0].uso[t.id].some(iv => mod(t.s - iv.inicio, mapa.rotas[t.id].voltaM) < iv.comp)),
    depois: (e, mapa) => e.trens.some(t => t.ocupa.includes('T') && !mapa.blocos[0].uso[t.id].some(iv => mod(t.s - iv.inicio, mapa.rotas[t.id].voltaM) < iv.comp))
  }
  for (const de of ['original', 'oito']) for (const [nome, cond] of Object.entries(momentos)) {
    const para = de === 'oito' ? 'original' : 'oito', sim = criarSimulacao(); sim.definirPercurso(de); sim.definirVelocidade('A', 31); sim.definirVelocidade('B', 17)
    let achou = false; observar(sim, { dt: 0.05, tempo: 600, ate: e => achou = cond(e, sim.mapa) })
    assert.ok(achou, `${de}/${nome}: momento encontrado`)
    // pedir e ESPERAR com a viagem rodando (o diálogo real pausa; aqui continua para provar que pedir não interfere)
    sim.pedirPercurso(para); const R0 = observar(sim, { dt: 0.05, tempo: 4 }); conferirSeguranca(R0, `${de}/${nome} pendente`); assert.equal(sim.percurso, de)
    // cancelar: segue como estava
    sim.cancelarPercurso(); conferirSeguranca(observar(sim, { dt: 0.05, tempo: 30 }), `${de}/${nome} cancelado`); assert.equal(sim.percurso, de); assert.equal(sim.trocas, de === 'oito' ? 1 : 0)
    // confirmar: reinício explícito no outro percurso, velocidades e pausa preservadas, sem violação depois
    sim.pausar(true); sim.pedirPercurso(para); sim.confirmarPercurso(); const e = sim.obterEstado()
    assert.equal(sim.percurso, para); assert.equal(e.t, 0); assert.equal(e.pausado, true); assert.deepEqual(e.trens.map(t => t.vAlvo), [31, 17]); assert.equal(e.violacoes, 0)
    const iniciais = visaoDoMapa(criarMapa('encontro'), para).trens.map(t => t.s0); assert.deepEqual(e.trens.map(t => +t.s.toFixed(3)), iniciais.map(x => +mod(x, sim.mapa.rotas.A.voltaM).toFixed(3)))
    sim.pausar(false); const R = observar(sim, { dt: 0.05, tempo: 500 }); conferirSeguranca(R, `${de}→${para}/${nome}`)
    assert.ok(R.e.trens.every(t => t.v > 0 || t.situacao === 'esperando'))
  }
})

test('mesma composição, motor e foco de câmera nas travessias; câmera da cabine sempre para a frente, sem inversão nem saltos', () => {
  for (const modo of ['original', 'oito']) for (const quem of ['A', 'B']) {
    const sim = criarSimulacao(); sim.definirPercurso(modo); const cab = criarCabine(sim); cab.seguir(quem)
    let dMin = 1, maxSalto = 0, anterior = null, mudancasTardias = 0, quadros = 0
    const tipos0 = sim.mapa.trens.map(t => [t.id, t.motor, t.composicao.join()].join())
    for (let t = 0; t < 1500; t += 0.1) {
      sim.atualizar(0.1); const e = sim.obterEstado(), q = cab.atualizar(0.1, e); quadros++
      if (quadros > 1 && q.mudancas.length) mudancasTardias++
      const loco = q.posicoes[quem].unidades[0], fx = -Math.cos(loco.rotacaoY), fz = Math.sin(loco.rotacaoY)
      const dx = q.camera.alvo[0] - q.camera.posicao[0], dz = q.camera.alvo[2] - q.camera.posicao[2], l = Math.hypot(dx, dz)
      dMin = Math.min(dMin, (dx * fx + dz * fz) / l); if (anterior) maxSalto = Math.max(maxSalto, Math.hypot(q.camera.posicao[0] - anterior[0], q.camera.posicao[2] - anterior[2])); anterior = q.camera.posicao
      assert.equal(q.seguindo, quem)
    }
    assert.ok(dMin > 0.999, `${modo}/${quem}: câmera deixou de olhar para a frente (${dMin})`); assert.ok(maxSalto < 1.4, `salto de câmera ${maxSalto}`); assert.equal(mudancasTardias, 0, 'a locomotiva seguida não pisca')
    assert.deepEqual(sim.mapa.trens.map(t => [t.id, t.motor, t.composicao.join()].join()), tipos0)
  }
  const orig = criarMapa('encontro'); assert.deepEqual(visaoDoMapa(orig, 'oito').trens.map(t => [t.motor, t.composicao]), orig.trens.map(t => [t.motor, t.composicao]))
})

test('controlador: pedir/confirmar/cancelar mantêm câmera e foco, contam o reinício e não existem em #blocos', () => {
  const log = [], c = criarControlador({ id: 'encontro', aoTrocar: (k, v) => log.push([k, v]) })
  c.acoes.trem(); c.acoes.camera('lateral'); c.quadro(0.5)
  assert.equal(c.percurso, 'original'); assert.equal(c.rotulos().percursoLigado, false); assert.equal(c.acoes.pedirPercurso().pendente, 'oito'); assert.equal(c.percursoPendente, 'oito')
  assert.equal(c.acoes.cancelarPercurso(), true); assert.equal(c.percursoPendente, null); assert.equal(c.reinicios, 0)
  c.acoes.pedirPercurso(); c.acoes.pedirPercurso(); assert.equal(c.acoes.confirmarPercurso().modo, 'oito'); assert.equal(c.reinicios, 1)
  assert.equal(c.cabine.seguindo, 'B'); assert.equal(c.cabine.modoAtual, 'lateral'); assert.equal(c.rotulos().percursoLigado, true); assert.equal(c.sim.obterEstado().t, 0)
  const q = c.quadro(1 / 60); assert.equal(q.cabine.seguindo, 'B'); assert.equal(c.acoes.pedirPercurso().pendente, 'original'); assert.equal(c.acoes.confirmarPercurso().modo, 'original')
  assert.ok(log.some(([k, v]) => k === 'percurso' && v === 'oito') && log.some(([k, v]) => k === 'percurso' && v === 'original'))
  c.acoes.reiniciar(); assert.equal(c.percurso, 'original')
  const b = criarControlador({ id: 'blocos' }); assert.equal(b.acoes.pedirPercurso(), null); assert.equal(b.acoes.confirmarPercurso(), null); assert.equal(b.percurso, null); assert.equal(b.rotulos().percurso, null)
})

test('sinais 3D: só os do percurso ativo aparecem; nenhum objeto é criado ao alternar', () => {
  const sim = criarSimulacao(), s = criarSinais(sim.mapa), visiveis = () => [...s.grupo.children].filter(o => o.name.startsWith('sinal-') && o.visible).map(o => o.name.slice(6)).sort()
  const contar = () => { let n = 0; s.grupo.traverse(() => n++); return n }, antes = contar()
  s.atualizar(sim.obterEstado()); assert.deepEqual(visiveis(), ['av-T-A', 'av-T-B', 's-T-A', 's-T-B'])
  sim.definirPercurso('oito'); s.atualizar(sim.obterEstado()); const v = visiveis()
  assert.ok(v.includes('s-T-S') && v.includes('av-T-S') && v.includes('s-T-A') && !v.includes('s-T-B') && !v.includes('av-T-B')); assert.ok(v.filter(x => /^s-A[NS]/.test(x)).length >= 8)
  sim.definirPercurso('original'); s.atualizar(sim.obterEstado()); assert.deepEqual(visiveis(), ['av-T-A', 'av-T-B', 's-T-A', 's-T-B']); assert.equal(contar(), antes); s.liberar()
})

test('interface: botão único no mapa encontro com ícone de desvio, texto curto, aria-pressed e confirmação; nada vai para o armazenamento', () => {
  const src = readFileSync(new URL('../src/pair-controls.js', import.meta.url), 'utf8')
  assert.ok(src.includes("id=\"pairPath\"") && src.includes("icon('branch')") && src.includes('Em oito') && src.includes("setAttribute('aria-pressed'") && src.includes('Ligado') && src.includes('Desligado'))
  assert.ok(src.includes("map.id==='encontro'")); assert.equal((src.match(/id="pairPath"/g) || []).length, 1)
  assert.ok(src.includes('confirmarPercurso') && src.includes('cancelarPercurso') && src.includes('recomeça'))
  assert.ok(!/localStorage|sessionStorage|indexedDB|fetch\(/.test(src.replace(/^\s*\/\/.*$/gm, '')))
  const icones = readFileSync(new URL('../src/icons.js', import.meta.url), 'utf8'); assert.ok(/\bbranch:'/.test(icones))
  const enc = readFileSync(new URL('../src/encontro.mjs', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, ''); assert.ok(!/localStorage|sessionStorage|document\.|window\./.test(enc))
})

test('mensagens em português para as esperas do oito: trecho único e alças, sem concordância quebrada', () => {
  const sim = oito(), textos = new Set()
  observar(sim, { dt: 0.1, tempo: 2500, aoQuadro: e => { textos.add(statusDeTrens(e, sim.mapa)); for (const t of e.trens) { const x = explicarParada(e, sim.mapa, t.id); if (x) textos.add(x.longo) } } })
  const todos = [...textos].join('\n')
  assert.match(todos, /alça (norte|sul) \d/); assert.match(todos, /trecho único/); assert.ok(!/ de alça | a alça \w+ \d está ocupado|undefined|NaN/.test(todos), todos)
})
