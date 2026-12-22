// Percursos fechados para a cena `bridge.js` (substituem os retornos "invisíveis", em que o trem some à esquerda e
// reaparece à direita). Funções puras, sem DOM, sem Three.js, sem import.
// Unidades: unidades da cena (1 unidade = 3 m); `...M` = metros. Plano XZ como em track.js: x para a direita, z "para baixo" no mapa
// (norte = −Z, sul = +Z). Ângulos como track.js: route(d) → [x, z, yaw], onde yaw = π − rumo e o rumo (direção do movimento no
// plano) é (cos rumo, sin rumo) = (−cos yaw, sin yaw). Os trens andam para +X na ponte (rumo 0, yaw π).
//
// DOIS PERCURSOS, cada um um "estádio" fechado de uma volta só:
//   trecho comum   reta de x = −25 a x = +25 em z = 0 (passa pela ponte em x = 0), igual para os dois, 50 unidades (150 m);
//   curva de saída semicírculo de raio R em x = +25, para o norte (N, raio 8) ou para o sul (S, raio 10), tangente às duas retas;
//   retorno        reta de volta de x = +25 até −25 em z = −2R (N) ou +2R (S), no sentido oposto;
//   curva de volta semicírculo de raio R em x = −25 que fecha a volta, tangente.
// Comprimento = 100 + 2πR (N: 150,27; S: 162,83 unidades = 450,8 m e 488,5 m). Raio mínimo 6 (verificado). d = 0 é o meio da reta de
// retorno (x = 0), então o trem de cada rota começa sua volta a ~38 unidades da entrada do trecho comum.
// Os dois percursos só coincidem no trecho comum; fora dele os trilhos se afastam como num desvio (tangentes na junção).
// ÁGUA: o rio (agua.js, |x| ≤ 6, |z| ≤ 40) é atravessado uma vez por cada retorno, em (0, ∓2R): são as travessias adicionais, que
// pedem uma segunda ponte de 12 unidades cada (cabem: a reta de retorno tem 50). Veja `travessiasDeAgua`.

export const METROS_POR_UNIDADE = 3
export const TRECHO_COMUM = Object.freeze({ xDe: -25, xAte: 25, z: 0, comprimento: 50 })
export const RIO_DEMO = Object.freeze({ meiaLargura: 6, meiaCompr: 40 }) // mesmo de agua.js (RIO)
export const RAIO_MINIMO = 6
const PI = Math.PI, TAU = 2 * PI

const mod = (d, n) => ((d % n) + n) % n
const yawDe = rumo => PI - (mod(rumo + PI, TAU) - PI) // rumo normalizado em [−π, π): yaw em (0, 2π]
function checarRaio(r, nome) {
  if (!Number.isFinite(r) || r < RAIO_MINIMO) throw new RangeError(`raio ${nome} deve ser um número ≥ ${RAIO_MINIMO} (recebido ${r})`)
}

// Monta uma rota fechada com a "tartaruga": segmentos de reta e arco com rumo contínuo.
function montar(lado, raio, id, nome) {
  const R = raio, W = 2 * R, sig = lado < 0 ? -1 : 1 // sig: sentido da curva (−1 = para o norte, +1 = para o sul)
  const segs = []
  let x = 0, z = lado * W, h = PI, d = 0
  // começa no meio da reta de retorno, indo para −X
  const reta = c => { segs.push({ t: 'L', d0: d, len: c, x0: x, z0: z, h }); x += c * Math.cos(h); z += c * Math.sin(h); d += c }
  const meiaVolta = (s) => {
    // centro = posição + R·s·(−sen h, cos h)
    const cx = x + R * s * -Math.sin(h), cz = z + R * s * Math.cos(h)
    const vx = x - cx, vz = z - cz
    segs.push({ t: 'A', d0: d, len: PI * R, cx, cz, R, s, vx, vz, h })
    const a = s * PI, c = Math.cos(a), sn = Math.sin(a)
    x = cx + vx * c - vz * sn; z = cz + vx * sn + vz * c; h += a; d += PI * R
  }
  reta(25); meiaVolta(sig === -1 ? -1 : 1)
  // chegou em (−25, 0) com rumo 0 (para +X)
  reta(50); meiaVolta(sig === -1 ? -1 : 1)
  reta(25)
  const length = d
  function route(dist) {
    const s = mod(dist, length)
    let i = segs.length - 1
    while (i > 0 && segs[i].d0 > s) i--
    const g = segs[i], u = s - g.d0
    if (g.t === 'L') return [g.x0 + u * Math.cos(g.h), g.z0 + u * Math.sin(g.h), yawDe(g.h)]
    const a = g.s * u / g.R, c = Math.cos(a), sn = Math.sin(a)
    return [g.cx + g.vx * c - g.vz * sn, g.cz + g.vx * sn + g.vz * c, yawDe(g.h + a)]
  }
  return { id, nome, lado: lado < 0 ? 'norte' : 'sul', raio: R, segs, length, route }
}

// Cruzamentos da rota com o retângulo do rio, fora do trecho comum: runs contínuos de d.
function travessias(rota, passo = 0.02) {
  const { length, route } = rota, out = []
  const n = Math.round(length / passo)
  const dentro = i => { const [x, z] = route(i * passo); return Math.abs(x) <= RIO_DEMO.meiaLargura + 1e-9 && Math.abs(z) <= RIO_DEMO.meiaCompr }
  let ini = -1
  for (let i = 0; i < n; i++) if (!dentro(i)) { ini = i; break }
  if (ini < 0) return out
  let run = null
  for (let k = 1; k <= n; k++) {
    const i = (ini + k) % n
    if (dentro(i)) { if (!run) { run = { de: i, ate: i }; out.push(run) } else run.ate = i } else run = null
  }
  return out.map(r => {
    const de = r.de * passo, ate = r.ate * passo, span = mod(ate - de, length)
    const meio = mod(de + span / 2, length), [x, z, yaw] = route(meio)
    const noComum = Math.abs(z - TRECHO_COMUM.z) < 1e-6 && Math.abs(x) <= 6
    // reta? as pontas da travessia têm de estar na mesma direção
    const reta = Math.abs(Math.sin(route(de)[2] - route(ate)[2])) < 1e-6 && Math.abs(Math.sin(route(de)[2] - route(meio)[2])) < 1e-6
    return {
      de, ate, comprimento: Math.round((span + passo) * 100) / 100, centro: [x, z], yaw, reta,
      tipo: noComum ? 'ponte-principal' : 'ponte-adicional', cabeUmaPonteDe12: reta && span + passo >= 12 - 1e-9
    }
  })
}

export function rotasDemo({ raioNorte = 8, raioSul = 10 } = {}) {
  checarRaio(raioNorte, 'norte'); checarRaio(raioSul, 'sul')
  const rotas = [montar(-1, raioNorte, 'N', 'Retorno norte'), montar(1, raioSul, 'S', 'Retorno sul')]
  for (const r of rotas) {
    r.comprimentoM = r.length * METROS_POR_UNIDADE
    r.inicioComum = 25 + PI * r.raio // d em que o trem entra no trecho comum (x = −25)
    r.fimComum = r.inicioComum + TRECHO_COMUM.comprimento
    r.aproximacaoM = r.inicioComum * METROS_POR_UNIDADE
    r.travessiasDeAgua = travessias(r)
    r.amostras = (passo = 0.5) => { const a = []; for (let d = 0; d < r.length - 1e-9; d += passo) a.push(r.route(d)); return a }
    r.larguraTotal = 2 * r.raio // do eixo comum ao eixo do retorno (|z| máximo)
    delete r.segs
  }
  return {
    trechoComum: TRECHO_COMUM, rio: RIO_DEMO, rotas,
    travessiasDeAgua: rotas.flatMap(r => r.travessiasDeAgua.filter(t => t.tipo === 'ponte-adicional').map(t => ({ rota: r.id, ...t }))),
    // parâmetros para despacho.mjs (metros): cada rota com a sua volta e a aproximação ao trecho comum
    paraDespacho: () => ({ trecho: TRECHO_COMUM.comprimento * METROS_POR_UNIDADE, trens: rotas.map(r => ({ id: r.id, nome: r.nome, aproximacao: r.aproximacaoM, volta: r.comprimentoM })) }),
    planta: () => plantaSVG(rotas)
  }
}

// Planta em SVG (texto puro) para revisão: rotas, rio, trecho comum, pontes e escala. Sem scripts nem links externos.
export function plantaSVG(rotas, opcoes = {}) {
  const { mx = 50, mz = 32, escala = 10 } = opcoes, w = 2 * mx, h = 2 * mz
  const X = x => +(x + mx).toFixed(2), Z = z => +(z + mz).toFixed(2)
  const cores = { N: '#c2410c', S: '#1d4ed8' }
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * escala}" height="${h * escala}" font-family="sans-serif" font-size="1.7">\n`
  s += `<rect width="${w}" height="${h}" fill="#e7efd8"/>\n`
  for (let g = -mx; g <= mx; g += 10) s += `<path d="M${X(g)} 0V${h}" stroke="#00000014" stroke-width=".08"/>\n`
  for (let g = -mz; g <= mz; g += 10) s += `<path d="M0 ${Z(g)}H${w}" stroke="#00000014" stroke-width=".08"/>\n`
  s += `<rect id="rio" x="${X(-RIO_DEMO.meiaLargura)}" y="${Z(-RIO_DEMO.meiaCompr)}" width="${2 * RIO_DEMO.meiaLargura}" height="${2 * RIO_DEMO.meiaCompr}" fill="#8cc4dc" opacity=".8"/>\n`
  s += `<text x="${X(0)}" y="${Z(-30)}" text-anchor="middle" fill="#245">rio (agua.js)</text>\n`
  for (const r of rotas) {
    const pts = []
    for (let d = 0; d <= r.length + 1e-9; d += 0.25) { const [x, z] = r.route(d); pts.push(`${X(x)},${Z(z)}`) }
    s += `<polyline id="rota-${r.id}" fill="none" stroke="${cores[r.id] || '#333'}" stroke-width=".5" points="${pts.join(' ')}"/>\n`
  }
  s += `<path id="trecho-comum" d="M${X(TRECHO_COMUM.xDe)} ${Z(0)}H${X(TRECHO_COMUM.xAte)}" stroke="#16a34a" stroke-width=".9" opacity=".75"/>\n`
  s += `<rect id="ponte-principal" x="${X(-6)}" y="${Z(-1.9)}" width="12" height="3.8" fill="none" stroke="#111" stroke-width=".25"/>\n`
  for (const r of rotas) for (const t of r.travessiasDeAgua.filter(q => q.tipo === 'ponte-adicional')) {
    s += `<rect class="ponte-adicional" x="${X(t.centro[0] - 6)}" y="${Z(t.centro[1] - 1.9)}" width="12" height="3.8" fill="none" stroke="#111" stroke-width=".25" stroke-dasharray=".6 .4"/>\n`
  }
  for (const [x, t] of [[-25, 'x = −25'], [25, 'x = 25']]) s += `<text x="${X(x)}" y="${Z(1.9)}" text-anchor="middle">${t}</text>\n`
  s += `<text x="${X(0)}" y="${Z(-2.6)}" text-anchor="middle" font-weight="bold">trecho comum · ponte</text>\n`
  rotas.forEach((r, i) => { s += `<text x="${X(-47)}" y="${Z(-29 + i * 2.4)}" fill="${cores[r.id] || '#333'}">${r.nome}: R ${r.raio}, ${r.length.toFixed(1)} u = ${r.comprimentoM.toFixed(0)} m</text>\n` })
  s += `<path d="M${X(30)} ${Z(29)}h10" stroke="#000" stroke-width=".3"/><text x="${X(35)}" y="${Z(28)}" text-anchor="middle">10 unidades (30 m)</text>\n`
  s += `<text x="${X(-47)}" y="${Z(-26.4)}" fill="#555">N = −Z (cima)</text>\n</svg>\n`
  return s
}
