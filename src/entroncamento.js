// Grande Entroncamento · cena, câmeras e controles. Cinco trens, bloqueio por trechos e Central de tráfego.
import * as T from 'three'
import { train, engines } from './models.js'
import { horario } from './horario.mjs'
import { menuVista, cameraBar, barraLuz, modos } from './camera-bar.js'
import { icon } from './icons.js'
import { gallery } from './gallery.js'
import { qualityControl, qualityKey, resolution, htmlOpcoes } from './quality.js'
import * as G from './entr-geo.mjs'
import { criarEntroncamento, TRENS, ROTUNDA, KMH, VAO, FRENTE } from './entr-sim.mjs'
import { construirCena } from './entr-cena.js'
import { criarCentral } from './entr-painel.js'
import { criarComandos } from './entr-comando.js'
import { relogio, perto, definirHora, definirDetalhe } from './acervo.js'
import { mostrarProduto } from './cartao.js'
import { openShop } from './shop.js'
import { cab } from './cab.js'
import { criarPainel } from './painel.js'
import rolling from './rodagem.mp3'
import wheelHits from './rodas.mp3'
import { railwayAudio } from './sound.js'
import { criarSom } from './serra-som.mjs'
import { criarMiniatura, focoMiniatura } from './miniatura.js'
import { criarFumaca } from './escape.mjs'
import { definirDetalheObra } from './texturas-obra.js'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), volumeKey = 'cordeiros:volume:v1'
export const modelosDosTrens = () => TRENS.flatMap(t => [engines[t.motor][6], ...t.vagoes.map(v => v[0] === '+' ? engines[+v.slice(1)][6] : v)])
export async function entroncamento() {
  const el = id => document.getElementById(id), q = new URLSearchParams(location.search), canvas = el('world')
  document.body.classList.add('pairMode', 'serraMode', 'entrMode'); document.title = 'Grande Entroncamento · Cordeiro’s'
  canvas.setAttribute('aria-label', 'Maquete virtual Grande Entroncamento')
  for (const s of ['main', 'nav', '#save', '#share']) document.querySelector(s)?.setAttribute('hidden', '')
  el('scene').innerHTML = icon('tracks') + 'Maquetes'
  const dialog = document.querySelector('dialog'), abrir = (t, h) => { dialog.querySelector('h2').textContent = t; el('content').innerHTML = h; if (!dialog.open) dialog.showModal() }
  el('scene').onclick = () => abrir('Maquetes prontas', gallery()); el('close').innerHTML = icon('close'); el('close').onclick = () => dialog.close()
  el('full').innerHTML = icon('full'); el('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()
  let salvo = null; try { salvo = localStorage.getItem(qualityKey) } catch { }
  const quality = qualityControl(salvo, matchMedia('(pointer:coarse)').matches)
  const renderer = new T.WebGLRenderer({ canvas, antialias: false }), miniatura = criarMiniatura(renderer); renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(42, 1, .1, 1500); scene.background = new T.Color(0xc7dded); scene.fog = new T.Fog(0xd4dfe0, 100, 400)
  const sun = new T.DirectionalLight(0xffedcf, 2.7), sky = new T.HemisphereLight(); scene.add(sun, sun.target, sky)
  let sunOff = new T.Vector3(-24, 31, 7), dirty = true, cena
  const hora = horario(scene, sun, sky, () => { sunOff = sun.position.clone(); dirty = true; luzes() }, location.search)
  cena = construirCena(); scene.add(cena.grupo)
  const postes = [[0, 2.6, 31.6], [0, 2.6, 38.4], [-4, 2.6, -39], [-29, 3.4, 8]].map(p => { const l = new T.PointLight(0xffc27a, 0, 26, 1.8); l.position.set(...p); scene.add(l); return l })
  function luzes() { if (!cena) return; const n = hora.atual === 'noite', t = hora.atual === 'tarde', real = !!quality.profile.shadow; postes.forEach(l => { l.intensity = n ? 46 : t ? 10 : 0; l.visible = real && (n || t) }); cena.lampadas.forEach(m => { m.emissiveIntensity = n ? 2.4 : t ? 1.1 : 0 }) }
  hora.ligar(renderer, { relogio, mudou: definirHora }); luzes()

  // ---- trens
  const sim = criarEntroncamento(), locosE = cena.girador.userData.locos, grupos = TRENS.map(t => { if (t.id === 'E') return [locosE[sim.dep.quem]]; const c = [train(t.motor), ...t.vagoes.map((v, j) => v[0] === '+' ? train(+v.slice(1)) : train(t.motor, j, v))]; c.forEach((o, j) => { o.rotation.order = 'YZX'; scene.add(o); if (j && o.userData.facho) o.userData.facho.visible = false; if (o.userData.lamps) o.userData.lamps.visible = !j }); return c })
  const cabinas = {}, cabine = motor => cabinas[motor] ??= (() => { const f = cab(engines[motor][3]), p = criarPainel(motor); p.grupo.scale.setScalar(.62); p.grupo.position.set(-.65, .56, 0); f.add(p.grupo); f.userData.panel = p; f.visible = false; f.rotation.order = 'YZX'; scene.add(f); return f })()
  const motorDe = i => i === 4 ? sim.motorE : TRENS[i].motor
  const pos = (t, u) => sim.pos(t, clamp(u, 0, t.comprimento + 6))
  const dir = (t, u) => { const a = pos(t, Math.max(0, u - .5)), b = pos(t, u + .5), h = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1; return [(a[0] - b[0]) / h, (a[1] - b[1]) / h, (a[2] - b[2]) / h] }
  function colocar() {
    cena.girador.userData.atualizar(sim); grupos[4] = [locosE[sim.dep.quem]]
    sim.trens.forEach((t, i) => { if (t.estado !== 'vaga') grupos[i].forEach((c, j) => {
      const u = FRENTE + j * VAO, a = sim.pos(t, u - 1.57), b = sim.pos(t, u + 1.57), dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2]
      c.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); c.rotation.set(Math.sin(t.d * 1.1 + j * 1.7) * .0035 * Math.min(1, t.v), Math.atan2(dz, -dx), -Math.atan2(dy, Math.hypot(dx, dz)))
    }) })
  }
  const fumaca = criarFumaca({ cena: scene, camera, maxEmissores: 5 }); let fumacaE = -1; const ligarFumaca = () => { if (fumacaE === sim.dep.quem) return; fumacaE = sim.dep.quem; fumaca.definirLocomotivas(TRENS.map((t, i) => ({ objeto: i === 4 ? locosE[fumacaE] : grupos[i][0], modelo: motorDe(i) }))) }; ligarFumaca()

  // ---- interface
  let foco = clamp('ABCDE'.indexOf((q.get('trem') ?? 'A').toUpperCase()), 0, 4), modo = modos.includes(q.get('camera')) ? q.get('camera') : 'externa', cinema = false, tomada = null, tCinema = 0
  const orbit = { az: 0, el: .95, dist: 1 }, olhar = { yaw: 0, pitch: 0, ay: 0, ap: 0 }, sv = { pos: new T.Vector3(), alvo: new T.Vector3(), init: false, yaw: 0, pitch: 0 }
  const root = document.createElement('section'); root.id = 'pairControls'
  root.innerHTML = `<div class="pairInfo panel"><strong>Grande Entroncamento</strong><span id="pairSpeed" role="status"></span></div><div class="pairButtons panel">
    <button id="pairPause"></button><button id="pairSwitch" title="Comandos do trem"></button><button id="pairCamera" aria-label="Câmeras e iluminação">${icon('camera')}Vistas</button>
    <button id="entrCentral" title="Central de tráfego: mapa ao vivo e desvios">${icon('branch')}<span>Central</span></button><button id="entrCinema" title="Câmeras automáticas pela maquete" aria-pressed="false">${icon('camera')}<span>Cinema</span></button>
    <button id="pairHorn" title="Segure para buzinar (B)" aria-label="Buzina (segure; tecla B)" aria-pressed="false">${icon('horn')}<span>Buzina</span></button><button id="pairHora"></button>
    <button id="pairConfig" title="Desempenho">${icon('graphics')}</button><button id="pairShop" class="yellow">${icon('bag')}<span>Ver na loja</span></button></div>`
  document.body.append(root)
  const status = el('pairSpeed'), cartao = root.querySelector('.pairInfo'), medir = () => document.documentElement.style.setProperty('--cartaoBase', Math.ceil(cartao.getBoundingClientRect().bottom) + 'px'); new ResizeObserver(medir).observe(cartao); medir()
  const central = criarCentral(sim, { focar: i => { focar(i); comandos.abrir(true); if (innerWidth < 900) central.raiz.hidden = true; refresh() }, mudou: () => refresh() })
  const focar = i => { foco = i; cinema = false; sv.init = false; refresh() }
  const mostrar = cameraBar(i => { modo = modos[i]; cinema = false; sv.init = false; olhar.ay = olhar.ap = 0; refresh() }), atualizarLuz = barraLuz(hora, v => { hora.selecionar(v); refresh() })
  const comandos = criarComandos(sim, { focar, mudou: () => refresh() })
  let timer; const acordar = () => { root.classList.remove('dimmed'); clearTimeout(timer); if (modo === 'cabine' || cinema) timer = setTimeout(() => root.classList.add('dimmed'), 2200) }
  const horas = ['dia', 'tarde', 'noite'], nomeHora = { dia: 'Dia', tarde: 'Fim de tarde', noite: 'Noite' }, simb = { dia: 'daylight', tarde: 'sunsetLight', noite: 'moonlight' }
  function refresh() {
    mostrar(modos.indexOf(modo)); const t = TRENS[foco]
    el('pairSwitch').textContent = 'Trem ' + t.id; el('pairSwitch').style.setProperty('--c', t.cor); el('pairSwitch').setAttribute('aria-pressed', String(!comandos.caixa.hidden))
    el('pairPause').innerHTML = icon(sim.pausado ? 'play' : 'pause'); el('pairPause').title = sim.pausado ? 'Continuar' : 'Pausar'; som.pausar(sim.pausado)
    el('pairHora').innerHTML = icon(simb[hora.atual]) + '<span>' + nomeHora[hora.atual] + '</span>'; el('pairHora').setAttribute('aria-label', 'Horário: ' + nomeHora[hora.atual])
    el('entrCinema').setAttribute('aria-pressed', String(cinema)); el('entrCentral').setAttribute('aria-pressed', String(!central.raiz.hidden)); document.body.dataset.pairCam = cinema ? 'cinema' : modo; document.body.classList.toggle('comCentral', !central.raiz.hidden)
    central.foco(foco); comandos.foco(foco); enquadrar(); acordar(); dirty = true
  }
  el('pairPause').onclick = () => { sim.pausar(!sim.pausado); refresh() }
  el('pairSwitch').onclick = () => { if (comandos.abrir() && innerWidth < 900) central.raiz.hidden = true; refresh() }
  el('pairCamera').onclick = () => menuVista(abrir)
  el('entrCentral').onclick = () => { if (central.alternar() && innerWidth < 900) comandos.abrir(false); refresh() }
  el('entrCinema').onclick = () => { cinema = !cinema; tCinema = 0; sv.init = false; refresh() }
  el('pairHora').onclick = () => { hora.selecionar(horas[(horas.indexOf(hora.atual) + 1) % 3]); atualizarLuz(); refresh() }
  el('pairConfig').onclick = () => { abrir('Desempenho', htmlOpcoes(quality)); for (const b of el('content').querySelectorAll('[data-quality]')) b.onclick = () => { quality.select(b.dataset.quality); try { localStorage.setItem(qualityKey, b.dataset.quality) } catch { } dialog.close(); aplicar() } }
  el('pairShop').onclick = () => { const t = TRENS[foco], v = t.vagoes.filter(v => v[0] !== '+'); openShop({ engine: motorDe(foco), cars: v.length, types: v, items: [] }, abrir) }
  for (const ev of ['pointermove', 'pointerdown', 'keydown']) document.addEventListener(ev, acordar)

  // ---- som e buzina
  const aviso = m => { const n = el('notice'); n.textContent = m; clearTimeout(aviso.t); aviso.t = setTimeout(() => { n.textContent = '' }, 3500) }
  let vol = 100; try { const v = localStorage.getItem(volumeKey); if (v !== null && Number.isFinite(+v)) vol = clamp(Math.round(+v), 0, 100) } catch { }
  const som = criarSom({ volume: vol, fabrica: { contexto: () => new AudioContext(), trilhos: (ac, f, d) => railwayAudio(ac, [rolling, wheelHits], f, d) }, aoFalhar: () => { desenharSom(); aviso('Não foi possível tocar a gravação. Toque no alto-falante para tentar de novo.') } })
  const desenharSom = () => { el('sound').innerHTML = icon(som.ativo ? 'sound' : 'mute'); el('sound').title = som.ativo ? 'Desativar som' : 'Ativar som'; el('sound').setAttribute('aria-pressed', String(som.ativo)); el('volume').hidden = !som.ativo; el('volume').value = som.porcento; el('volume').style.setProperty('--value', som.porcento + '%') }
  const horn = el('pairHorn'), hornUI = v => horn.setAttribute('aria-pressed', String(v)), toca = f => { if (!dialog.open && som.buzinar(f)) hornUI(true) }, solta = f => { if (som.soltar(f)) hornUI(false) }, soltaTudo = () => { if (som.soltarTudo()) hornUI(false) }
  el('sound').hidden = false; el('sound').onclick = () => { som.alternar(); if (!som.ativo) hornUI(false); desenharSom() }; el('volume').oninput = e => { som.volume(+e.target.value); desenharSom(); try { localStorage.setItem(volumeKey, som.porcento) } catch { } }; desenharSom()
  horn.onpointerdown = e => { if (e.button) return; horn.setPointerCapture?.(e.pointerId); toca(e.pointerId) }; horn.onpointerup = horn.onpointercancel = horn.onlostpointercapture = e => solta(e.pointerId); horn.oncontextmenu = e => e.preventDefault()
  const hk = e => e.code === 'KeyB' || e.target === horn && ['Space', 'Enter'].includes(e.code)
  addEventListener('keydown', e => { if (dialog.open || e.altKey || e.ctrlKey || e.metaKey || !hk(e)) return; e.preventDefault(); if (!e.repeat) toca(e.code) }); addEventListener('keyup', e => { if (hk(e)) e.preventDefault(); solta(e.code) })
  for (const ev of ['blur', 'resize', 'orientationchange']) addEventListener(ev, soltaTudo); addEventListener('pagehide', () => { som.encerrar(); hornUI(false) }); document.addEventListener('visibilitychange', () => { som.ocultar(document.hidden); if (document.hidden) hornUI(false) }); dialog.addEventListener('close', () => { som.dialogo(false); dirty = true })

  // ---- ponteiros
  const pts = new Map(), raio = new T.Raycaster(); let pinca = 0, andou = 0
  canvas.onpointerdown = e => { andou = 0; canvas.setPointerCapture?.(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinca = 0 }
  canvas.onpointermove = e => {
    const p = pts.get(e.pointerId); if (!p) return
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; andou += Math.hypot(dx, dy); pts.set(e.pointerId, [e.clientX, e.clientY]); dirty = true
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinca) orbit.dist = clamp(orbit.dist * pinca / d, .35, 2.6); pinca = d; return }
    if (cinema && andou > 12) { cinema = false; refresh() }
    if (modo === 'cabine' || modo === 'cauda') { olhar.ay = clamp(olhar.ay - dx * .006, -1.7, 1.7); olhar.ap = clamp(olhar.ap - dy * .004, -.5, .5) } else { orbit.az -= dx * .006; orbit.el = clamp(orbit.el + dy * .005, .12, 1.45) }
  }
  canvas.onpointerup = canvas.onpointercancel = e => {
    pts.delete(e.pointerId); pinca = 0; if (e.type !== 'pointerup' || andou > 8) return
    raio.setFromCamera({ x: 2 * e.clientX / innerWidth - 1, y: 1 - 2 * e.clientY / innerHeight }, camera)
    let o = raio.intersectObjects([...grupos.flat(), ...cena.alvos].filter(o => o.visible), true)[0]?.object; while (o && !o.userData.produto) o = o.parent
    if (o) mostrarProduto(o.userData.produto)
  }
  canvas.addEventListener('wheel', e => { e.preventDefault(); orbit.dist = clamp(orbit.dist * Math.exp(e.deltaY * .001), .35, 2.6); dirty = true }, { passive: false })

  // ---- desempenho
  function aplicar() {
    const p = quality.profile; definirDetalhe(p).then(() => { dirty = true })
    renderer.shadowMap.enabled = sun.castShadow = !!p.shadow; if (sun.shadow.map && (!p.shadow || sun.shadow.mapSize.x !== p.shadow)) { sun.shadow.map.dispose(); sun.shadow.map = null }
    if (p.shadow) { sun.shadow.mapSize.setScalar(p.shadow); sun.shadow.normalBias = .02; sun.shadow.bias = -.00015 }
    cena.chao.material.userData.detalhe.value = p.simples ? 0 : 1; cena.via.userData.detalhe(!p.simples); cena.mata.userData.capim.visible = !!p.grass; definirDetalheObra(p.modelos === 'completo'); document.body.classList.toggle('lightGraphics', !p.shadow); luzes(); redim()
  }
  // no celular a imagem se desloca para o trem não ficar atrás do cartão de comandos
  function enquadrar() {
    const W = innerWidth, H = innerHeight, x = !comandos.caixa.hidden && H < 550 ? .14 : 0, y = !comandos.caixa.hidden && W <= 560 && H > W ? .2 : 0
    if (x || y) camera.setViewOffset(W, H, x * W, y * H, W, H); else if (camera.view?.enabled) camera.clearViewOffset(); dirty = true
  }
  function redim() { camera.aspect = innerWidth / innerHeight; const [w, h] = resolution(quality.profile, innerWidth, innerHeight, devicePixelRatio); renderer.setSize(w, h, false); miniatura.ajustar(w, h, quality.profile.blur); enquadrar() }
  addEventListener('resize', redim)

  // ---- câmeras
  const ang = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), V = (x, y, z) => new T.Vector3(x, y, z)
  // Tomadas do modo Cinema: câmera parada na beira da via, seguindo o trem que passa; ou voos curtos.
  const FIXAS = [[24.5, 3.4, 44.5], [31, 1.3, -13.6], [12.5, 5.6, 2.6], [-24, 6.6, -14.5], [-54, 3.2, 26], [20.2, 1.5, -28.6], [-9, 1.5, 41.4], [14.6, 2.2, -11], [55, 2.4, 27], [-51.5, 2.5, -4], [-23, 3.2, 21.5], [62.8, 2.6, -20]]
  function novaTomada() {
    const vivos = sim.trens.map((t, i) => [i, pos(t, 3)]).filter(([i]) => sim.trens[i].estado !== 'vaga'), op = []
    for (const f of FIXAS) for (const [i, p] of vivos) { const d = Math.hypot(p[0] - f[0], p[2] - f[2]); if (d > 7 && d < 30 && sim.trens[i].v > .4) op.push({ tipo: 'fixa', f, i }) }
    for (const [i] of vivos) op.push({ tipo: 'lado', i, s: Math.random() < .5 ? -1 : 1 }, { tipo: 'frente', i }); op.push({ tipo: 'voo', a: Math.random() * 6.28 }, { tipo: 'girador', a: Math.random() * 6.28 })
    const fx = op.filter(o => o.tipo === 'fixa'); tomada = fx.length && Math.random() < .55 ? fx[Math.floor(Math.random() * fx.length)] : op[Math.floor(Math.random() * op.length)]; tomada.t = 0; if (tomada.i !== undefined) { foco = tomada.i; refresh() } sv.init = false
  }
  function camCinema(dt) {
    tCinema -= dt; if (tCinema <= 0 || !tomada) { novaTomada(); tCinema = tomada.tipo === 'fixa' ? 9 : 7.5 } tomada.t += dt
    const o = tomada, t = sim.trens[o.i ?? 0], p = pos(t, 6), d = dir(t, 6); let a, b, fov = 36
    if (o.tipo === 'fixa') { const c = pos(t, 3 + Math.min(12, o.t * 1.6)); a = V(...o.f); b = V(c[0], c[1] + .9, c[2]); fov = clamp(1000 / Math.max(14, a.distanceTo(b) * 1.25), 24, 52) }
    else if (o.tipo === 'lado') { const k = o.s * (6.4 - o.t * .12); a = V(p[0] - d[2] * k + d[0] * 3, p[1] + 1.35 + o.t * .06, p[2] + d[0] * k + d[2] * 3); b = V(p[0], p[1] + .95, p[2]); fov = 44 }
    else if (o.tipo === 'frente') { const h = pos(t, 0), e = dir(t, 1); a = V(h[0] + e[0] * 9 - e[2] * 2.7, h[1] + 1.9 + o.t * .1, h[2] + e[2] * 9 + e[0] * 2.7); b = V(h[0], h[1] + .9, h[2]); fov = 34 }
    else if (o.tipo === 'girador') { const z = o.a + o.t * .06; a = V(G.GIRADOR.x + Math.cos(z) * 14 + 3, 7.5, G.GIRADOR.z + Math.abs(Math.sin(z)) * 12 + 5); b = V(G.GIRADOR.x, .8, G.GIRADOR.z - 3); fov = 40 }
    else { const z = o.a + o.t * .045; a = V(4 + Math.cos(z) * 58, 25 - o.t * .5, 2 + Math.sin(z) * 48); b = V(2, 1, 0); fov = 40 }
    a.y = Math.max(a.y, G.altura(a.x, a.z) + .9); camera.fov = fov; sv.pos.copy(a); sv.alvo.copy(b); camera.position.copy(a); camera.lookAt(b)
  }
  let fixa = null // câmera livre, usada para fotos: [x, y, z, alvoX, alvoY, alvoZ, campo]
  function mover(dt) {
    if (fixa) { sv.pos.set(...fixa.slice(0, 3)); sv.alvo.set(...fixa.slice(3, 6)); camera.fov = fixa[6] ?? 42; camera.position.copy(sv.pos); camera.lookAt(sv.alvo); return }
    if (cinema) return camCinema(dt)
    const t = sim.trens[foco], k = 1 - Math.exp(-dt * 5); let p, a
    if (modo === 'mapa') { const d = Math.max(1, 1.45 / camera.aspect) * 128 * orbit.dist, e = orbit.el, z = orbit.az; a = V(7, 0, 7); p = V(7 + d * Math.sin(z) * Math.cos(e), d * Math.sin(e), 7 + d * Math.cos(z) * Math.cos(e)); camera.fov = 40 }
    else if (modo === 'externa' || modo === 'lateral') {
      const lat = modo === 'lateral', c = pos(t, lat && t.comprimento > 8 ? 6 : 2.6), e = dir(t, 4), r = (lat ? 12 : 10.6) * orbit.dist * Math.max(1, 1.05 / camera.aspect), base = Math.atan2(e[0], e[2]) + (lat ? Math.PI / 2 : .80) * (foco === 0 ? -1 : 1) + orbit.az, el2 = clamp((lat ? .20 : .33) + (orbit.el - .95), .06, 1.45)
      a = V(c[0], c[1] + 1, c[2]); p = V(c[0] + r * Math.sin(base) * Math.cos(el2), c[1] + 1 + r * Math.sin(el2), c[2] + r * Math.cos(base) * Math.cos(el2)); p.y = Math.max(p.y, G.altura(p.x, p.z) + 1.1); camera.fov = 42
    } else {
      const tras = modo === 'cauda', u = tras ? t.comprimento - .8 : FRENTE, e = tras ? dir(t, t.comprimento - 3).map(v => -v) : dir(t, 1), c = pos(t, u), yaw = Math.atan2(e[2], e[0]), pit = clamp(Math.atan2(e[1], Math.hypot(e[0], e[2])) * .6, -.14, .14)
      if (!sv.init) { sv.yaw = yaw; sv.pitch = pit } sv.yaw += ang(sv.yaw, yaw) * (1 - Math.exp(-dt * 6)); sv.pitch += (pit - sv.pitch) * (1 - Math.exp(-dt * 3)); olhar.yaw += (olhar.ay - olhar.yaw) * (1 - Math.exp(-dt * 6)); olhar.pitch += (olhar.ap - olhar.pitch) * (1 - Math.exp(-dt * 6))
      const Y = sv.yaw + olhar.yaw, P = sv.pitch + olhar.pitch - (tras ? .08 : .12); p = tras ? V(c[0], c[1] + 2.15, c[2]) : V(c[0] + 1.48 * e[0], c[1] + 1.52, c[2] + 1.48 * e[2]); a = V(p.x + Math.cos(Y) * Math.cos(P), p.y + Math.sin(P), p.z + Math.sin(Y) * Math.cos(P)); camera.fov = tras ? 58 : 64; camera.position.copy(p); camera.lookAt(a); sv.init = true; return
    }
    if (!sv.init) { sv.pos.copy(p); sv.alvo.copy(a); sv.init = true } const f = modo === 'mapa' ? 1 : k; sv.pos.lerp(p, f); sv.alvo.lerp(a, modo === 'mapa' ? 1 : Math.min(1, k * 2.2)); camera.position.copy(sv.pos); camera.lookAt(sv.alvo)
  }
  // ---- quadro
  const fum = TRENS.map(() => ({ v: 0, suspenso: false })), odo = [0, 0]; let antes = performance.now(), painelT = 0, dAnt = sim.trens.map(t => t.d), parado = 0
  aplicar(); colocar(); mover(1); camera.updateProjectionMatrix(); refresh()
  try { await Promise.race([renderer.compileAsync(scene, camera), new Promise(r => setTimeout(r, 9000))]) } catch { }
  antes = performance.now(); el('loading')?.remove()
  function quadro(agora) {
    const dt = clamp((agora - antes) / 1000, 0, .25); antes = agora; requestAnimationFrame(quadro); if (document.hidden) return
    const anda = !sim.pausado; if (anda) { sim.avancar(dt); dirty = true } else if ((parado += dt) > .2) { parado = 0; dirty = true }
    if (quality.sample(dt, anda)) aplicar()
    const f = sim.trens[foco], h = pos(f, 0); let outro = null, dist = 1e9; for (const t of sim.trens) if (t !== f) for (const u of [0, t.comprimento / 2, t.comprimento]) { const p = pos(t, u), d = Math.hypot(p[0] - h[0], p[1] - h[1], p[2] - h[2]); if (d < dist) { dist = d; outro = t } }
    sim.trens.forEach((t, i) => { const d = Math.max(0, t.d - dAnt[i]); dAnt[i] = t.d; if (t === f) odo[0] += d; else if (t === outro) odo[1] += d })
    if (dialog.open && som.buzinando) soltaTudo()
    som.quadro({ dt, trens: [{ d: odo[0], v: f.v }, { d: odo[1], v: outro.v }], foco: 0, distancia: dist, naPonte: [f, outro].map(t => { const [, s, id] = sim.onde(t, t.comprimento / 2); return G.ehPonte(id, s) }), dialogo: dialog.open })
    if (!dirty) return
    colocar(); ligarFumaca(); mover(Math.max(dt, .001))
    if ((painelT -= dt) < 0) {
      painelT = .22; central.atualizar(); comandos.atualizar(); const t = `${f.id} · ${f.perfil.nome} · ${sim.local(f)} · ${Math.round(f.v * KMH)} km/h`; if (status.textContent !== t) status.textContent = t
      for (const s of cena.sinais) { const d = sim.dono[s.seg]; const meu = Object.entries(sim.dono).find(([k, v]) => k === s.id && v === d); s.definir(!d ? 'livre' : meu ? 'atencao' : 'pare') }
    }
    const bordo = modo === 'cabine' && !cinema, aereo = modo === 'mapa' && !cinema || cinema && tomada?.tipo === 'voo'
    perto.uPerto.value = !bordo && !aereo && modo !== 'cauda' ? camera.position.distanceTo(sv.alvo) * .95 : 0
    scene.fog.near = aereo ? 500 : 80 * hora.nevoa; scene.fog.far = aereo ? 1300 : 50 + 330 * hora.nevoa; cena.serra.userData.neblina(scene.fog.color, aereo ? 5 * hora.nevoa : 1.25 * hora.nevoa)
    const todos = grupos.flat(); for (const p of cena.passagens) p.atualizar(anda ? dt : 0, todos)
    const mc = motorDe(foco); if (bordo) cabine(mc); for (const [m, c] of Object.entries(cabinas)) { c.visible = bordo && +m === mc; if (c.visible) { c.position.copy(grupos[foco][0].position); c.rotation.copy(grupos[foco][0].rotation); c.userData.panel.atualizar(f.v * KMH, true, false) } } locosE.forEach(o => { o.visible = true }); grupos.forEach((g, i) => { g[0].visible = !(bordo && i === foco) })
    fumaca.sincronizar(quality.profile); if (quality.profile.fumaca) { fumaca.definirLuz(hora.atual); fumaca.definirCamera(camera, bordo || modo === 'cauda'); fumaca.pausar(!anda); sim.trens.forEach((t, i) => { fum[i].v = t.v * KMH; const [, s, id] = sim.onde(t, 2); fum[i].suspenso = id === 'vaga' && t.v < .02 || id === G.TUNEL.trecho && s > G.TUNEL.de && s < G.TUNEL.ate }); fumaca.atualizar(anda ? dt : 0, fum) }
    cena.lago.userData.quadro(anda ? dt : 0)
    const c = aereo ? V(4, 0, 0) : sv.init || cinema ? sv.alvo : V(...h), ext = aereo ? 78 : 30, sc = bordo || modo === 'cauda' ? V(...h) : c
    if (sun.castShadow && sun.userData.ext !== ext) { sun.userData.ext = ext; Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 260 }); sun.shadow.camera.updateProjectionMatrix() }
    sun.target.position.set(Math.round(sc.x * 2) / 2, 0, Math.round(sc.z * 2) / 2); sun.position.copy(sun.target.position).addScaledVector(sunOff, aereo ? 3.4 : 1.7); sun.target.updateMatrixWorld()
    camera.updateProjectionMatrix(); hora.quadro(camera, grupos[foco][0], grupos, bordo, Math.min(dt, .1))
    if (quality.profile.blur) miniatura.desenhar(scene, camera, cinema ? (aereo ? -1 : camera.position.distanceTo(sv.alvo)) : focoMiniatura(modo, camera, sv.alvo)); else renderer.render(scene, camera)
    dirty = false
  }
  if (innerWidth >= 1000 && innerHeight >= 560) { comandos.abrir(true); refresh() }
  requestAnimationFrame(quadro)
  return { sim, comandos, focar, cena, camera, renderer, fixar(c) { fixa = c; dirty = true } }
}
