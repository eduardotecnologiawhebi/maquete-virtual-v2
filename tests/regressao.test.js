import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const SRC = new URL('../src/', import.meta.url).pathname
const ler = f => readFileSync(SRC + f, 'utf8')

// Teste estático e reproduzível (sem navegador): garante o contrato que o teste de navegador (regressao-no-navegador.js) confirmou ao vivo.
test('o mapa de dois trens roda em modo convidado: nunca grava a chave do projeto', () => {
  const main = ler('main.js')
  assert.match(main, /if\(guest&&!manual\)return/, 'save() sem clique manual não grava em convidado')
  assert.match(main, /experienciaDoHash\(location\.hash\)/)
  const gravacoes = [...main.matchAll(/localStorage\.setItem\(([^,]+),/g)].map(m => m[1])
  assert.deepEqual(gravacoes.sort(), ['key', 'volumeKey'], 'main.js só grava o projeto (key) e o volume')
  const e = ler('experiencias.mjs'); assert.ok(!/localStorage|sessionStorage/.test(e.replace(/\/\/.*$/gm, '')), 'a lógica dos mapas não toca em armazenamento')
})

test('preferência gráfica e dados do mapa ficam em chaves separadas e só o clique manual em Salvar grava o projeto', () => {
  const q = ler('quality.js'), v = ler('view.js'), main = ler('main.js')
  const chaveGraficos = q.match(/qualityKey\s*=\s*'([^']+)'/)[1], chaveProjeto = main.match(/const key\s*=\s*'([^']+)'/)?.[1] ?? main.match(/key\s*=\s*'(cordeiros:serra:v2)'/)?.[1]
  assert.equal(chaveGraficos, 'cordeiros:graficos:v1'); assert.equal(chaveProjeto, 'cordeiros:serra:v2'); assert.notEqual(chaveGraficos, chaveProjeto)
  assert.match(v, /localStorage\.setItem\(qualityKey,quality\.mode\)/)
  assert.ok(!/encode\(state\)/.test(v), 'view.js não serializa o projeto')
  assert.match(main, /click\('replace',\(\)=>\{dialog\.close\(\);save\(true\)\}\)/, 'substituir exige confirmação em diálogo')
})

test('o script de navegador usa só dados fictícios da galeria e nunca lê a chave do projeto para fora', () => {
  const s = readFileSync(new URL('./regressao-no-navegador.js', import.meta.url), 'utf8')
  assert.match(s, /a\.example/); assert.match(s, /localStorage\.clear\(\)/); assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|document\.cookie/.test(s))
})
