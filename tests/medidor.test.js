import test from 'node:test'
import assert from 'node:assert/strict'
import { criarMedidor, resumir, ligado, instalar } from '../src/medidor.mjs'

const alimentar = (m, dts, t0 = 1000, opc = {}) => { let t = t0; m.registrar(t, opc); for (const d of dts) { t += d; m.registrar(t, opc) } return t }

test('mediana e p95 de amostras conhecidas (interpolação linear)', () => {
  const r = resumir([...Array(100)].map((_, i) => i + 1)) // 1..100
  assert.equal(r.n, 100); assert.equal(r.medianaMs, 50.5); assert.equal(r.p95Ms, 95.05); assert.equal(r.maxMs, 100)
  assert.deepEqual(resumir([]), { n: 0, medianaMs: null, p95Ms: null, maxMs: null })
  assert.equal(resumir([16.7]).medianaMs, 16.7)
})

test('quadros regulares com alguns lentos: a mediana ignora os lentos e o p95 os mostra', () => {
  const m = criarMedidor(), dts = [...Array(95)].map(() => 16.7).concat([...Array(5)].map(() => 80)); alimentar(m, dts)
  const r = m.resumo(); assert.equal(r.n, 100); assert.equal(r.medianaMs, 16.7); assert.ok(r.p95Ms >= 16.7 && r.p95Ms <= 80); assert.equal(r.maxMs, 80)
})

test('pausa: intervalos com ativo:false não entram, e os 2 quadros seguintes à retomada são descartados', () => {
  const m = criarMedidor(); let t = alimentar(m, Array(10).fill(16.7)) // 10 amostras
  for (let i = 0; i < 30; i++) { t += 16.7; m.registrar(t, { ativo: false }) }
  for (let i = 0; i < 5; i++) { t += 16.7; m.registrar(t) } // 1º registra só o ponto de partida; 2 descartados; restam 2
  const r = m.resumo(); assert.equal(r.ignorados.pausa, 30); assert.equal(r.n, 12, '10 antes + 2 depois (de 5 quadros: 1 ponto de partida, 2 descartados, 2 válidos)')
})

test('aba oculta: o salto de volta (segundos) nunca vira amostra', () => {
  const m = criarMedidor(); let t = alimentar(m, Array(20).fill(16.7))
  m.registrar(t += 16.7, { oculta: true }); t += 8000; m.registrar(t); m.registrar(t += 16.7); m.registrar(t += 16.7); m.registrar(t += 16.7); m.registrar(t += 16.7)
  const r = m.resumo(); assert.equal(r.maxMs, 16.7); assert.equal(r.ignorados.oculta, 1)
})

test('quadro isolado acima do limite (250 ms) é contado como salto, não como amostra', () => {
  const m = criarMedidor(); alimentar(m, [16.7, 16.7, 400, 16.7, 16.7]); const r = m.resumo(); assert.equal(r.ignorados.salto, 1); assert.equal(r.maxMs, 16.7); assert.equal(r.n, 4)
})

test('janela limitada: só as últimas N amostras (memória constante)', () => {
  const m = criarMedidor({ maxAmostras: 50 }); alimentar(m, Array(200).fill(20)); assert.equal(m.resumo().n, 50)
  alimentar(m, Array(50).fill(30), 100000); assert.equal(m.resumo().medianaMs, 30)
})

test('desligado por padrão: só liga com ?medir=1; instalar() sem a flag não toca em nada', () => {
  assert.equal(ligado(''), false); assert.equal(ligado('?x=1'), false); assert.equal(ligado('?medir=0'), false); assert.equal(ligado('?medir=1'), true); assert.equal(ligado('?a=1&medir=1'), true)
  let tocou = false; const doc = new Proxy({}, { get() { tocou = true; return () => {} } })
  assert.equal(instalar({ documento: doc, search: '' }), null); assert.equal(tocou, false)
})

test('sem telemetria: o código-fonte não usa rede, armazenamento nem cookies', async () => {
  const { readFileSync } = await import('node:fs'); const s = readFileSync(new URL('../src/medidor.mjs', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '')
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|document\.cookie|indexedDB/.test(s))
  assert.ok(!/\bfps\b/i.test(s), 'nada é apresentado como FPS')
})

test('texto exibido usa ms, não FPS', () => { const m = criarMedidor(); alimentar(m, Array(10).fill(16.7)); assert.match(m.texto(), /mediana 16\.7 ms · p95 16\.7 ms/); assert.equal(criarMedidor().texto(), 'quadro: sem amostras') })

test('a tela separa os perfis e não mede o intervalo da aba escondida',()=>{
  const el={setAttribute(){}}
  const documento={body:{append(){}},createElement:()=>el,addEventListener(_,fn){this.ocultar=fn}}
  const medir=instalar({documento,search:'?medir=1'})
  for(let i=0;i<=1000;i+=20)medir(i,true,'Alto')
  assert.match(el.textContent,/Alto · Mediana 20 ms/)
  documento.hidden=true
  documento.ocultar()
  documento.hidden=false
  medir(5000,true,'Alto')
  assert.doesNotMatch(el.textContent,/>250/)
  medir(5100,true,'Leve')
  assert.match(el.textContent,/Leve · Coletando/)
})
