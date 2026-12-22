// Fumaça de diesel: um emissor independente por locomotiva, só na cena 3D, só no perfil Alto.
//   const fumaca = criarFumaca({ cena, camera })                      // não cria nada ainda
//   fumaca.definirLocomotivas([{ objeto: head, modelo: 0|1|2 }, …])   // lista simples; NÃO cria emissores
//   a cada quadro:  fumaca.sincronizar(quality.profile)               // cria/libera recursos conforme o perfil EFETIVO (Alto ou não)
//                   fumaca.atualizar(dt, [{ v: kmh, suspenso: bool }, …])   // dt = tempo REAL do quadro (0 ou pausado = congela)
//   fumaca.pausar(bool)   fumaca.limpar()   fumaca.definirCamera(camera, interna)   fumaca.custo()   fumaca.liberar()
// Perfis (src/quality.js): só `name === 'Alto'` liga o efeito. Leve e Equilibrado: nenhuma textura, geometria, material, partícula ou emissor é criado
// e `atualizar` retorna na primeira linha. No automático (qualityControl 'auto') o perfil efetivo cai de Alto para Equilibrado em carga: o chamador
// repassa `quality.profile` e tudo é liberado no mesmo quadro (ver sincronizar).
// Rodada 17: faixas (billboards) instanciadas com textura procedural de nuvem (ruído fractal, bordas difusas, 4 variações), giro e tamanho por partícula,
// turbulência suave e vento fraco, cor escurecida pela luz da hora (sem brilho próprio à noite) e esforço estimado por aceleração e SUBIDA
// (inclinação medida no movimento real do ponto de escape, sem depender de altitude absoluta). Um único sistema para Serra, Ponte e mapas originais.
// Coordenadas de mundo: a partícula nasce no ponto de escape já girado pela locomotiva e depois só obedece à própria velocidade (sobe, expande, desfaz).
// Não há cálculo por quadro que aloque: buffers fixos, índices e acumuladores escalares.
import * as THREE from 'three'

// ── pontos de escape (referencial local de src/models.js: frente = −X, +Y para cima, Z lateral) ─────────────────────────────────────────────
// A chaminé de descarga é o cilindro iron(−0,329; 1,653; 0; r 0,119; h 0,14) com tampa preta em 1,726, comum aos três modelos, no capô logo atrás da
// cabine (cabine −1,45±0,42; ventiladores de refrigeração em x 1,03–1,99 nos modelos 0 e 2 e grade/freio dinâmico em 1,0–2,3 no modelo 1).
// A fumaça nasce 0,06 acima da tampa. Aproximação: os três modelos compartilham o mesmo cilindro; só a altura do teto vizinho difere.
export const PONTOS_ESCAPE = Object.freeze([
  Object.freeze({ modelo: 'EMD SD40-2', local: Object.freeze([0.93, 1.70, 0]) }),
  Object.freeze({ modelo: 'GE U28CG', local: Object.freeze([0.55, 1.70, 0]) }),
  Object.freeze({ modelo: 'GE C39-8', local: Object.freeze([0.72, 1.73, 0]) }),
  Object.freeze({ modelo: 'EMD FT', local: Object.freeze([1.45, 1.80, 0]) }),
  Object.freeze({ modelo: 'EMD SW1200', local: Object.freeze([-1.05, 1.72, 0]) })
])
export const AREAS_EVITADAS = Object.freeze({ cabine: [-1.87, -1.03], ventiladores: [1.0, 2.3] })

export const PARAMETROS = Object.freeze({
  porEmissor: 40,            // partículas simultâneas por locomotiva
  baseParada: 0.8, baseMarcha: 3.4,   // partículas/s: fio quase imperceptível parado; plumas discretas em velocidade estável
  alfaParada: 0.05, alfaMarcha: 0.075, alfaBaforada: 0.26, alfaSubida: 0.15,
  limiteAceleracao: 1.0,     // km/h/s a partir do qual há baforada
  baforadaMax: 12,           // partículas/s extras (proporcional à aceleração)
  subidaMax: 0.06,           // inclinação (subida/avanço) em que o esforço é máximo
  subidaExtra: 6,            // partículas/s extras na subida máxima
  arranque: 4,               // rajada ao sair do repouso
  vida: 2.6, vidaBaforada: 3.2,
  subida: 0.55, arrasto: 0.9, herda: 0.22,
  tamanhoIni: 0.22, tamanhoFim: 1.25,
  turbulencia: 0.5, vento: Object.freeze([0.1, 0.05]), // u/s², u/s (x, z) em coordenadas do mundo
  distanciaCamera: [1.5, 4.5], // fade perto da câmera interna (unidades do mundo)
  dtMaximo: 0.5
})
const P = PARAMETROS
const KMH_PARA_UPS = 1 / 3.6 / 3 // km/h → unidades do mundo por segundo (1 unidade = 3 m)

export const ehAlto = perfil => perfil === 'high' || perfil?.name === 'Alto' || !!perfil?.fumaca

// Mesma regra do túnel de view.js (along/across em relação a track.tunnel {x,z,yaw}); folga de 2,7 do fade em volta do portal.
export function dentroDoTunel(tunel, x, z, { meioComprimento = 6.5, meiaLargura = 2.5 } = {}) {
  if (!tunel) return false
  const dx = x - tunel.x, dz = z - tunel.z, along = Math.abs(dx * Math.cos(tunel.yaw) - dz * Math.sin(tunel.yaw)), across = Math.abs(dx * Math.sin(tunel.yaw) + dz * Math.cos(tunel.yaw))
  return along < meioComprimento && across < meiaLargura
}

// Luz de cada hora (multiplica o tom cinza): à noite a fumaça é uma sombra escura, nunca um brilho.
export const LUZ_HORA = Object.freeze({ dia: Object.freeze([1, 1, 1]), tarde: Object.freeze([1, 0.78, 0.6]), noite: Object.freeze([0.2, 0.23, 0.34]) })

// Atlas 2×2 de 64×64 (128×128, só canal alfa útil): nuvem com borda difusa e irregular (domínio distorcido por ruído fractal), sem círculo perfeito.
let atlasDados
function atlas() {
  if (atlasDados) return atlasDados
  const N = 128, C = 64, d = new Uint8Array(N * N * 4)
  const h = (i, j, s) => { let x = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 2147483647); x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296 }
  const vn = (x, y, s) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = h(xi, yi, s), b = h(xi + 1, yi, s), c = h(xi, yi + 1, s), e = h(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v }
  const fbm = (x, y, s) => 0.5 * vn(x, y, s) + 0.28 * vn(x * 2.1, y * 2.1, s + 5) + 0.15 * vn(x * 4.3, y * 4.3, s + 9) + 0.07 * vn(x * 8.7, y * 8.7, s + 13)
  for (let v = 0; v < 4; v++) for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    const px = (i + 0.5) / C * 2 - 1, py = (j + 0.5) / C * 2 - 1, s = 100 + v * 31
    const wx = px + (fbm(px * 2 + 4, py * 2 + 4, s) - 0.5) * 0.9, wy = py + (fbm(px * 2 + 9, py * 2 + 1, s + 1) - 0.5) * 0.9
    const r = Math.hypot(wx, wy), n = fbm(px * 3 + 7, py * 3 + 7, s + 2)
    let a = Math.max(0, Math.min(1, (1 - r) / 0.85)); a = a * a * (3 - 2 * a)
    a *= 0.45 + 0.75 * n
    const rb = Math.hypot(px, py), borda = Math.max(0, Math.min(1, (0.96 - rb) / 0.2)) // garante alfa 0 na borda da célula (sem emenda entre variações)
    a = Math.min(1, a) * borda
    const k = ((((v >> 1) * C + j) * N) + (v & 1) * C + i) * 4
    d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = Math.round(255 * a)
  }
  return atlasDados = d
}
function texturaNuvem() {
  const t = new THREE.DataTexture(atlas(), 128, 128, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t
}
const VERT = 'attribute vec3 iPos;attribute float iAlfa;attribute float iTam;attribute float iTom;attribute float iRot;attribute float iVar;varying float vA;varying float vT;varying vec2 vUv;'
  + 'void main(){vec4 mv=viewMatrix*modelMatrix*vec4(iPos,1.);float c=cos(iRot),s=sin(iRot);vec2 q=vec2(c*position.x-s*position.y,s*position.x+c*position.y)*iTam;mv.xy+=q;gl_Position=projectionMatrix*mv;'
  + 'vA=iAlfa;vT=iTom;vec2 cel=vec2(mod(iVar,2.),floor(iVar*.5));vUv=(cel+position.xy+.5)*.5;}'
const FRAG = 'uniform sampler2D uMapa;uniform vec3 uLuz;varying float vA;varying float vT;varying vec2 vUv;void main(){float m=texture2D(uMapa,vUv).a*vA;if(m<.004)discard;gl_FragColor=vec4(vec3(vT)*uLuz,m);}'

function aleatorio(semente) { let a = semente >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

export function criarFumaca({ cena, camera = null, maxEmissores = 2, alturaPx = 720, fov = 40 } = {}) {
  if (!cena?.add) throw new TypeError('cena obrigatória')
  let alvos = [], rec = null, pausado = false, cam = camera, camInterna = false, luz = LUZ_HORA.dia
  const est = { criacoes: 0, liberacoes: 0, atualizacoes: 0 }
  const lim = (v, a, b) => v < a ? a : v > b ? b : v

  function criarRecursos() {
    const n = P.porEmissor, cap = n * Math.max(1, maxEmissores)
    const pos = new Float32Array(cap * 3), alfa = new Float32Array(cap), tam = new Float32Array(cap), tom = new Float32Array(cap), rot = new Float32Array(cap), variante = new Float32Array(cap)
    const idade = new Float32Array(cap).fill(1e9), vida = new Float32Array(cap).fill(1), vel = new Float32Array(cap * 3), a0 = new Float32Array(cap), t0 = new Float32Array(cap)
    const fase = new Float32Array(cap), giro = new Float32Array(cap), esc = new Float32Array(cap).fill(1)
    const geo = new THREE.InstancedBufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3])
    for (const [nome, arr, it] of [['iPos', pos, 3], ['iAlfa', alfa, 1], ['iTam', tam, 1], ['iTom', tom, 1], ['iRot', rot, 1], ['iVar', variante, 1]]) { const at = new THREE.InstancedBufferAttribute(arr, it); at.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(nome, at) }
    geo.instanceCount = cap
    const mapa = texturaNuvem()
    const mat = new THREE.ShaderMaterial({ uniforms: { uMapa: { value: mapa }, uLuz: { value: new THREE.Vector3(...luz) } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false })
    const pontos = new THREE.Mesh(geo, mat); pontos.frustumCulled = false; pontos.name = 'fumaca-diesel'; pontos.renderOrder = 5
    cena.add(pontos)
    const emissores = alvos.slice(0, maxEmissores).map((a, i) => novoEmissor(i, n))
    est.criacoes++
    return { n, cap, pos, alfa, tam, tom, rot, variante, idade, vida, vel, a0, t0, fase, giro, esc, geo, mat, mapa, pontos, emissores }
  }
  const novoEmissor = (i, n) => ({ i, base: i * n, cabeca: 0, acc: 0, vAnt: null, aSuave: 0, inclSuave: 0, x: NaN, y: 0, z: NaN, vx: 0, vz: 0, rng: aleatorio(1234 + i * 977) })
  function liberarRecursos() {
    if (!rec) return
    rec.pontos.removeFromParent(); rec.geo.dispose(); rec.mat.dispose(); rec.mapa.dispose(); rec = null; est.liberacoes++
  }
  function zerar(e) {
    const r = rec; for (let k = e.base; k < e.base + r.n; k++) { r.idade[k] = 1e9; r.alfa[k] = 0; r.tam[k] = 0 }
    e.acc = 0; e.vAnt = null; e.aSuave = 0; e.inclSuave = 0; e.vx = e.vz = 0; e.x = e.z = NaN; r.geo.attributes.iAlfa.needsUpdate = r.geo.attributes.iTam.needsUpdate = true
  }
  // esf: 0 (fio discreto) a 1 (esforço máximo: arranque ou subida forte); alfa, vida e tom dependem dele
  function nascer(e, x, y, z, vx, vz, esf, alfaBase = P.alfaMarcha) {
    const r = rec, k = e.base + e.cabeca; e.cabeca = (e.cabeca + 1) % r.n
    const rnd = e.rng, j = 0.05, k3 = k * 3
    r.pos[k3] = x + (rnd() - 0.5) * j; r.pos[k3 + 1] = y; r.pos[k3 + 2] = z + (rnd() - 0.5) * j
    r.vel[k3] = vx * P.herda + (rnd() - 0.5) * 0.08; r.vel[k3 + 1] = P.subida * (0.75 + rnd() * 0.5); r.vel[k3 + 2] = vz * P.herda + (rnd() - 0.5) * 0.08
    r.idade[k] = 0; r.vida[k] = (P.vida + (P.vidaBaforada - P.vida) * esf) * (0.85 + rnd() * 0.3)
    r.a0[k] = alfaBase + (esf >= 0.999 ? P.alfaBaforada - alfaBase : (P.alfaSubida - alfaBase) * esf * 0.9); r.t0[k] = 0.29 - 0.17 * esf; r.tom[k] = r.t0[k]
    r.fase[k] = rnd() * 6.2832; r.giro[k] = (rnd() - 0.5) * 0.9; r.rot[k] = rnd() * 6.2832; r.esc[k] = 0.8 + rnd() * 0.5; r.variante[k] = Math.floor(rnd() * 4) % 4
  }
  const _o = new THREE.Vector3()
  function emitirDe(e, alvo, v, suspenso, dtE) {
    const r = rec, ob = alvo.objeto, L = PONTOS_ESCAPE[alvo.modelo]?.local ?? PONTOS_ESCAPE[0].local
    ob.updateWorldMatrix(true, false) // inclui inclinação (rampa), curva e qualquer rolagem do objeto: o escape fica na chaminé real
    _o.set(L[0], L[1], L[2]).applyMatrix4(ob.matrixWorld)
    const wx = _o.x, wy = _o.y, wz = _o.z
    if (!Number.isNaN(e.x) && Math.hypot(wx - e.x, wz - e.z) > 2.5 + v * KMH_PARA_UPS * 3 * Math.max(dtE, 0.05) + 0.5) { zerar(e) } // reposicionamento: limpa
    const primeiro = e.vAnt === null, acel = primeiro ? 0 : (v - e.vAnt) / Math.max(dtE, 1e-3)
    e.aSuave += (acel - e.aSuave) * (1 - Math.exp(-dtE / 0.25)); const aS = e.aSuave
    // velocidade real do ponto de escape (vale também em ré) e inclinação ao longo do movimento (subida > 0)
    let vx = e.vx, vz = e.vz
    if (!primeiro && !Number.isNaN(e.x)) {
      const dx = wx - e.x, dz = wz - e.z, dh = Math.hypot(dx, dz), k = 1 - Math.exp(-dtE / 0.15)
      vx += (dx / dtE - vx) * k; vz += (dz / dtE - vz) * k
      if (dh > 1e-3 && v >= 0.5) e.inclSuave += ((wy - e.y) / dh - e.inclSuave) * (1 - Math.exp(-dtE / 0.4))
    }
    if (v < 0.5) e.inclSuave *= Math.exp(-dtE / 0.4)
    const incl = lim(e.inclSuave, -0.3, 0.3), parado = v < 0.5
    if (!suspenso) {
      if (e.vAnt !== null && e.vAnt < 1 && v >= 1 && acel > 0.5) for (let i = 0; i < P.arranque; i++) nascer(e, wx, wy, wz, vx, vz, 1)
      let taxa = parado ? P.baseParada : P.baseMarcha, esf = 0
      if (aS < -P.limiteAceleracao || incl < -0.02) taxa *= 0.25 // frenagem e descida: quase nada
      else {
        const ea = aS > P.limiteAceleracao ? lim((aS - P.limiteAceleracao) / 3, 0, 1) : 0, es = lim(incl / P.subidaMax, 0, 1)
        if (aS > P.limiteAceleracao) taxa += Math.min(P.baforadaMax, 3 * aS)
        taxa += P.subidaExtra * es; esf = Math.max(ea >= 0.999 ? 1 : ea * 0.9, es * 0.9)
        if (aS > P.limiteAceleracao && ea < 0.999) esf = Math.max(esf, 0.6)
      }
      e.acc += taxa * dtE; let guarda = r.n
      while (e.acc >= 1 && guarda-- > 0) { e.acc -= 1; nascer(e, wx, wy, wz, vx, vz, esf, parado ? P.alfaParada : P.alfaMarcha) }
      if (guarda <= 0) e.acc = 0
    } else e.acc = 0
    e.vAnt = v; e.x = wx; e.y = wy; e.z = wz; e.vx = vx; e.vz = vz
  }

  const api = {
    definirLocomotivas(lista) { alvos = lista; if (rec && alvos.length > maxEmissores) throw new RangeError('mais locomotivas do que emissores'); if (rec) rec.emissores = alvos.map((a, i) => rec.emissores[i] ?? novoEmissor(i, rec.n)); return alvos.length },
    sincronizar(perfil) { const quer = ehAlto(perfil); if (quer && !rec) rec = criarRecursos(); else if (!quer && rec) liberarRecursos(); return !!rec },
    definirCamera(c, interna) { cam = c; camInterna = !!interna },
    definirViewport() { /* billboards em unidades de mundo: independem da resolução; mantido por compatibilidade */ },
    definirLuz(hora) { luz = Array.isArray(hora) ? hora : (LUZ_HORA[hora] ?? LUZ_HORA.dia); if (rec) rec.mat.uniforms.uLuz.value.set(...luz) },
    pausar(v = !pausado) { pausado = !!v; return pausado },
    get pausado() { return pausado },
    limpar() { if (rec) rec.emissores.forEach(zerar) },
    atualizar(dt, estados) {
      if (!rec || pausado || !(dt > 0)) return false
      est.atualizacoes++
      const dtE = Math.min(dt, P.dtMaximo), r = rec
      for (let i = 0; i < r.emissores.length; i++) { const al = alvos[i], es = estados[i]; if (al && es) emitirDe(r.emissores[i], al, es.v, !!es.suspenso, dtE) }
      const arr = Math.exp(-P.arrasto * dtE), cp = cam?.position, [d0, d1] = P.distanciaCamera, [wx, wz] = P.vento, tur = P.turbulencia
      for (let k = 0; k < r.cap; k++) {
        const id = r.idade[k]
        if (id >= r.vida[k]) { if (r.alfa[k] !== 0) { r.alfa[k] = 0; r.tam[k] = 0 } continue }
        const t = id + dtE; r.idade[k] = t
        if (t >= r.vida[k]) { r.alfa[k] = 0; r.tam[k] = 0; continue }
        const u = t / r.vida[k], k3 = k * 3, ph = r.fase[k]
        // turbulência suave (cresce com a idade) e vento fraco; o arrasto puxa a velocidade horizontal para o vento
        const f = tur * u * dtE
        r.vel[k3] = r.vel[k3] * arr + (Math.sin(t * 1.9 + ph) * f) + wx * dtE; r.vel[k3 + 2] = r.vel[k3 + 2] * arr + (Math.cos(t * 1.5 + ph * 1.3) * f) + wz * dtE
        r.vel[k3 + 1] *= Math.exp(-0.35 * dtE)
        r.pos[k3] += r.vel[k3] * dtE; r.pos[k3 + 1] += r.vel[k3 + 1] * dtE; r.pos[k3 + 2] += r.vel[k3 + 2] * dtE
        let fc = 1
        if (camInterna && cp) { const d = Math.hypot(r.pos[k3] - cp.x, r.pos[k3 + 1] - cp.y, r.pos[k3 + 2] - cp.z); fc = d <= d0 ? 0 : d >= d1 ? 1 : (d - d0) / (d1 - d0) }
        const entra = t >= 0.25 ? 1 : (t / 0.25) * (t / 0.25) * (3 - 2 * t / 0.25)
        r.alfa[k] = r.a0[k] * entra * Math.pow(1 - u, 1.5) * fc
        r.tam[k] = (P.tamanhoIni + (P.tamanhoFim - P.tamanhoIni) * Math.sqrt(u)) * r.esc[k]
        r.tom[k] = r.t0[k] + (0.62 - r.t0[k]) * u
        r.rot[k] += r.giro[k] * dtE
      }
      const g = r.geo.attributes; g.iPos.needsUpdate = g.iAlfa.needsUpdate = g.iTam.needsUpdate = g.iTom.needsUpdate = g.iRot.needsUpdate = true
      return true
    },
    particulasVivas() { if (!rec) return 0; let c = 0; for (let k = 0; k < rec.cap; k++) if (rec.idade[k] < rec.vida[k] && rec.alfa[k] > 0) c++; return c },
    particulas(emissor) { if (!rec) return []; const e = rec.emissores[emissor], out = []; for (let k = e.base; k < e.base + rec.n; k++) if (rec.idade[k] < rec.vida[k]) out.push({ x: rec.pos[k * 3], y: rec.pos[k * 3 + 1], z: rec.pos[k * 3 + 2], alfa: rec.alfa[k], idade: rec.idade[k], tam: rec.tam[k], tom: rec.tom[k] }); return out },
    custo() { return { ativo: !!rec, emissores: rec?.emissores.length ?? 0, particulasMax: rec ? rec.cap : 0, chamadasDeDesenho: rec ? 1 : 0, texturas: rec ? 1 : 0, ...est } },
    get recursos() { return rec },
    liberar() { liberarRecursos(); alvos = [] }
  }
  return api
}
