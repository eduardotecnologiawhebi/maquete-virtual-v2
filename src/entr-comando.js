// Comandos dos trens: letras A a E na barra lateral e um cartão com velocidade, parar e destino do trem escolhido.
import { KMH, ROTUNDA } from './entr-sim.mjs'
const seguro = s => s.replace(/[<>&]/g, '')
export function criarComandos(sim, { focar, mudou, barra = document.querySelector('.cameraBar') }) {
  const caixa = document.createElement('section'); caixa.id = 'comando'; caixa.className = 'panel'; caixa.hidden = true; caixa.setAttribute('aria-label', 'Comandos do trem')
  caixa.innerHTML = `<div class="abas" role="group" aria-label="Trem">${sim.trens.map(t => `<button data-i="${t.i}" style="--c:${t.perfil.cor}" aria-label="${t.perfil.nome}">${t.id}</button>`).join('')}</div>
    <header><b class="letra"></b><div><strong></strong><small role="status"></small></div><button class="fechar" aria-label="Fechar comandos">×</button></header>
    <div class="veloc"><button class="menos" aria-label="Mais devagar">−</button><output></output><button class="mais" aria-label="Mais rápido">+</button><button class="pare"></button></div>
    <div class="ordens" role="group" aria-label="Destino"></div><div class="locos" role="group" aria-label="Locomotiva da rotunda" hidden></div>`
  document.body.append(caixa)
  const $ = s => caixa.querySelector(s), grupo = document.createElement('div'); grupo.className = 'lightTools trens'; grupo.setAttribute('role', 'group'); grupo.setAttribute('aria-label', 'Trens')
  let i = 0, chave = ''
  const lados = sim.trens.map(t => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t.id; b.style.setProperty('--c', t.perfil.cor); b.setAttribute('aria-label', 'Trem ' + t.id + ' · ' + t.perfil.nome); b.onclick = () => { if (t.i === i && !caixa.hidden) caixa.hidden = true; else { caixa.hidden = false; focar(t.i) } atualizar(true); mudou?.() }; grupo.append(b); return b })
  barra?.append(grupo)
  for (const b of caixa.querySelectorAll('.abas button')) b.onclick = () => focar(+b.dataset.i)
  $('.fechar').onclick = () => { caixa.hidden = true; atualizar(true); mudou?.() }
  const T = () => sim.trens[i], muda = d => { const t = T(); sim.velocidade(t.id, Math.round((t.vAlvo * KMH + d) / 5) * 5); if (t.parado) sim.parar(t.id, false); atualizar(true) }
  $('.menos').onclick = () => muda(-5); $('.mais').onclick = () => muda(5); $('.pare').onclick = () => { sim.parar(T().id); atualizar(true); mudou?.() }
  function atualizar(tudo = false) {
    lados.forEach((b, j) => { b.setAttribute('aria-pressed', String(j === i && !caixa.hidden)); b.classList.toggle('foco', j === i); b.classList.toggle('parou', sim.trens[j].parado) })
    if (caixa.hidden) return
    const t = T(), p = t.perfil
    const anda = t.v > .02; $('small').textContent = sim.local(t) + (anda && t.situacao === 'circulando' ? '' : ' · ' + t.situacao) + (anda ? ' · ' + Math.round(t.v * KMH) + '\u00a0km/h' : '')
    const k = [i, t.ordem, t.parado, Math.round(t.vAlvo * KMH), sim.podeTrocar, sim.dep.quem].join(); if (!tudo && k === chave) return; chave = k
    caixa.style.setProperty('--c', p.cor); $('.letra').textContent = p.id; $('strong').textContent = p.nome
    $('output').innerHTML = `<b>${Math.round(t.vAlvo * KMH)}</b> km/h`; $('.pare').textContent = t.parado ? 'Andar' : 'Parar'; $('.pare').classList.toggle('andar', t.parado); $('.menos').disabled = t.vAlvo * KMH <= 6.5; $('.mais').disabled = t.vAlvo * KMH >= p.max - .5
    for (const b of caixa.querySelectorAll('.abas button')) b.setAttribute('aria-pressed', String(+b.dataset.i === i))
    $('.ordens').replaceChildren(...p.ordens.map(([o, nome]) => { const b = document.createElement('button'); b.textContent = nome; b.setAttribute('aria-pressed', String(t.ordem === o)); b.onclick = () => { sim.ordenar(t.id, o); if (t.parado) sim.parar(t.id, false); atualizar(true); mudou?.() }; return b }))
    $('.locos').hidden = p.id !== 'E'
    if (p.id === 'E') $('.locos').replaceChildren(Object.assign(document.createElement('em'), { textContent: sim.podeTrocar ? 'Escolha a locomotiva' : 'Troca de locomotiva: só na rotunda' }), ...ROTUNDA.map(([, , nome], j) => { const b = document.createElement('button'); b.innerHTML = seguro(nome); b.disabled = !sim.podeTrocar && j !== sim.dep.quem; b.setAttribute('aria-pressed', String(sim.dep.quem === j)); b.onclick = () => { sim.trocarLocomotiva(j); atualizar(true); mudou?.() }; return b }))
  }
  return { caixa, atualizar, foco(n) { i = n; atualizar(true) }, abrir(v = caixa.hidden) { caixa.hidden = !v; atualizar(true); return v } }
}
