import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { conflict, footprint } from '../src/layout.js'
import { faixa } from '../src/faixa.mjs'
import { criarCurso } from '../src/curso.mjs'
import { sobrepoe } from '../src/ocupacao.mjs'
import { casos, compararRios, demonstrarCasa, conferirConsistencia, custos, contarPosicoes, PECAS } from '../src/comparar.mjs'

const todos = casos(), opcoes = { largura: 5, curva: 1, semente: 1 }

test('seis casos: dois exemplos, circuito diagonal e três mapas, todos com candidato aceito', () => {
  assert.equal(todos.length, 6)
  assert.deepEqual(todos.map(c => c.estado.track.board.name), ['Original', 'Ampliado', 'Ampliado', 'Original', 'Ampliado', 'Grande'])
  for (const c of todos) assert.ok(c.candidato && c.candidato.ok && c.candidato.tipo === 'par', c.nome)
  const diag = todos[2].estado.track, ang = Math.atan2(...diag.route(diag.straights[0].start + 2).slice(0, 2).reverse()) // retas oblíquas
  assert.ok(Math.abs(Math.sin(2 * diag.route(diag.straights[0].start + 2)[2])) > 0.3, 'o circuito é realmente diagonal'); void ang
})

test('área seca recuperada e posições novas de casa, árvore e estação em todos os casos', () => {
  for (const c of todos) {
    const r = compararRios(c.estado, c.candidato, opcoes)
    assert.ok(r.ok, c.nome)
    assert.ok(r.ganho.areaRecuperada > 0.4 * r.ganho.areaRioLargo, `${c.nome}: ganho ${JSON.stringify(r.ganho)}`)
    assert.ok(r.areaLivre.recuperada > 100 && r.areaLivre.riacho > r.areaLivre.rioLargo, `${c.nome}: área livre ${JSON.stringify(r.areaLivre)}`)
    assert.ok(r.areaLivre.recuperada <= r.ganho.areaRecuperada + 1, 'descontar trilhos e peças só reduz o ganho')
    assert.ok(r.posicoes.casa.novas > 100 && r.posicoes.arvore.novas > 100, `${c.nome}: ${JSON.stringify(r.posicoes)}`)
    assert.ok(r.posicoes.estacaoDeitada.novas >= 0 && r.posicoes.estacaoEmPe.novas >= 0)
    assert.ok(r.posicoes.estacaoDeitada.novas + r.posicoes.estacaoEmPe.novas > 0, `${c.nome}: a estação ganha lugar`)
    assert.ok(r.pecasAtingidas.riacho <= r.pecasAtingidas.rioLargo)
  }
  // mais estreito = mais terreno; mais curva não perde terreno edificável de forma relevante
  const c = todos[1], a = compararRios(c.estado, c.candidato, { ...opcoes, largura: 4 }), b = compararRios(c.estado, c.candidato, { ...opcoes, largura: 6 })
  assert.ok(a.ganho.areaRecuperada > b.ganho.areaRecuperada)
})

test('demonstração com coordenadas reais: uma casa na antiga faixa, agora livre', () => {
  const c = todos[0], d = demonstrarCasa(c.estado, c.candidato, opcoes)
  assert.ok(d); assert.deepEqual(d.casa, [2, -6, -6.6, 0]) // Vale do rio, riacho 5 suave, semente 1
  const [w, h] = footprint(d.casa), f = faixa(c.candidato), curso = criarCurso(c.estado.track, c.candidato, opcoes)
  assert.ok(f.sobrepoe(d.casa[1], d.casa[2], w, h, 0), 'está dentro da faixa antiga de 12'); assert.ok(d.folgaDoRioLargo < 0)
  assert.equal(conflict(d.casa, c.estado.items, -1, c.estado.track), '', 'sem conflito de jogo (trilhos, peças, mesa)')
  assert.equal(sobrepoe(curso, d.casa[1], d.casa[2], w, h, 0.25), false); assert.ok(d.folgaDoRiacho >= 0.25 - 1e-9)
  for (const x of todos.slice(1)) { const q = demonstrarCasa(x.estado, x.candidato, opcoes); assert.ok(q && q.folgaDoRioLargo < 0 && q.folgaDoRiacho >= 0.25 - 1e-9, x.nome) }
})

test('consistência prévia × terreno × colisão × restauração, em todos os casos e nas três curvas', () => {
  for (const c of todos) for (const curva of [0, 1, 2]) {
    const r = conferirConsistencia(c.estado, c.candidato, { largura: 5, curva, semente: 3 })
    assert.ok(r.ok, `${c.nome} curva ${curva}: ${r.falhas?.join('; ')}`)
    assert.ok(r.amostras > 2500)
  }
})

test('custos: o riacho tem menos geometria que o rio largo atual, e o modo leve menos ainda', () => {
  for (const c of [todos[0], todos[1], todos[5]]) {
    const k = criarCurso(c.estado.track, c.candidato, { ...opcoes, curva: 2 }), m = custos(k)
    assert.ok(m.riacho.triangulos < m.rioLargoAtual.triangulos, `${c.nome}: ${JSON.stringify(m)}`)
    assert.ok(m.riachoLeve.triangulos < m.riacho.triangulos * 0.75 && m.riachoLeve.msPorAtualizacao <= m.riacho.msPorAtualizacao)
    assert.ok(m.riacho.msPorAtualizacao < 2 && m.solo > 100)
  }
})

test('contarPosicoes respeita trilhos, peças e a proibição; sem DOM', () => {
  const c = todos[3], tudo = contarPosicoes(c.estado.track, [], () => false, PECAS.casa), metade = contarPosicoes(c.estado.track, [], (x) => x > 0, PECAS.casa)
  assert.ok(metade < tudo * 0.55 && metade > 0)
  assert.ok(contarPosicoes(c.estado.track, [[PECAS.casa, 0, 0, 0]], () => false, PECAS.casa) < tudo)
  assert.ok(!/\bdocument\.|window\./.test(readFileSync(new URL('../src/comparar.mjs', import.meta.url), 'utf8')))
})
