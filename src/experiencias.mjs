import {simDuplo} from './ultrapassagens.mjs'
import {statusDeTrens} from './explicar.mjs'
// Galeria "Maquetes prontas": mapas de dois trens, controlador isolado e adaptador para traffic-view.js.
// Só dados e funções: nenhum acesso a DOM, localStorage, loja ou rede. O DOM/Three real é injetado por quem integra (main.js / view.js).
//   cartoesHTML()                    → HTML dos cartões (para gallery() concatenar ANTES dos exemplos salvos)
//   miniaturaSVG(mapa)               → SVG do circuito (trilhos extras e desvio incluídos)
//   experienciaDoHash(hash)          → 'blocos' | 'encontro' | 'ultrapassagens' | null           (location.hash === '#blocos' …)
//   criarControlador({ id, criarSimulacao, criarCabine, criarSinais, aoVoltar, aoTrocar })
//        .acoes: pausar() continuar() alternarPausa() camera() trem() reiniciar() voltar()   ·   .quadro(dtReal) → estado para a UI
//   criarVistaExperiencia({ cena, cache, criarObjeto, sim, ... })  → { paused, focus, frame(dt, lamps), remove() }   (mesma forma de trafficView)
import { criarMapa, MAPAS } from './mapas.mjs'
import { criarSimulacao as simBlocos } from './blocos.mjs'
import { criarSimulacao as simEncontro } from './encontro.mjs'
import { criarCabine } from './cabine.mjs'
import { poses } from './poses.mjs'
import { viasParaPoses } from './mapas.mjs'

export const EXPERIENCIAS = Object.freeze([
  Object.freeze({ id: 'blocos', hash: '#blocos', titulo: 'Expresso e cargueiro', resumo: 'Dois trens na mesma direção, em velocidades diferentes. O cargueiro entra no desvio e o expresso passa.', detalhe: 'Oval ampliada · 2 trens · desvio real' }),
  Object.freeze({id:'ultrapassagens',hash:'#ultrapassagens',titulo:'Expresso · Duas estações',resumo:'Comande as ultrapassagens, escolha a volta curta ou o viaduto longo e pare o cargueiro na doca.',detalhe:'Grande · 2 estações · terminal de carga · túnel · viaduto'}),
  Object.freeze({ id: 'encontro', hash: '#encontro', titulo: 'Encontro na serra', resumo: 'Duas linhas paralelas, sentidos opostos. Você começa na cabine e vê o outro trem passar logo no início.', detalhe: 'Mapa grande · 2 trens · trecho único' })
])
const FABRICAS = Object.freeze({ blocos: simBlocos, encontro: simEncontro, ultrapassagens:()=>simDuplo(criarMapa('ultrapassagens')) })
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const f = n => (Math.round(n * 10) / 10).toString()

export function experienciaDoHash(hash) { const h = String(hash ?? '').replace(/^#/, ''); return EXPERIENCIAS.some(e => e.id === h) ? h : null }

const pts = (path, passo) => path.filter((_, i) => i % passo === 0 || i === path.length - 1).map(p => f(p[0]) + ',' + f(p[1])).join(' ')
export function miniaturaSVG(mapa) {
  const { x, z } = mapa.track.board
  const itens = mapa.items.map(([k, a, b]) => `<circle cx="${a}" cy="${b}" r="${k < 2 ? 0.65 : 1}" fill="${k < 2 ? '#88b86a' : '#eca67b'}"/>`).join('')
  const principal = `<polygon points="${pts(mapa.track.base?.path||mapa.track.path, 5)}" stroke="#f4edd9" stroke-width="1.2" fill="none"/>`
  const extras = (mapa.viasExtras || []).map(v => `<polyline points="${pts(v.path, 5)}" stroke="#e9c46a" stroke-width="1.2" fill="none"/>`).join('')
  const desvio = mapa.track.siding ? `<polyline points="${pts(mapa.track.siding.path.slice(0, mapa.track.siding.path.length), 4)}" stroke="#e9c46a" stroke-width="1.2" fill="none"/>` : ''
  const rio=mapa.river?.rio
  const agua=mapa.river?.curso?`<polygon points="${pts(mapa.river.curso.poligonos.agua,4)}" fill="#398da5"/>`:rio?`<polyline points="${rio.de.join(',')} ${rio.ate.join(',')}" stroke="#398da5" stroke-width="12"/>`:''
  const longo = mapa.longo ? `<polyline points="${mapa.longo.amostras.filter((_, i) => i % 6 === 0).map(p => f(p[0]) + ',' + f(p[2])).join(' ')}" stroke="#7fb7ff" stroke-width="1.3" fill="none"/>` : ''
  const terminal = mapa.terminal ? `<rect x="-24" y="32.6" width="48" height="3.6" fill="#a14a34"/>` : ''
  return `<svg aria-hidden="true" viewBox="${-x} ${-z} ${2 * x} ${2 * z}">${agua}${itens}${principal}${desvio}${extras}${longo}${terminal}</svg>`
}

let cards
export function cartoesHTML() {
  return cards??=EXPERIENCIAS.map(e => { const mapa = criarMapa(e.id); return `<a class="example experiencia" href="${e.hash}" data-experiencia="${e.id}">${miniaturaSVG(mapa)}<span>${esc(e.titulo)}<small>${esc(e.resumo)}</small><small>${esc(e.detalhe)}</small></span></a>` }).join('')
}

export const ACOES = Object.freeze(['pausar', 'continuar', 'camera', 'trem', 'reiniciar', 'voltar', 'pedirPercurso', 'confirmarPercurso', 'cancelarPercurso'])
const CICLO = ['cabine', 'externa', 'lateral', 'cauda', 'mapa']

export function criarControlador({ id, criarSimulacao = FABRICAS[id], criarCabineFn = criarCabine, criarSinais = null, aoVoltar = () => {}, aoTrocar = () => {} } = {}) {
  if (!FABRICAS[id]) throw new RangeError(`experiência desconhecida: ${String(id)}`)
  const sim = criarSimulacao(), cab = criarCabineFn(sim), sinais = criarSinais ? criarSinais(sim.mapa) : null
  let installedSignals=sinais, reinicios=0
  let modoIdx = 0, viva = true, ultimo = null
  const ativa = () => { if (!viva) throw new Error('controlador encerrado') }
  const acoes = {
    pausar() { ativa(); sim.pausar(true); aoTrocar('pausa', true); return true },
    continuar() { ativa(); sim.pausar(false); aoTrocar('pausa', false); return false },
    alternarPausa() { return sim.obterEstado().pausado ? acoes.continuar() : acoes.pausar() },
    camera(destino) { ativa(); modoIdx = CICLO.includes(destino)?CICLO.indexOf(destino):(modoIdx + 1) % CICLO.length; cab.modo(CICLO[modoIdx]); aoTrocar('camera', CICLO[modoIdx]); return CICLO[modoIdx] },
    trem() { ativa(); const novo = cab.seguindo === 'A' ? 'B' : 'A'; cab.seguir(novo); cab.modo(CICLO[modoIdx]); aoTrocar('trem', novo); return novo },
    reiniciar() { ativa(); sim.reiniciar(); reinicios++; cab.seguir('A'); modoIdx = 0; cab.modo('cabine'); aoTrocar('reiniciar', null); return true },
    // Percurso em oito (só no 'encontro'): pedir → confirmar | cancelar. Confirmar reinicia a viagem no outro percurso e mantém câmera e foco.
    pedirPercurso(modo) { ativa(); if (!sim.pedirPercurso) return null; const r = sim.pedirPercurso(modo ?? (sim.percurso === 'oito' ? 'original' : 'oito')); aoTrocar('percurso-pedido', r.pendente); return r },
    cancelarPercurso() { ativa(); const r = sim.cancelarPercurso?.() ?? false; if (r) aoTrocar('percurso-pedido', null); return r },
    confirmarPercurso() { ativa(); if (!sim.confirmarPercurso) return null; const r = sim.confirmarPercurso(); if (r.ok) { reinicios++; aoTrocar('percurso', r.modo) } return r },
    voltar() { ativa(); acoes.encerrar(); aoVoltar(); return true },
    encerrar() { if (!viva) return; viva = false; installedSignals?.liberar?.() }
  }
  return {
    id, sim, cabine: cab, acoes, get reinicios(){return reinicios},
    get percurso() { return sim.percurso ?? null }, get percursoPendente() { return sim.pendente ?? null },
    get sinais(){return installedSignals},
    set sinais(next){installedSignals?.liberar();installedSignals=next},
    get viva() { return viva },
    rotulos() { const e = sim.obterEstado(); return { pausar: e.pausado ? 'Continuar' : 'Pausar', camera: 'Câmera: ' + CICLO[modoIdx], trem: 'Trem ' + (cab.seguindo === 'A' ? 'B' : 'A'), reiniciar: 'Recomeçar', voltar: 'Voltar aos mapas', percurso: sim.percurso ? 'Em oito' : null, percursoLigado: sim.percurso === 'oito' } },
    quadro(dtReal) { ativa(); sim.atualizar(dtReal); const e = sim.obterEstado(); installedSignals?.atualizar(e); ultimo = cab.atualizar(dtReal, e); return { estado: e, cabine: ultimo } }
  }
}

// Mesma forma de trafficView(scene,cache,vias,types,engine,status): objetos da cena criados por `criarObjeto(motor, indiceDoVagao, tanque)` (models.train),
// cache de peças reaproveitado entre execuções, e `frame(dt, lamps)` que devolve o objeto da locomotiva focada. Em 1×: o chamador passa dt real (sem ×3).
export function criarVistaExperiencia({ cena, cache = new Map(), criarObjeto, controlador, status = null, listarVagoes }) {
  if (!cena?.add || typeof criarObjeto !== 'function' || !controlador || typeof listarVagoes !== 'function') throw new TypeError('cena, criarObjeto, controlador e listarVagoes são obrigatórios')
  const mapa = controlador.sim.mapa
  let viasMapa = null, vias = null // as rotas seguem o percurso ativo (o 'encontro' pode trocar para o oito, com outro sim.mapa)
  const viasAtuais = () => { const m = controlador.sim.mapa; if (m !== viasMapa) { viasMapa = m; vias = viasParaPoses(m) } return vias }
  function unidade(t,car,i){
    const chave = `${mapa.id}-${t.id}-${car ? i + car.tipo : 'loco' + t.motor}`
    if (!cache.has(chave)) cache.set(chave, criarObjeto(t.motor, i - 1, car?.argumentosTrain?.tanker))
    const obj = cache.get(chave); cena.add(obj); if (!i && obj.userData?.lamps) obj.userData.lamps.visible = true; return obj
  }
  const grupos = mapa.trens.map(t => [null,...listarVagoes(t.composicao)].map((car,i)=>unidade(t,car,i)))
  function sincronizar(t,j){
    const grupo=grupos[j]
    if(grupo.length===1+t.composicao.length)return
    while(grupo.length>1+t.composicao.length)cena.remove(grupo.pop())
    const carros=listarVagoes(t.composicao)
    while(grupo.length<=carros.length){
      const obj=unidade(t,carros[grupo.length-1],grupo.length)
      obj.userData?.suspensao?.limpar()
      grupo.push(obj)
    }
  }
  let ultimoTexto = ''
  return {
    paused: false, focus: 0, grupos,
    frame(dt, lamps = []) {
      const { estado, cabine: q } = controlador.quadro(this.paused ? 0 : dt)
      this.quadro=q;this.estado=estado
      if(mapa.patios)mapa.trens.forEach(sincronizar)
      mapa.trens.forEach((t, j) => { for (const u of (q.posicoes?.[t.id]??poses(viasAtuais(), estado, t.id, t.composicao)).unidades) { const o = grupos[j][u.indice]; o.position.set(u.x, u.y ?? 0, u.z); o.rotation.order = 'YZX'; o.rotation.y = u.rotacaoY; o.rotation.z = -(u.inclinacao ?? 0) } })
      for (const m of q.mudancas) { const o = grupos[mapa.trens.findIndex(t => t.id === m.trem)]?.[m.indice]; if (o) o.visible = m.visivel }
      const ag = estado.agulhas; lamps.forEach((l, i) => { const g = ag[i]; if (g && l?.material?.color) l.material.color.setHex(g.posicao === 'principal' || g.posicao === 'A' ? 0x47ff93 : 0xffbe14) })
      const texto = statusDeTrens(estado, controlador.sim.mapa)
      if (status && texto !== ultimoTexto) { ultimoTexto = texto; status.textContent = texto }
      this.focus = mapa.trens.findIndex(t => t.id === q.seguindo)
      return grupos[this.focus][0]
    },
    remove() { grupos.flat().forEach(o => cena.remove(o)) }
  }
}

export const EXEMPLOS_INTEGRACAO = Object.freeze({
  'gallery.js': `// topo: import {cartoesHTML} from './experiencias/experiencias.mjs'
// em gallery(): troque o return por
return '<p>Os mapas abrem nesta aba. Sua maquete salva só será substituída se você confirmar em Salvar.</p>'+cartoesHTML()+rows.join('')+'<a class="yellow" href="#serra">Testar túnel e desvio</a>'`,
  'main.js': `// junto de const demo=location.hash==='#serra' :
import {experienciaDoHash,criarControlador} from './experiencias/experiencias.mjs'
const experiencia=experienciaDoHash(location.hash)   // 'blocos' | 'encontro' | 'ultrapassagens' | null
// guest deve ser true para essas hashes (não lê nem grava o projeto salvo): let guest=riverDemo||demo||experiencia||location.hash.startsWith('#m=')
// após criar a view: if(experiencia)view.experiencia(experiencia,{aoVoltar:()=>{location.hash='';location.reload()}})
// os botões Pausar/Continuar, Câmera, Trem A/B, Recomeçar e Voltar chamam controlador.acoes.* (ver rotulos())`,
  'view.js': `// em createView(): reaproveite scene, renderer, cache e o laço existente; NÃO crie outro renderer.
experiencia(id,{aoVoltar}){
  const controlador=criarControlador({id,aoVoltar,criarSinais:m=>criarSinais(m)})
  const vista=criarVistaExperiencia({cena:scene,cache,criarObjeto:train,controlador,status:statusEl,listarVagoes})
  // no laço de animação (1×): const head=vista.frame(dt,lamps); a câmera usa controlador.cabine (quadro.camera.posicao/alvo/fov)
  return {pause:()=>{vista.paused=!vista.paused;return vista.paused},camera:()=>controlador.acoes.camera(),stop:()=>{vista.remove();controlador.acoes.encerrar()}}
}`
})
export { MAPAS }
