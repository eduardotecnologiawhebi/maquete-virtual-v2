import test from 'node:test'
import assert from 'node:assert/strict'
import { resumirMaquete, CATEGORIAS } from '../src/lista-loja.mjs'

const grupo = (lista, slug) => lista.find(g => g.slug === slug)
const linha = (g, nome) => g?.linhas.find(l => l.nome === nome)?.quantidade



test('Itens repetidos com giros e posições diferentes são somados por tipo', () => {
  const items = [[0, 1, 1, 0], [0, -9, 4, 3], [0, 0.5, 0.5, 1], [1, 2, 2, 0], [2, 3, 3, 2], [2, 4, 4, 0], [6, 0, 5, 1]]
  const lista = resumirMaquete({ engine: 0, cars: 1, items, track: {} })
  const veg = grupo(lista, 'vegetacoes-e-britas')
  assert.equal(linha(veg, 'Árvore'), 3)
  assert.equal(linha(veg, 'Pinheiro'), 1)
  const cons = grupo(lista, 'construcoes-prontas')
  assert.equal(linha(cons, 'Casa'), 2)
  assert.equal(linha(cons, 'Estação'), 1)
})

test('Caixa d’água, cerca e sinal apontam para categorias de ferreomodelismo HO', () => {
  const lista = resumirMaquete({ engine: 1, cars: 0, items: [[3, 0, 0, 0], [4, 1, 0, 0], [4, 2, 1, 2], [5, 0, 3, 0]], track: {} })
  assert.equal(linha(grupo(lista,'construcoes-em-kits'), 'Caixa d’água'), 1)
  assert.equal(linha(grupo(lista,'acessorios-e-ornamentos'), 'Cerca'), 2)
  assert.equal(linha(grupo(lista,'sinaleiros-postes-e-outros-ho'), 'Sinal'), 1)
  assert.ok(lista.every(g=>CATEGORIAS[g.slug]===g.titulo && /^[a-z0-9-]+$/.test(g.slug)))
})

test('Trilhos: sempre o circuito virtual e o desvio só quando existe', () => {
  const sem = grupo(resumirMaquete({ engine: 0, cars: 0, items: [], track: {} }), 'trilhos-e-acessorios')
  assert.deepEqual(sem.linhas, [{ nome: 'Circuito virtual', quantidade: 1 }])
  const com = grupo(resumirMaquete({ engine: 0, cars: 0, items: [], track: { siding: { start: 1, end: 2, side: 1 } } }), 'trilhos-e-acessorios')
  assert.deepEqual(com.linhas, [{ nome: 'Circuito virtual', quantidade: 1 }, { nome: 'Desvio virtual', quantidade: 1 }])
})

test('Não modifica os dados recebidos', () => {
  const entrada = { engine: 2, cars: 3, items: [[0, 1, 2, 3], [4, 5, 6, 7]], track: { siding: { start: 0, end: 4, side: -1 }, outro: [1, 2] } }
  const copia = structuredClone(entrada)
  resumirMaquete(entrada)
  assert.deepEqual(entrada, copia)
})

test('Saída com formato simples: strings, inteiros positivos, sem grupos vazios', () => {
  const lista = resumirMaquete({ engine: 0, cars: 2, items: [[0, 0, 0, 0], [6, 0, 0, 0]], track: { siding: {} } })
  for (const g of lista) {
    assert.deepEqual(Object.keys(g).sort(), ['linhas', 'slug', 'titulo'])
    assert.equal(typeof g.titulo, 'string')
    assert.ok(g.slug === null || typeof g.slug === 'string')
    assert.ok(g.linhas.length > 0)
    for (const l of g.linhas) {
      assert.deepEqual(Object.keys(l).sort(), ['nome', 'quantidade'])
      assert.equal(typeof l.nome, 'string')
      assert.ok(Number.isInteger(l.quantidade) && l.quantidade > 0)
    }
  }
  assert.ok(!JSON.stringify(lista).includes('<'))
  assert.ok(lista.every(g => g.slug === null || !g.slug.includes('/')))
})

test('Maquete de 240 objetos soma corretamente', () => {
  const items = []
  const esperado = new Array(7).fill(0)
  for (let i = 0; i < 240; i++) { const tipo = (i * 5 + 1) % 7; esperado[tipo]++; items.push([tipo, i * 0.37 - 40, (i % 17) - 8, i % 4]) }
  const lista = resumirMaquete({ engine: 2, cars: 5, items, track: { siding: {} } })
  const nomes = ['Árvore', 'Pinheiro', 'Casa', 'Caixa d’água', 'Cerca', 'Sinal', 'Estação']
  const todas = lista.flatMap(g => g.linhas)
  nomes.forEach((n, tipo) => assert.equal(todas.find(l => l.nome === n)?.quantidade, esperado[tipo], n))
  assert.equal(nomes.reduce((s, n) => s + todas.find(l => l.nome === n).quantidade, 0), 240)
})

