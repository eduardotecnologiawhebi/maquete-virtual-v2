import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
const SRC = new URL('../src/',import.meta.url).pathname

test('o diálogo recebe o nome da tela e libera a buzina',()=>{
  const m=readFileSync(join(SRC,'main.js'),'utf8')
  assert.ok(m.includes("dialog.setAttribute('aria-label',title)"))
  assert.ok(m.includes("releaseHorn();dialog.showModal()"))
})

test('foco visível global, botões de ícone com title, aria-pressed nos alternadores', () => {
  const css = readFileSync(join(SRC, 'style.css'), 'utf8'), main = readFileSync(join(SRC, 'main.js'), 'utf8'), pc = readFileSync(join(SRC, 'pair-controls.js'), 'utf8')
  assert.match(css, /:focus-visible\{outline:3px solid #65c7ff/); assert.match(css, /pairButtons:not\(:hover\):not\(:has\(:focus-visible\)\)/)
  assert.match(main, /button\.setAttribute\('aria-label',button\.title\)/); assert.match(pc, /setAttribute\('aria-pressed',String\(follow\)\)/)
  assert.match(main, /hornKey=e=>e\.code==='KeyB'\|\|e\.target===horn&&\['Space','Enter'\]/, 'buzina também por teclado (B, Espaço, Enter)')
})

test('recupera o foco na troca do conteúdo do diálogo', () => {
  const m = readFileSync(join(SRC, 'main.js'), 'utf8'); const show = m.slice(m.indexOf('function show('), m.indexOf("click('close'"))
  assert.ok(/dialog.contains/.test(show) && /\.focus\(/.test(show))
})
