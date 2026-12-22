// Serra das Pontes · texturas procedurais (geradas uma vez em canvas 2D, sem arquivos nem rede) e materiais.
// Todas são ladrilháveis (ruído periódico), com mipmaps e anisotropia, então não cintilam à distância.
import {comNeve} from './neve.js'
import * as T from 'three'

const hash = (i, j, s) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const mod = (a, p) => ((a % p) + p) % p
function vn(x, y, per, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  const a = hash(mod(xi, per), mod(yi, per), s), b = hash(mod(xi + 1, per), mod(yi, per), s), c = hash(mod(xi, per + 0) , mod(yi + 1, per), s), d = hash(mod(xi + 1, per), mod(yi + 1, per), s)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
export function fbm(u, v, base, oct, s = 1) { let r = 0, a = 0.5, n = 0; for (let o = 0; o < oct; o++) { const per = base << o; r += a * vn(u * per, v * per, per, s + o * 7); n += a; a *= 0.5 } return r / n }
// Pontos característicos de células (Worley) periódicos: distâncias ao mais próximo (f1) e ao segundo (f2) e id da célula.
function worley(u, v, cel, s) {
  const x = u * cel, y = v * cel, xi = Math.floor(x), yi = Math.floor(y)
  let f1 = 9, f2 = 9, id = 0
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const ci = mod(xi + a, cel), cj = mod(yi + b, cel), px = xi + a + hash(ci, cj, s), py = yi + b + hash(ci, cj, s + 5)
    const d = Math.hypot(x - px, y - py)
    if (d < f1) { f2 = f1; f1 = d; id = hash(ci, cj, s + 9) } else if (d < f2) f2 = d
  }
  return {f1, f2, id}
}
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const hex = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255]
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k]
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

function textura(tam, fn, {cor = true, repetir = true} = {}) {
  const c = document.createElement('canvas'); c.width = c.height = tam
  const ctx = c.getContext('2d'), img = ctx.createImageData(tam, tam), d = img.data
  for (let j = 0; j < tam; j++) for (let i = 0; i < tam; i++) {
    const [r, g, b] = fn((i + 0.5) / tam, (j + 0.5) / tam), k = (j * tam + i) * 4
    d[k] = clamp(r, 0, 255); d[k + 1] = clamp(g, 0, 255); d[k + 2] = clamp(b, 0, 255); d[k + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  const t = new T.CanvasTexture(c)
  if (repetir) t.wrapS = t.wrapT = T.RepeatWrapping
  if (cor) t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true
  return t
}

export const GERADORES = {
  // grama: tons de verde com tufos, folhas e manchas secas; média neutra para a cor por vértice atuar
  grama: (u, v) => {
    const n = fbm(u, v, 4, 4, 3), m = fbm(u, v, 16, 2, 11), fio = vn(u * 96, v * 28, 96, 5) * 0.6 + vn(u * 40, v * 70, 40, 8) * 0.4
    let c = mix(hex(0x4b7a2b), hex(0x86a84a), clamp(n * 1.25 - 0.1))
    c = mix(c, hex(0xa3a652), clamp((m - 0.62) * 3) * 0.45)
    c = mul(c, 0.78 + 0.44 * fio)
    const e = hash(Math.floor(u * 256), Math.floor(v * 256), 4)
    if (e > 0.93) c = mix(c, hex(0xc3cf75), 0.5); else if (e < 0.07) c = mul(c, 0.72)
    return c
  },
  terra: (u, v) => {
    const n = fbm(u, v, 4, 4, 21), p = worley(u, v, 22, 3)
    let c = mix(hex(0x66503a), hex(0x8a7a62), n)
    c = mul(c, 0.85 + 0.3 * fbm(u, v, 32, 2, 4))
    if (p.f1 < 0.18 && p.id > 0.55) c = mix(c, mix(hex(0x7d7568), hex(0xa39a8a), p.id), 0.6)
    return c
  },
  // rocha estratificada de corte (rodada 17): estratos inclinados com espessuras desiguais, fraturas (Worley) claras nas arestas e escuras no fundo,
  // grãos finos por pixel, manchas de óxido e escorrimentos verticais; tons de cinza-quente a ocre sem repetição visível (duas escalas no shader)
  rocha: (u, v) => {
    const w = fbm(u, v, 4, 3, 31), larg = 0.55 + 0.45 * vn(u * 3, v * 9, 9, 77), est = (v + 0.12 * w + 0.05 * Math.sin(u * 6.28) + 0.03 * vn(u * 6, v * 6, 6, 2)) * 7
    const faixa = Math.sin(est * 6.28) * 0.5 + 0.5, fe = Math.abs(Math.sin(est * 3.14))
    let c = mix(hex(0x625b50), hex(0x9c917c), clamp(faixa * 0.55 * larg + w * 0.55 - 0.15))
    c = mix(c, hex(0x7d5f46), clamp(fbm(u, v, 8, 2, 14) * 1.7 - 0.85) * 0.8)             // óxido
    c = mix(c, hex(0x4e5a44), clamp(vn(u * 5, v * 1.5, 5, 61) * 1.8 - 1.05) * 0.35)       // musgo esparso
    const rg = worley(u, v * 1.4, 6, 41), fr = clamp((rg.f2 - rg.f1) * 9), rg2 = worley(u + 0.3, v, 13, 43), fr2 = clamp((rg2.f2 - rg2.f1) * 14)
    c = mul(c, 0.62 + 0.38 * fr)                                                           // fraturas escuras
    c = mul(c, 0.8 + 0.2 * fr2)
    c = mix(c, hex(0xc4b8a2), clamp(1 - fr) * 0.18 * fe)                                   // arestas lascadas mais claras
    c = mul(c, 0.8 + 0.4 * vn(u * 5, v * 36, 5, 88) * 0.5 + 0.2 * fbm(u, v, 32, 2, 9))   // escorrimentos verticais e granulação média
    return mul(c, 0.88 + 0.24 * hash(Math.floor(u * 256), Math.floor(v * 256), 13))       // grão fino
  },
  brita: (u, v) => {
    const g = worley(u, v, 28, 51), g2 = worley(u, v, 44, 61)
    const tom = 0.45 + 0.55 * g.id, tom2 = 0.4 + 0.6 * g2.id
    let c = mix(mul(hex(0x8d8a84), tom), mul(hex(0xa7a196), tom2), 0.4)
    if (g.id > 0.7) c = mix(c, hex(0x8c7660), 0.35)
    const borda = clamp((g.f2 - g.f1) * 9)
    return mul(c, 0.4 + 0.6 * borda)
  },
  madeira: (u, v) => {
    const veio = vn(u * 6, v * 120, 6, 7) * 0.5 + vn(u * 12, v * 60, 12, 9) * 0.5, nos = clamp(1 - worley(u, v, 3, 7).f1 * 5)
    let c = mix(hex(0x5b4430), hex(0x8b6c4a), veio)
    c = mul(c, 1 - 0.3 * nos)
    return mul(c, 0.85 + 0.3 * vn(u * 4, v * 4, 4, 3))
  },
  pedra: (u, v) => {
    const fil = 8, col = 4, j = Math.floor(v * fil), desl = (j % 2) * 0.5 / col, uu = mod(u + desl, 1), bi = Math.floor(uu * col), bf = (uu * col) % 1, jf = (v * fil) % 1
    const tom = hash(bi, j, 71), borda = Math.min(bf, 1 - bf, jf * 1.6, (1 - jf) * 1.6)
    let c = mix(hex(0x8c887d), hex(0xb0a898), tom)
    c = mul(c, 0.8 + 0.4 * fbm(u, v, 16, 3, 5))
    const arg = clamp(borda / 0.05)
    c = mix(hex(0x5f5a52), c, arg)
    return c
  },
  telha: (u, v) => {
    const f = 8, j = Math.floor(v * f), desl = (j % 2) * 0.5 / 6, uu = mod(u + desl, 1), ti = Math.floor(uu * 6), tf = (uu * 6) % 1, jf = (v * f) % 1
    const tom = hash(ti, j, 81)
    let c = mix(hex(0x9c3b2c), hex(0xc0553a), tom)
    c = mul(c, 0.8 + 0.4 * jf)              // sombra por fiada
    c = mul(c, 0.88 + 0.12 * (1 - Math.abs(tf - 0.5) * 1.6))
    c = mul(c, 0.9 + 0.2 * fbm(u, v, 16, 2, 6))
    return jf < 0.07 || tf < 0.04 ? mul(c, 0.55) : c
  },
  concreto: (u, v) => {
    const n = fbm(u, v, 8, 4, 91), g = 4, du = (u * g) % 1, dv = (v * g) % 1, junta = Math.min(du, 1 - du, dv, 1 - dv)
    let c = mix(hex(0xa9a59b), hex(0xcfc9b9), n)
    c = mul(c, 0.9 + 0.2 * hash(Math.floor(u * g), Math.floor(v * g), 3))
    if (hash(Math.floor(u * 256), Math.floor(v * 256), 7) > 0.9) c = mul(c, 0.85)
    return junta < 0.02 ? mul(c, 0.6) : c
  },
  // água: apenas modulação clara (a cor vem do vértice): fios de correnteza e brilhos
  agua: (u, v) => {
    const a = vn(u * 6, v * 24, 6, 2) * 0.55 + vn(u * 12, v * 40, 12, 5) * 0.45, b = fbm(u, v, 8, 3, 9)
    const k = 0.72 + 0.4 * a + 0.1 * b
    return [k * 255, k * 255, k * 255]
  }
}
let cache
export function texturas() {
  if (cache) return cache
  const tam = {grama: 256, terra: 256, rocha: 256, brita: 256, madeira: 128, pedra: 256, telha: 128, concreto: 128, agua: 256}
  cache = {}
  for (const k of Object.keys(GERADORES)) cache[k] = textura(tam[k], GERADORES[k], {cor: k !== 'agua'})
  return cache
}
// As texturas fotográficas substituem as procedurais quando o mapa carrega (solo.js).
export function definirSolo(solo) { Object.assign(texturas(), solo) }
export function liberarTexturas() { if (!cache) return; for (const t of Object.values(cache)) t.dispose(); cache = null }

// Projeção planar por face (planta/lateral), em unidades de cena: evita esticar a textura em caixas de qualquer tamanho.
export function projetarUV(geo, ladrilho) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i))
    let a, b
    if (ax >= ay && ax >= az) { a = p.getZ(i); b = p.getY(i) } else if (ay >= az) { a = p.getX(i); b = p.getZ(i) } else { a = p.getX(i); b = p.getY(i) }
    uv.setXY(i, a / ladrilho, b / ladrilho)
  }
  uv.needsUpdate = true
  return geo
}

// Terreno: MeshStandardMaterial com mistura por vértice (aSplat: grama, terra, rocha, brita) e amostras ladrilháveis.
// Grama e terra em planta (duas escalas contra repetição); rocha e brita biplanares (sem esticar nas encostas).
// `detalhe` (uniform 0/1) desliga as amostras secundárias no perfil Leve.
export function materialTerreno(tex) {
  const m = new T.MeshStandardMaterial({vertexColors: true, roughness: 0.96, metalness: 0})
  const uni = {tGrama: {value: tex.grama}, tTerra: {value: tex.terra}, tRocha: {value: tex.rocha}, tBrita: {value: tex.brita}, uDetalhe: {value: 1}}
  m.userData.detalhe = uni.uDetalhe
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uni)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSplat;\nvarying vec4 vSplat;\nvarying vec3 vWP;\nvarying vec3 vNW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = aSplat; vWP = position; vNW = normal;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vSplat;\nvarying vec3 vWP;\nvarying vec3 vNW;\nuniform sampler2D tGrama,tTerra,tRocha,tBrita;\nuniform float uDetalhe;')
      .replace('#include <map_fragment>', `
        vec2 pg = vWP.xz;
        vec3 gr = texture2D(tGrama, pg * 0.34).rgb;
        vec3 te = texture2D(tTerra, pg * 0.26).rgb;
        vec3 nb = pow(abs(normalize(vNW)), vec3(3.0)); nb /= (nb.x + nb.y + nb.z);
        vec3 ro = texture2D(tRocha, vWP.zy * 0.16).rgb * nb.x + texture2D(tRocha, vWP.xz * 0.16).rgb * nb.y + texture2D(tRocha, vWP.xy * 0.16).rgb * nb.z;
        vec3 br = texture2D(tBrita, pg * 0.55).rgb * 1.2;
        vec3 gr2 = texture2D(tGrama, pg * 0.047 + 0.31).rgb;
        vec3 gr3 = texture2D(tGrama, pg * 0.011 + 0.63).rgb;
        gr = gr * (0.50 + 2.1 * gr2.g) * mix(vec3(0.84, 0.94, 0.80), vec3(1.24, 1.07, 0.88), smoothstep(0.24, 0.40, gr3.g * 0.6 + gr2.g * 0.4));
        if (uDetalhe > 0.5) {
          vec3 te2 = texture2D(tTerra, pg * 0.061 + 0.17).rgb;
          te = te * (0.7 + 1.9 * te2.g);
          vec3 ro2 = texture2D(tRocha, vWP.xz * 0.043).rgb * nb.y + texture2D(tRocha, vWP.zy * 0.043).rgb * nb.x + texture2D(tRocha, vWP.xy * 0.043).rgb * nb.z;
          ro = ro * (0.65 + 1.5 * ro2.g);
        }
        vec4 sp = vSplat; sp /= max(sp.x + sp.y + sp.z + sp.w, 0.0001);
        if (uDetalhe > 0.5) {
          // transição rocha-terra-vegetação por "altura" das amostras: a borda segue o relevo da textura, não uma curva suave uniforme
          vec4 al = vec4(gr.g * 1.3, 0.55 + te.r * 0.7, 0.2 + ro.r * 1.5, 0.5);
          vec4 hw = sp * (0.45 + al); float mx = max(max(hw.x, hw.y), max(hw.z, hw.w));
          hw = max(hw - (mx - 0.28), 0.0); sp = hw / max(hw.x + hw.y + hw.z + hw.w, 0.0001);
        }
        diffuseColor.rgb *= gr * sp.x + te * sp.y + ro * sp.z + br * sp.w;
      `)
  }
  m.customProgramCacheKey = () => 'serra-terreno-v3'
  return comNeve(m)
}
