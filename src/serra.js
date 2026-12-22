// Serra das Pontes · cena e controles. Passeio fixo, independente do editor e do salvamento.
// A cena só é construída ao entrar na rota (start.js importa este módulo sob demanda).
import * as T from 'three'
import {parts, train} from './models.js'
import {criarPonte} from './ponte.js'
import {criarSinal} from './sinal.js'
import {horario} from './horario.mjs'
import {menuVista,cameraBar, barraLuz, modos} from './camera-bar.js'
import {icon} from './icons.js'
import {gallery} from './gallery.js'
import {qualityControl, profiles, qualityKey, resolution, htmlOpcoes} from './quality.js'
import * as G from './serra-geo.mjs'
import {criarSimulacao, COMPOSICAO, PERFIS, fumacaAtiva} from './serra-sim.mjs'
import {texturas} from './serra-textura.js'
import {construirTerreno, construirVia, construirPilares, construirRiacho} from './serra-cena.js'
import {construirVegetacao, construirEstacao} from './serra-obras.js'
import {construirVila} from './serra-vila.js'
import {relogio, perto, definirHora, definirDetalhe, garantir} from './acervo.js'
import {mostrarProduto} from './cartao.js'
import {lerFrota, salvarFrota, menuFrota} from './frota.js'
import {openShop} from './shop.js'
import {engines} from './models.js'
import {cab} from './cab.js'
import {criarPainel} from './painel.js'
import rolling from './rodagem.mp3'
import wheelHits from './rodas.mp3'
import {railwayAudio} from './sound.js'
import {criarSom, sobreAPonte} from './serra-som.mjs'
import {criarBalancoSerra} from './serra-balanco.mjs'
import {criarMiniatura, focoMiniatura} from './miniatura.js'
import {criarFumaca} from './escape.mjs'
import {definirDetalheObra} from './texturas-obra.js'

export const KMH = 10.8 // 1 unidade/s = 3 m/s
const NOMES = {cabine: 'Cabine', externa: 'Acompanhar', lateral: 'Lateral', cauda: 'Último vagão', mapa: 'Vista aérea'}
const mod = (a, m) => ((a % m) + m) % m
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const volumeKey = 'cordeiros:volume:v1' // preferência do navegador, a mesma da maquete principal

export function serra() {
  const el = id => document.getElementById(id)
  const q = new URLSearchParams(location.search)
  document.body.classList.add('pairMode', 'serraMode')
  document.title = 'Serra das Pontes · Cordeiro’s'
  const canvas = el('world')
  canvas.setAttribute('aria-label', 'Maquete virtual Serra das Pontes')
  for (const s of ['main', 'nav', '#save', '#share']) document.querySelector(s)?.setAttribute('hidden', '')
  el('scene').innerHTML = icon('tracks') + 'Maquetes'
  const dialog = document.querySelector('dialog')
  const abrir = (titulo, html) => { dialog.querySelector('h2').textContent = titulo; el('content').innerHTML = html; if (!dialog.open) dialog.showModal() }
  el('scene').onclick = () => abrir('Maquetes prontas', gallery())
  el('close').onclick = () => dialog.close()
  el('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()

  let saved = null
  try { saved = localStorage.getItem(qualityKey) } catch {}
  const touch = matchMedia('(pointer:coarse)').matches
  const quality = qualityControl(saved, touch)
  const renderer = new T.WebGLRenderer({canvas, antialias: false})
  const miniatura = criarMiniatura(renderer) // perfil Alto: desfoque de foco raso (como view.js) e bordas suavizadas por MSAA
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(42, 1, 0.1, 1800)
  scene.background = new T.Color(0xc7dded)
  scene.fog = new T.Fog(0xd4dfe0, 150, 340)
  const sun = new T.DirectionalLight(0xffedcf, 2.7), sky = new T.HemisphereLight()
  let sunOffset = new T.Vector3(-24, 31, 7), dirty = true
  scene.add(sun, sun.target, sky)
  let luzesProntas = false
  const hora = horario(scene, sun, sky, () => { sunOffset = sun.position.clone(); dirty = true; if (luzesProntas) luzesCena() }, location.search)
  hora.ligar(renderer, {relogio, mudou: definirHora})

  // Cenário: texturas procedurais locais, terreno por inclinação/altitude, via 3D, vegetação em grupos, ponte, riacho e estação
  const tex = texturas()
  const terreno = construirTerreno(tex); scene.add(terreno)
  const via = construirVia(tex); scene.add(via)
  const mata = construirVegetacao(); scene.add(mata.grupo)
  const instMata = mata.copas
  // Ponte de via única: duas treliças, encontros e pilares de pedra até o vale
  const ponte = new T.Group()
  for (const z of [-6, 6]) { const m = criarPonte(); m.rotation.y = Math.PI / 2; m.position.set(0, G.MEDIDAS.ponteY, z); ponte.add(m) }
  ponte.add(construirPilares()); scene.add(ponte)
  const agua = construirRiacho(tex); scene.add(agua)
  const estacao = construirEstacao(tex); scene.add(estacao.grupo)
  const vila = construirVila(); scene.add(vila.grupo)
  const luzesCena = () => {
    const h = hora.atual, noite = h === 'noite', tarde = h === 'tarde', real = !!quality.profile.shadow
    estacao.luz.intensity = noite ? 70 : tarde ? 16 : 0
    estacao.luz.visible = real
    estacao.brilho.visible = (noite || tarde) && !real
    estacao.lampada.color.setHex(noite ? 0xffe2a8 : tarde ? 0xffd9a0 : 0xe6dfcd)
    dirty = true
  }
  luzesProntas = true; luzesCena()

  // Sinais afastados, ligados à reserva real, e indicadores de agulha
  const sinais = G.PASSES.map(p => {
    const s = criarSinal(), a = G.amostra(p.sinal), t = G.tangente(p.sinal), h = Math.hypot(t[0], t[2])
    s.grupo.position.set(a[0] + (t[2] / h) * 2.7, a[1], a[2] - (t[0] / h) * 2.7)
    s.grupo.rotation.y = Math.atan2(t[2], -t[0])
    scene.add(s.grupo); return s
  })
  const lampMat = [0, 1, 2, 3].map(() => new T.MeshBasicMaterial({color: 0xffbe14}))
  const lampPos = [[G.JUNCAO.entradaN, 1], [G.JUNCAO.saidaN, 1], [G.JUNCAO.entradaS, 1], [G.JUNCAO.saidaS, 1]]
  // Indicadores de agulha: caixa escura sobre um poste curto com a lâmpada pequena (mesmo desenho do mapa Dois trens na ponte), no lugar do cubo solto.
  const caixaAg = new T.BoxGeometry(0.5, 0.32, 0.28), posteAg = new T.CylinderGeometry(0.04, 0.04, 0.45, 8), lampAg = new T.BoxGeometry(0.2, 0.22, 0.23)
  const corpoAg = new T.MeshStandardMaterial({color: 0x262420, roughness: 0.7})
  lampPos.forEach(([s], i) => {
    const a = G.amostra(s), g = new T.Group()
    const b = new T.Mesh(caixaAg, corpoAg); b.position.y = 0.16
    const poste = new T.Mesh(posteAg, corpoAg); poste.position.y = 0.45
    const l = new T.Mesh(lampAg, lampMat[i]); l.position.y = 0.72
    g.add(b, poste, l); g.position.set(a[0] + 3.2, a[1] - 0.05, a[2] + (i % 2 ? 1.6 : -1.6))
    scene.add(g)
  })

  // Trens
  // Locomotivas e vagões escolhidos pelo visitante (frota.js), com três vagões por trem.
  let frota = lerFrota()
  const comp = id => {
    const {motor, vagoes} = frota[id]
    const cars = [train(motor), ...vagoes.map((v, j) => train(motor, j, v))]
    cars.forEach(c => { c.rotation.order = 'YZX'; scene.add(c) })
    cars[0].userData.lamps && (cars[0].userData.lamps.visible = true)
    return cars
  }
  const grupos = [comp('A'), comp('B')]
  const balanco = criarBalancoSerra(grupos)
  const cabinas = [0, 1].map(() => null)
  function montarCabines() {
    ;['A', 'B'].forEach((id, i) => {
      if (cabinas[i]) scene.remove(cabinas[i])
      const m = frota[id].motor, f = cab(engines[m][3]), painel = criarPainel(m)
      painel.grupo.scale.setScalar(.62); painel.grupo.position.set(-.65, .56, 0); f.add(painel.grupo)
      f.userData.panel = painel; f.visible = false; f.rotation.order = 'YZX'; scene.add(f); cabinas[i] = f
    })
  }
  montarCabines()
  function trocarFrota(nova) {
    frota = nova; salvarFrota(nova)
    grupos.flat().forEach(c => scene.remove(c))
    ;['A', 'B'].forEach((id, i) => { grupos[i].length = 0; grupos[i].push(...comp(id)) })
    montarCabines()
    fumaca.liberar(); fumaca.definirLocomotivas(['A', 'B'].map((id, i) => ({objeto: grupos[i][0], modelo: frota[id].motor})))
    balanco.limpar(); dirty = true
  }
  let sim = criarSimulacao()
  const foco = {i: 0}
  const lookState = {yaw: 0, pitch: 0, alvoYaw: 0, alvoPitch: 0, solto: true}
  const orbit = {az: 0, el: 0.95, dist: 1, ativo: false}
  let modoCam = q.get('camera') && NOMES[q.get('camera')] ? q.get('camera') : 'externa'
  let passagem = false, escala = 1
  const suave = {pos: new T.Vector3(), alvo: new T.Vector3(), init: false, yaw: 0, pitch: 0}

  // Fumaça diesel: sistema compartilhado (src/escape.mjs), só no perfil efetivo Alto; emissão na chaminé de cada locomotiva (esforço por aceleração e subida)
  const fumaca = criarFumaca({cena: scene, camera})
  fumaca.definirLocomotivas(['A', 'B'].map((id, i) => ({objeto: grupos[i][0], modelo: frota[id].motor})))

  // Interface
  const root = document.createElement('section')
  root.id = 'pairControls'
  root.innerHTML = `<div class="pairInfo panel"><strong>Serra das Pontes</strong><span id="pairSpeed"></span></div>
  <div class="pairButtons panel">
    <button id="pairPause" title="Pausar"></button>
    <button id="pairSwitch"></button>
    <button id="pairCamera" aria-label="Câmeras e iluminação">${icon('camera')}Vistas</button>
    <button id="pairLook" title="Olhar para o outro trem">Passagem</button>
    <button id="pairHorn" title="Segure para buzinar (B)" aria-label="Buzina (segure; tecla B)" aria-pressed="false">${icon('horn')}<span>Buzina</span></button>
    <button id="pairHora" title="Alternar horário (dia, fim de tarde, noite)"></button>
    <button id="pairConfig" title="Velocidades e opções">${icon('graphics')}</button>
    <button id="pairAgain" title="Recomeçar">${icon('undo')}</button>
    <button id="pairTrem" title="Trocar locomotivas e vagões">${icon('train')}<span>Trens</span></button>
    <button id="pairShop" class="yellow">${icon('bag')}<span>Ver na loja</span></button>
  </div>`
  document.body.append(root)
  const status = el('pairSpeed'); status.setAttribute('role', 'status')
  // Na cabine a barra de botões desce para logo abaixo do cartão do trem, qualquer que seja a altura dele (3 a 5 linhas)
  const cartao = root.querySelector('.pairInfo')
  const medirCartao = () => document.documentElement.style.setProperty('--cartaoBase', Math.ceil(cartao.getBoundingClientRect().bottom) + 'px')
  new ResizeObserver(medirCartao).observe(cartao); addEventListener('resize', medirCartao); addEventListener('orientationchange', medirCartao); medirCartao()
  const setCam = i => { modoCam = modos[i]; passagem = false; suave.init = false; lookState.alvoYaw = lookState.alvoPitch = 0; refresh() }
  const mostrar = cameraBar(setCam)
  el('pairTrem').onclick = () => menuFrota(abrir, frota, async nova => { await garantir([nova.A, nova.B].flatMap(t => [engines[t.motor][6], ...t.vagoes])); trocarFrota(nova) }, () => dialog.close())
  el('pairShop').onclick = () => { const f = frota['AB'[foco.i]]; openShop({engine: f.motor, cars: f.vagoes.length, types: f.vagoes, items: []}, abrir) }
  const atualizarLuz = barraLuz(hora, v => { hora.selecionar(v); refresh() })
  el('full').innerHTML = icon('full')
  let timer
  function acordar() {
    root.classList.remove('dimmed'); clearTimeout(timer)
    if (modoCam === 'cabine') timer = setTimeout(() => root.classList.add('dimmed'), 1800)
  }
  function refresh() {
    mostrar(modos.indexOf(modoCam))
    el('pairSwitch').textContent = 'Trem ' + 'AB'[foco.i] + ' ⇄'
    el('pairSwitch').title = 'Acompanhar o trem ' + 'AB'[1 - foco.i]
    el('pairPause').innerHTML = icon(sim.pausado ? 'play' : 'pause')
    el('pairPause').title = sim.pausado ? 'Continuar' : 'Pausar'
    som.pausar(sim.pausado)
    el('pairHora').innerHTML = icon(simbolo[hora.atual]) + '<span>' + nomesHora[hora.atual] + '</span>'
    el('pairHora').setAttribute('aria-label', 'Horário: ' + nomesHora[hora.atual] + '. Tocar para alternar')
    el('pairLook').hidden = modoCam !== 'cabine'
    el('pairLook').setAttribute('aria-pressed', String(passagem))
    document.body.dataset.pairCam = modoCam
    acordar(); dirty = true
  }
  el('pairHora').onclick = () => trocarHora(ciclo[(ciclo.indexOf(hora.atual) + 1) % 3])
  el('pairPause').onclick = () => { sim.pausar(!sim.pausado); refresh() }
  el('pairSwitch').onclick = () => { foco.i = 1 - foco.i; suave.init = false; passagem = false; refresh() }
  el('pairCamera').onclick = () => menuVista((titulo,html) => {
    dialog.querySelector('h2').textContent = titulo
    el('content').innerHTML = html
    dialog.showModal()
  })
  const ciclo = ['dia', 'tarde', 'noite'], nomesHora = {dia: 'Dia', tarde: 'Fim de tarde', noite: 'Noite'}, simbolo = {dia: 'daylight', tarde: 'sunsetLight', noite: 'moonlight'}
  const trocarHora = v => { hora.selecionar(v); atualizarLuz(); refresh() }
  el('pairLook').onclick = () => { passagem = !passagem; refresh() }
  el('pairAgain').onclick = () => { const p = sim.pausado; sim = criarSimulacao(); sim.pausar(p); suave.init = false; fumaca.limpar(); balanco.limpar(); som.reiniciar(); hornInterface(false); refresh() }
  el('pairConfig').onclick = () => {
    dialog.querySelector('h2').textContent = 'Velocidades e opções'
    el('content').innerHTML = sim.trens.map(t => `<label class="pairRate">Trem ${t.id} · ${t.perfil.nome} · <output>${Math.round(t.vUsuario * KMH)} km/h</output><input type="range" min="5" max="40" value="${Math.round(t.vUsuario * KMH)}" data-rate="${t.id}" aria-label="Velocidade do trem ${t.id}"></label>`).join('') +
      `<p>Os trens reduzem a velocidade sozinhos em curvas, rampas e quando a ponte está reservada para o outro trem. Velocidade máxima: Expresso ${Math.round(PERFIS.A.vmax * KMH)} km/h e Cargueiro ${Math.round(PERFIS.B.vmax * KMH)} km/h.</p>
      <button id="serraRapido" class="choice" aria-pressed="${escala === 2}">Tempo: ${escala === 2 ? '2×' : '1×'} (tocar para alternar)</button>
      <div class="timeOfDay" role="group" aria-label="Horário">${ciclo.map(k => `<button data-h="${k}" aria-pressed="${hora.atual === k}">${nomesHora[k]}</button>`).join('')}</div>
      <button id="desempenho" class="choice">Desempenho <small>${quality.mode === 'auto' ? 'Automático · ' : ''}${quality.profile.name}</small></button>
      <button id="pairDone" class="yellow">Concluir</button>`
    for (const input of el('content').querySelectorAll('[data-rate]')) input.oninput = () => { sim.definirVelocidade(input.dataset.rate, +input.value / KMH); input.previousElementSibling.textContent = input.value + ' km/h' }
    el('serraRapido').onclick = () => { escala = escala === 2 ? 1 : 2; el('serraRapido').textContent = 'Tempo: ' + escala + '× (tocar para alternar)' }
    for (const b of el('content').querySelectorAll('[data-h]')) b.onclick = () => { trocarHora(b.dataset.h); el('content').querySelectorAll('[data-h]').forEach(x => x.setAttribute('aria-pressed', String(x === b))) }
    el('desempenho').onclick = () => {
      dialog.querySelector('h2').textContent = 'Desempenho'; el('content').innerHTML = htmlOpcoes(quality)
      for (const b of el('content').querySelectorAll('[data-quality]')) b.onclick = () => {
        quality.select(b.dataset.quality); try { localStorage.setItem(qualityKey, b.dataset.quality) } catch {}
        dialog.close(); aplicarQualidade()
      }
    }
    el('pairDone').onclick = () => dialog.close()
    dialog.showModal()
  }
  for (const ev of ['pointermove', 'pointerdown', 'keydown']) document.addEventListener(ev, acordar)

  // Som: a mesma gravação da maquete principal (rodagem.mp3, rodas.mp3) e a mesma buzina; só liga por ação do usuário.
  const aviso = msg => { const n = el('notice'); n.textContent = msg; clearTimeout(aviso.t); aviso.t = setTimeout(() => { n.textContent = '' }, 3500) }
  let volumeSalvo = 100
  try { const v = localStorage.getItem(volumeKey); if (v !== null && Number.isFinite(+v)) volumeSalvo = Math.min(100, Math.max(0, Math.round(+v))) } catch {}
  const som = criarSom({
    volume: volumeSalvo,
    fabrica: {contexto: () => new AudioContext(), trilhos: (ac, falha, destino) => railwayAudio(ac, [rolling, wheelHits], falha, destino)},
    aoFalhar: () => { desenharSom(); aviso('Não foi possível tocar a gravação. Toque no alto-falante para tentar de novo.') }
  })
  function desenharSom() {
    el('sound').innerHTML = icon(som.ativo ? 'sound' : 'mute')
    el('sound').title = som.ativo ? 'Desativar som' : 'Ativar som'
    el('sound').setAttribute('aria-label', el('sound').title); el('sound').setAttribute('aria-pressed', String(som.ativo))
    el('volume').hidden = !som.ativo
    el('volume').value = som.porcento; el('volume').style.setProperty('--value', som.porcento + '%')
  }
  el('sound').hidden = false
  el('sound').onclick = () => { som.alternar(); if (!som.ativo) { hornInterface(false) } desenharSom() }
  el('volume').oninput = e => { som.volume(+e.target.value); desenharSom(); try { localStorage.setItem(volumeKey, som.porcento) } catch {} }
  desenharSom()
  // Buzina: segurar para soar, soltar para parar (ponteiro, toque, tecla B, Espaço/Enter no botão), com cancelamento por perda de foco
  const horn = el('pairHorn')
  const hornInterface = on => horn.setAttribute('aria-pressed', String(on))
  const iniciarBuzina = fonte => { if (dialog.open) return; if (som.buzinar(fonte)) hornInterface(true) }
  const soltarBuzina = fonte => { if (som.soltar(fonte)) hornInterface(false) }
  horn.onpointerdown = e => { if (e.button !== 0) return; horn.setPointerCapture?.(e.pointerId); iniciarBuzina(e.pointerId) }
  horn.onpointerup = horn.onpointercancel = horn.onlostpointercapture = e => soltarBuzina(e.pointerId)
  horn.oncontextmenu = e => e.preventDefault()
  horn.onclick = e => { if (e.detail === 0 && !som.buzinando && !e.pointerType) { iniciarBuzina('click'); soltarBuzina('click') } }
  const hornKey = e => e.code === 'KeyB' || e.target === horn && ['Space', 'Enter'].includes(e.code)
  window.addEventListener('keydown', e => { if (dialog.open || e.altKey || e.ctrlKey || e.metaKey || !hornKey(e)) return; e.preventDefault(); if (!e.repeat) iniciarBuzina(e.code) })
  window.addEventListener('keyup', e => { if (hornKey(e)) e.preventDefault(); soltarBuzina(e.code) })
  const soltarTudo = () => { if (som.soltarTudo()) hornInterface(false) }
  window.addEventListener('blur', soltarTudo)
  for (const tp of ['resize', 'orientationchange']) window.addEventListener(tp, soltarTudo)
  addEventListener('pagehide', () => { som.encerrar(); hornInterface(false) })
  addEventListener('pageshow', e => { if (e.persisted) { desenharSom(); hornInterface(false) } }) // volta do cache de navegação: o som precisa ser ligado de novo
  document.addEventListener('visibilitychange', () => { som.ocultar(document.hidden); if (document.hidden) hornInterface(false) })
  dialog.addEventListener('close', () => som.dialogo(false)); dialog.addEventListener('cancel', soltarTudo)

  // Ponteiros: orbitar, olhar e aproximar
  const pts = new Map(); let pinch = 0
  let andou = 0
  const raio = new T.Raycaster()
  function tocarProduto(e) {
    raio.setFromCamera({x: 2 * e.clientX / innerWidth - 1, y: 1 - 2 * e.clientY / innerHeight}, camera)
    const hit = raio.intersectObjects([...grupos.flat(), ...vila.alvos].filter(o => o.visible), true)[0]
    let o = hit?.object; while (o && !o.userData.produto) o = o.parent
    if (o) mostrarProduto(o.userData.produto)
  }
  canvas.onpointerdown = e => { andou = 0; canvas.setPointerCapture?.(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) pinch = 0; if (passagem) { passagem = false; refresh() } lookState.solto = false }
  canvas.onpointermove = e => {
    const p = pts.get(e.pointerId); if (!p) return
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; andou += Math.hypot(dx, dy); pts.set(e.pointerId, [e.clientX, e.clientY])
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) orbit.dist = clamp(orbit.dist * pinch / d, 0.35, 2.6); pinch = d; dirty = true; return
    }
    if (modoCam === 'cabine' || modoCam === 'cauda') { lookState.alvoYaw = clamp(lookState.alvoYaw - dx * 0.006, -1.7, 1.7); lookState.alvoPitch = clamp(lookState.alvoPitch - dy * 0.004, -0.5, 0.5) }
    else { orbit.az -= dx * 0.006; orbit.el = clamp(orbit.el + dy * 0.005, 0.12, 1.45) }
    dirty = true
  }
  const solta = e => { pts.delete(e.pointerId); pinch = 0; if (!pts.size) { lookState.solto = true; lookState.alvoYaw = lookState.alvoPitch = 0 } }
  canvas.onpointerup = e => { const um = pts.size === 1; solta(e); if (um && andou < 6) tocarProduto(e) }; canvas.onpointercancel = solta
  canvas.addEventListener('wheel', e => { e.preventDefault(); orbit.dist = clamp(orbit.dist * Math.exp(e.deltaY * 0.001), 0.35, 2.6); dirty = true }, {passive: false})

  function aplicarQualidade() {
    const p = quality.profile
    definirDetalhe(p).then(() => { dirty = true })
    renderer.shadowMap.enabled = !!p.shadow; sun.castShadow = !!p.shadow
    if (sun.shadow.map && (!p.shadow || sun.shadow.mapSize.x !== p.shadow)) { sun.shadow.map.dispose(); sun.shadow.map = null }
    if (p.shadow) { sun.shadow.mapSize.setScalar(p.shadow); Object.assign(sun.shadow.camera, {left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 140}); sun.shadow.normalBias = 0.02 }
    terreno.userData.detalheGeometrico(p === profiles.high) // malha de 1 u só no Alto; 2 u (grade física) nos demais
    terreno.material.userData.detalhe.value = p.grass ? 1 : 0 // Leve: textura básica (sem segunda escala nem rocha biplanar)
    definirDetalheObra(p === profiles.high) // umidade e segunda escala das texturas de obra só no Alto
    agua.userData.detalhe(p === profiles.high)
    mata.capim.visible = mata.juncos.visible = !!p.grass
    via.userData.detalheVia(!p.simples) // placas e talas só no Equilibrado e no Alto
        if (typeof luzesProntas !== 'undefined' && luzesProntas) luzesCena()
    document.body.classList.toggle('lightGraphics', !p.shadow)
    terreno.receiveShadow = !!p.shadow
    resize()
  }
  function resize() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix()
    const [w, h] = resolution(quality.profile, innerWidth, innerHeight, devicePixelRatio)
    renderer.setSize(w, h, false); miniatura.ajustar(w, h, quality.profile.blur)
    dirty = true
  }
  addEventListener('resize', resize)

  const v3 = new T.Vector3(), v4 = new T.Vector3()
  function posicionarTrens() {
    sim.trens.forEach((tr, i) => {
      const cars = grupos[i]
      cars.forEach((c, j) => {
        const centro = tr.s - COMPOSICAO.frente - (j ? COMPOSICAO.vagao * j : 0), p = G.pose(centro)
        c.position.set(p.x, p.y, p.z); c.rotation.set(0, p.yaw, -p.pitch)
      })
    })
  }
  const olho = (tr, ds) => { const p = G.amostra(tr.s - ds); return v3.set(p[0], p[1], p[2]) }
  function camera3(dt) {
    const tr = sim.trens[foco.i], outro = sim.trens[1 - foco.i], k = 1 - Math.exp(-dt * 5)
    let pos, alvo
    const ang = (a, b) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return d }
    if (modoCam === 'mapa') {
      const fit = Math.max(1, 1.22 / camera.aspect) * 140 / Math.tan(camera.fov * Math.PI / 360) / 1.2
      const d = fit * orbit.dist, el = orbit.el, az = orbit.az
      alvo = new T.Vector3(10, 4, 0); pos = new T.Vector3(10 + d * Math.sin(az) * Math.cos(el), 4 + d * Math.sin(el), d * Math.cos(az) * Math.cos(el))
      camera.fov = 40
    } else if (modoCam === 'externa' || modoCam === 'lateral') {
      const lat = modoCam === 'lateral', c0 = G.amostra(tr.s - (lat ? Math.min(tr.comprimento / 2, 6) : 4)), t = G.tangente(tr.s - 4), h = Math.hypot(t[0], t[2])
      const back = lat ? 0 : 11 * orbit.dist, side = lat ? 13 * orbit.dist : 0
      const ex = c0[0] - t[0] * back / h + (t[2] / h) * side * 1, ez = c0[2] - t[2] * back / h - (t[0] / h) * side
      const baseAz = Math.atan2(ex - c0[0], ez - c0[2]) + orbit.az, r = Math.hypot(ex - c0[0], ez - c0[2]), hh = (lat ? 3.6 : 4.4) * orbit.dist + Math.max(0, orbit.el - 0.95) * 14
      pos = new T.Vector3(c0[0] + r * Math.sin(baseAz), c0[1] + hh, c0[2] + r * Math.cos(baseAz))
      pos.y = Math.max(pos.y, G.alturaTerreno(pos.x, pos.z) + 1.3) // a câmera nunca entra no morro
      alvo = new T.Vector3(c0[0], c0[1] + 1.4, c0[2]); camera.fov = 50
    } else if (modoCam === 'cabine') {
      const pc = G.pose(tr.s - COMPOSICAO.frente), f = G.tangente(tr.s + 1)
      const e = [pc.x + 1.48 * Math.cos(Math.atan2(f[2], f[0])), pc.y, pc.z + 1.48 * Math.sin(Math.atan2(f[2], f[0]))]
      pos = new T.Vector3(e[0], e[1] + 1.52, e[2])
      let yaw = Math.atan2(f[2], f[0]), pit = Math.atan2(f[1], Math.hypot(f[0], f[2])) * 0.7
      if (passagem) { const o = G.amostra(outro.s - 2); lookState.alvoYaw = clamp(ang(yaw, Math.atan2(o[2] - e[2], o[0] - e[0])), -1.7, 1.7); lookState.alvoPitch = 0 }
      lookState.yaw += (lookState.alvoYaw - lookState.yaw) * (1 - Math.exp(-dt * 6)); lookState.pitch += (lookState.alvoPitch - lookState.pitch) * (1 - Math.exp(-dt * 6))
      if (!suave.init) { suave.yaw = yaw; suave.pitch = pit }
      suave.yaw += ang(suave.yaw, yaw) * (1 - Math.exp(-dt * 6)); suave.pitch += (pit - suave.pitch) * (1 - Math.exp(-dt * 3))
      const Y = suave.yaw + lookState.yaw, P = suave.pitch + lookState.pitch - .12
      alvo = new T.Vector3(pos.x + Math.cos(Y) * Math.cos(P), pos.y + Math.sin(P), pos.z + Math.sin(Y) * Math.cos(P)); camera.fov = 64
      camera.position.copy(pos); camera.lookAt(alvo); suave.init = true; return
    } else { // cauda: horizonte estável, sem rolagem
      const e = G.amostra(tr.s - tr.comprimento + 0.8), f = G.tangente(tr.s - tr.comprimento - 6)
      pos = new T.Vector3(e[0], e[1] + 2.1, e[2])
      const yaw = Math.atan2(f[2], f[0]), pit = clamp(Math.atan2(f[1], Math.hypot(f[0], f[2])) * 0.4, -0.12, 0.12)
      if (!suave.init) { suave.yaw = yaw; suave.pitch = pit }
      suave.yaw += ang(suave.yaw, yaw) * (1 - Math.exp(-dt * 4)); suave.pitch += (pit - suave.pitch) * (1 - Math.exp(-dt * 2))
      lookState.yaw += (lookState.alvoYaw - lookState.yaw) * (1 - Math.exp(-dt * 6)); lookState.pitch += (lookState.alvoPitch - lookState.pitch) * (1 - Math.exp(-dt * 6))
      const Y = suave.yaw + lookState.yaw, P = suave.pitch + lookState.pitch
      alvo = new T.Vector3(pos.x + Math.cos(Y) * Math.cos(P), pos.y + Math.sin(P), pos.z + Math.sin(Y) * Math.cos(P)); camera.fov = 60
      camera.position.copy(pos); camera.lookAt(alvo); suave.init = true; return
    }
    if (!suave.init) { suave.pos.copy(pos); suave.alvo.copy(alvo); suave.init = true }
    suave.pos.lerp(pos, modoCam === 'mapa' ? 1 : k); suave.alvo.lerp(alvo, modoCam === 'mapa' ? 1 : k)
    camera.position.copy(suave.pos); camera.lookAt(suave.alvo)
  }

  const estadosFumaca = [{v: 0, suspenso: false}, {v: 0, suspenso: false}]
  function emitirFumaca(dt) {
    // Só o perfil efetivo Alto cria e atualiza a fumaça; ao sair dele tudo é liberado no mesmo quadro (sem custo de atualização).
    if (!fumacaAtiva(quality.profile, profiles.high)) { fumaca.sincronizar(quality.profile); return }
    fumaca.sincronizar(quality.profile)
    fumaca.definirLuz(hora.atual); fumaca.definirCamera(camera, modoCam === 'cabine' || modoCam === 'cauda'); fumaca.pausar(sim.pausado)
    sim.trens.forEach((tr, i) => { estadosFumaca[i].v = tr.v * KMH * escala })
    fumaca.atualizar(sim.pausado ? 0 : dt * escala, estadosFumaca)
  }

  const aspectos = {pare: 'pare', livre: 'livre', atencao: 'atencao'}
  function atualizarUI() {
    const sg = sim.sinais()
    sg.forEach((s, i) => sinais[i].definir(aspectos[s.aspecto]))
    const z = sim.zona
    const cor = (i, on) => lampMat[i].color.setHex(on ? 0x47ff93 : 0xffbe14)
    cor(0, z?.passe.id === 1); cor(1, z?.passe.id === 1); cor(2, z?.passe.id === 2); cor(3, z?.passe.id === 2)
    const linhas = sim.trens.map(t => `${t.id} · ${t.perfil.nome} · ${t.situacao} · ${Math.round(t.v * KMH)} km/h · volta ${t.voltas + 1}`)
    linhas.push(z ? `Ponte reservada para ${z.dono} (${z.passe.nome.toLowerCase()})` : 'Ponte livre')
    const txt = linhas.join('\n')
    if (status.textContent !== txt) status.textContent = txt
  }

  // Dados do quadro para o som: distância 3D acumulada e velocidade de cada trem; distância entre os trens; trecho da ponte
  const quadroSom = dt => {
    const f = sim.trens[foco.i], o = sim.trens[1 - foco.i], a = G.amostra(f.s - COMPOSICAO.frente)
    let dist = Infinity
    for (const u of [0, o.comprimento / 2, o.comprimento]) { const b = G.amostra(o.s - u); dist = Math.min(dist, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])) }
    const naPonte = sim.trens.map(t => [0, t.comprimento / 2, t.comprimento].some(u => { const p = G.amostra(t.s - u); return sobreAPonte(G.peca(t.s - u), p[2]) }))
    if (dialog.open && som.buzinando) { som.soltarTudo(); hornInterface(false) }
    som.quadro({dt, trens: sim.trens.map(t => ({d: t.d, v: t.v})), foco: foco.i, distancia: dist, naPonte: [naPonte[foco.i], naPonte[1 - foco.i]], dialogo: dialog.open})
  }
  let last = performance.now(), acumulou = 0, running = true
  aplicarQualidade(); refresh()
  el('loading')?.remove()
  function draw(now) {
    const dt = Math.max(0, Math.min(0.25, (now - last) / 1000)); last = now
    requestAnimationFrame(draw)
    if (document.hidden) return
    if (!sim.pausado) { sim.avancar(dt * escala); dirty = true }
    if (quality.sample(dt, !sim.pausado) ) { aplicarQualidade() }
    quadroSom(dt)
    if (!dirty) return
    posicionarTrens(); balanco.atualizar(sim.pausado ? 0 : dt * escala); atualizarUI()
    camera3(Math.max(dt, 0.001))
    const onboard = modoCam === 'cabine'
    perto.uPerto.value = modoCam === 'externa' || modoCam === 'lateral' ? camera.position.distanceTo(suave.alvo) * .95 : 0
    scene.fog.near = modoCam === 'mapa' ? 600 : 110 * hora.nevoa; scene.fog.far = modoCam === 'mapa' ? 1500 : 60 + 420 * hora.nevoa
    vila.serra.userData.neblina(scene.fog.color, modoCam === 'mapa' ? 5 * hora.nevoa : 1.25 * hora.nevoa)
    vila.passagem.atualizar(sim.pausado ? 0 : dt * escala, grupos.flat())
    cabinas.forEach((c, i) => {
      c.visible = onboard && i === foco.i
      if (!c.visible) return
      c.position.copy(grupos[i][0].position); c.rotation.copy(grupos[i][0].rotation)
      c.userData.panel.atualizar(sim.trens[i].v * KMH, true, false)
    })
    grupos.forEach((g, i) => { g[0].visible = !(onboard && i === foco.i) })
    emitirFumaca(dt)
    agua.userData.atualizar(sim.pausado ? 0 : dt, hora.atual)
    const f = sim.trens[foco.i], fp = G.amostra(f.s)
    sun.target.position.set(fp[0], fp[1], fp[2]); sun.position.set(fp[0], fp[1], fp[2]).add(sunOffset.clone().multiplyScalar(quality.profile.shadow ? 1.2 : 2))
    sun.target.updateMatrixWorld()
    hora.quadro(camera, grupos[foco.i][0], grupos.map(g => g), onboard, Math.min(dt, .1))
    if (quality.profile.blur) miniatura.desenhar(scene, camera, focoMiniatura(modoCam, camera, suave.alvo)); else renderer.render(scene, camera)
    dirty = false
  }
  requestAnimationFrame(draw)
  return {get sim() { return sim }}
}
