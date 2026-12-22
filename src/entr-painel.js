// Central de tráfego: mapa ao vivo do Grande Entroncamento, escolha de via, velocidade e parada de cada trem.
import * as G from './entr-geo.mjs'
import { KMH } from './entr-sim.mjs'
const NS = 'http://www.w3.org/2000/svg', X0 = -72, Z0 = -46, W = 156, H = 102
const cam = P => { let d = ''; for (let i = 0; i < P.length; i += 6) d += (i ? 'L' : 'M') + P[i][0].toFixed(1) + ' ' + P[i][2].toFixed(1); const u = P.at(-1); return d + 'L' + u[0].toFixed(1) + ' ' + u[2].toFixed(1) }
const el = (n, a, pai) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); pai?.append(e); return e }
export function criarCentral(sim, { focar, mudou }) {
  const raiz = document.createElement('section'); raiz.id = 'central'; raiz.className = 'panel'; raiz.hidden = true; raiz.setAttribute('aria-label', 'Central de tráfego')
  raiz.innerHTML = `<header><strong>Central de tráfego</strong><button id="centralFechar" aria-label="Fechar">×</button></header><svg viewBox="${X0} ${Z0} ${W} ${H}" role="img" aria-label="Mapa ao vivo das vias e dos quatro trens"></svg><p>Toque em um trem para segui-lo. Toque em uma via da Central para mandar o trem para ela na próxima volta.</p><div class="linhas"></div>`
  const svg = raiz.querySelector('svg'), vias = {}, bolas = {}
  const m = G.LAGO; el('ellipse', { cx: m.x, cy: m.z, rx: m.rx, ry: m.rz, fill: '#2f6f86', opacity: .55 }, svg)
  for (const t of G.PATIO) el('path', { d: cam(t.pontos), class: 'via patio' }, svg)
  el('path', { d: cam(G.LIGACAO.pontos), class: 'via patio' }, svg); el('path', { d: cam(G.ACESSO.pontos), class: 'via patio' }, svg)
  el('circle', { cx: G.GIRADOR.x, cy: G.GIRADOR.z, r: G.GIRADOR.raio, class: 'via patio' }, svg)
  for (const [id, t] of Object.entries(G.TRECHOS)) vias[id] = el('path', { d: cam(t.pontos), class: 'via' }, svg)
  const nome = (x, z, s, a = 'middle') => { const t = el('text', { x, y: z, 'text-anchor': a }, svg); t.textContent = s }
  nome(-4, -40, 'Vale Verde'); nome(-22, -25, 'Alto da Serra'); nome(0, 25.5, 'Estação Central'); nome(-29, 23, 'Depósito'); nome(79, -34, 'Pátio'); nome(26, -7, 'Lago')
  // botões de via na Central
  const botoes = []
  for (const [via, z, n] of [['I2', 29.8, 4], ['I1', 33.4, 3], ['O1', 36, 1], ['O2', 39.6, 2]]) {
    const g = el('g', { class: 'agulha', tabindex: 0, role: 'button', 'aria-label': 'Via ' + n + ' da Central' }, svg); el('rect', { x: -9, y: z - 1.6, width: 18, height: 3.2, rx: 1.6 }, g); const t = el('text', { x: 0, y: z + .9, 'text-anchor': 'middle' }, g); t.textContent = 'Via ' + n
    const usa = () => { // trens que podem usar esta via; alterna quem a pediu
      const cand = sim.trens.filter(q => q.perfil.volta?.find(Array.isArray)?.includes(via)), fora = cand.find(q => sim.central[q.id] !== via)
      if (fora) sim.escolher(fora.id, via); else if (cand[0]) sim.escolher(cand[0].id, cand[0].perfil.volta.find(Array.isArray).find(v => v !== via))
      atualizar(); mudou?.()
    }
    g.onclick = usa; g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); usa() } }; botoes.push([via, g])
  }
  const linhas = raiz.querySelector('.linhas')
  for (const t of sim.trens) {
    const g = el('g', { class: 'bola', role: 'button', 'aria-label': 'Seguir ' + t.perfil.nome }, svg); el('path', { class: 'corpo', stroke: t.perfil.cor }, g); el('circle', { r: 2.9, fill: t.perfil.cor }, g); const x = el('text', { 'text-anchor': 'middle', y: 1.25 }, g); x.textContent = t.id; g.onclick = () => { focar(t.i); atualizar() }; bolas[t.id] = g
    const d = document.createElement('div'); d.innerHTML = `<button class="quem" style="--c:${t.perfil.cor}"><b>${t.id}</b><span>${t.perfil.nome}<small></small></span></button><input type="range" min="4" max="${t.perfil.max}" value="${t.perfil.v}" aria-label="Velocidade do ${t.perfil.nome}"><button class="pare"></button>`
    d.querySelector('.quem').onclick = () => { focar(t.i); atualizar() }; d.querySelector('input').oninput = e => { sim.velocidade(t.id, +e.target.value); atualizar() }; d.querySelector('.pare').onclick = () => { sim.parar(t.id); atualizar(); mudou?.() }; linhas.append(d); t._linha = d
  }
  raiz.querySelector('#centralFechar').onclick = () => { raiz.hidden = true; mudou?.() }
  document.body.append(raiz)
  let foco = 0
  const cores = Object.fromEntries(sim.trens.map(t => [t.id, t.perfil.cor]))
  function atualizar() {
    if (raiz.hidden) return
    for (const [id, p] of Object.entries(vias)) { const d = sim.dono[id]; p.style.stroke = d ? cores[d] : ''; p.classList.toggle('presa', !!d) }
    for (const [via, g] of botoes) { const q = sim.trens.find(t => sim.central[t.id] === via && t.perfil.volta.find(Array.isArray)); g.classList.toggle('ativa', !!q); g.style.setProperty('--c', q ? q.perfil.cor : '#5d6468') }
    for (const t of sim.trens) {
      const pts = []; for (let u = 0; u <= t.comprimento; u += 3) { const [T, s] = sim.onde(t, u), p = G.ponto(T, s); pts.push(p[0].toFixed(1) + ' ' + p[2].toFixed(1)) }
      const g = bolas[t.id], [cx, cy] = pts[0].split(' '); g.querySelector('.corpo').setAttribute('d', 'M' + pts.join('L')); g.querySelector('circle').setAttribute('cx', cx); g.querySelector('circle').setAttribute('cy', cy); const x = g.querySelector('text'); x.setAttribute('x', cx); x.setAttribute('y', +cy + 1.3)
      g.classList.toggle('foco', t.i === foco)
      const d = t._linha; d.classList.toggle('foco', t.i === foco); d.querySelector('small').textContent = t.situacao + ' · ' + Math.round(t.v * KMH) + ' km/h'; const b = d.querySelector('.pare'), s = t.parado ? 'Andar' : 'Parar'; if (b.textContent !== s) b.textContent = s
    }
  }
  return { raiz, atualizar, foco(i) { foco = i; atualizar() }, alternar() { raiz.hidden = !raiz.hidden; atualizar(); return !raiz.hidden } }
}
