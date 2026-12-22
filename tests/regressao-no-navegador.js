// Regressão "o projeto salvo não muda quando se usa os mapas de dois trens".
// COMO USAR (só em origem de teste, ex.: servidor local de dist/ em 127.0.0.1:4174; NUNCA no perfil real do Eduardo):
//   1. abrir http://127.0.0.1:4174/#mapas num perfil limpo; colar este arquivo no console; ele GRAVA um projeto FICTÍCIO
//      (o exemplo "Vale do rio" da galeria, vindo do próprio link da página) e imprime o instantâneo.
//   2. rodar  await passo2()  em /#blocos e depois em /#encontro (cada um recarrega a página; recole o arquivo e chame passo2() de novo).
//   3. abrir / (editor) e rodar  passo3()  .
// Cada passo compara com o instantâneo em sessionStorage['__snap'] e devolve as chaves que mudaram. Esperado: {} (e só 'cordeiros:graficos:v1' pode aparecer como NOVA/ALTERADA quando se muda a qualidade).
const w = ms => new Promise(r => setTimeout(r, ms)), $ = id => document.getElementById(id)
const dif = () => { const s = JSON.parse(sessionStorage.getItem('__snap') || '{}'), ch = {}; for (const k of new Set([...Object.keys(s), ...Object.keys(localStorage)])) { const a = s[k] ?? null, b = localStorage.getItem(k); if (a !== b) ch[k] = a === null ? 'NOVA' : b === null ? 'REMOVIDA' : 'ALTERADA' } return ch }
window.passo1 = () => { const h = [...document.querySelectorAll('a.example')].map(a => a.getAttribute('href')).find(x => x.startsWith('#m=')); localStorage.clear(); localStorage.setItem('cordeiros:serra:v1', h.slice(3)); sessionStorage.setItem('__snap', JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])))); return { gravado: h.slice(3).length + ' caracteres' } }
window.passo2 = async () => {
  await w(1200); const r = {}
  $('pairSwitch').click(); await w(250); $('pairCamera').click(); await w(250); document.querySelector('.vistaMenu [aria-label="Lateral"]').click(); await w(250); $('pairPause').click(); await w(300); $('pairPause').click(); await w(250); $('pairAgain').click(); await w(500)
  $('pairConfig').click(); await w(300); const rt = document.querySelector('[data-rate]'); rt.value = '20'; rt.dispatchEvent(new Event('input', { bubbles: true })); await w(200)
  r.depoisDeUsar = dif()
  $('pairGraphics').click(); await w(300); const alto = [...document.querySelectorAll('#content button')].find(b => b.textContent.startsWith('Alto')); alto?.click(); await w(400)
  r.depoisDeMudarQualidade = dif(); r.chaves = Object.keys(localStorage).sort(); return r
}
window.passo3 = async () => { await w(1200); return { editorAbriu: !document.body.innerText.includes('Não foi possível ler'), hash: location.hash, diferencas: dif() } }
console.log('passo1/passo2/passo3 prontos')
