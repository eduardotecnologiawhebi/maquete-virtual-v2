// Texturas procedurais de obra (concreto, alvenaria de pedra, tijolo, chapa de telhado, espuma) e material "triplanar" compartilhado.
// Só 'three' (sem DOM): roda em Node nos testes e no navegador. As texturas são DataTexture geradas UMA vez (cache de módulo), ladrilháveis,
// com mipmaps e anisotropia (sem serrilhado à distância). O material mantém `map === null`: a amostra entra por shader (projeção triplanar em
// coordenadas do objeto, depois da matriz da instância), então caixas e cilindros de qualquer tamanho não esticam a textura.
// Valores são multiplicadores de cor (média ~0,67 × 1,5 = 1), preservando as cores por instância já usadas pelos módulos.
// `uDetalhe` (0/1) liga só no perfil Alto: segunda escala contra repetição e faixa de umidade junto à água.
import * as THREE from 'three'

const hash = (i, j, s) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const mod = (a, p) => ((a % p) + p) % p
function vn(x, y, per, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  const a = hash(mod(xi, per), mod(yi, per), s), b = hash(mod(xi + 1, per), mod(yi, per), s), c = hash(mod(xi, per), mod(yi + 1, per), s), d = hash(mod(xi + 1, per), mod(yi + 1, per), s)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
const fbm = (u, v, base, oct, s = 1) => { let r = 0, a = 0.5, n = 0; for (let o = 0; o < oct; o++) { const per = base << o; r += a * vn(u * per, v * per, per, s + o * 7); n += a; a *= 0.5 } return r / n }
const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

export const TAMANHO = 128
// Geradores devolvem o multiplicador (0..~1,4) de cada canal. u,v em [0,1), periódicos.
export const GERADORES = Object.freeze({
  // concreto: ruído, juntas de fôrma (painéis), furos e manchas de escorrimento verticais
  concreto(u, v) {
    const n = fbm(u, v, 6, 4, 91), mancha = vn(u * 14, v * 2, 14, 17), junta = Math.min(mod(v * 2, 1), 1 - mod(v * 2, 1)) < 0.012 || Math.min(mod(u * 2, 1), 1 - mod(u * 2, 1)) < 0.008
    let k = 0.84 + 0.34 * n - 0.18 * cl(mancha * 1.7 - 0.7) * (0.5 + v)
    if (hash(Math.floor(u * 128), Math.floor(v * 128), 7) > 0.985) k *= 0.72 // furos
    if (junta) k *= 0.7
    return [k * 1.0, k * 1.0, k * 0.97]
  },
  // alvenaria de pedra: fiadas de altura desigual, blocos de largura variável, argamassa escura e lascas
  alvenaria(u, v) {
    const fil = 6, j = Math.floor(v * fil), jf = mod(v * fil, 1), cols = 3 + (j % 2), desl = hash(j, 0, 5), uu = mod(u + desl, 1), bi = Math.floor(uu * cols), bf = mod(uu * cols, 1)
    const tom = 0.8 + 0.4 * hash(bi, j, 71), borda = Math.min(bf * cols * 0.5, (1 - bf) * cols * 0.5, jf * 3, (1 - jf) * 3)
    let k = tom * (0.82 + 0.3 * fbm(u, v, 12, 3, 5)) * (0.9 + 0.2 * hash(Math.floor(u * 128), Math.floor(v * 128), 3))
    k *= 0.5 + 0.5 * cl(borda / 0.1) // argamassa e arestas
    return [k * 1.02, k, k * 0.95]
  },
  // tijolo aparente: 16 fiadas por ladrilho, 8 tijolos por fiada, juntas escuras, variação de queima por tijolo
  tijolo(u, v) {
    const f = 16, j = Math.floor(v * f), jf = mod(v * f, 1), c = 8, uu = mod(u + (j % 2) * 0.5 / c, 1), bi = Math.floor(uu * c), bf = mod(uu * c, 1)
    const tom = 0.84 + 0.34 * hash(bi, j, 81), junta = jf < 0.14 || bf < 0.045 || bf > 0.97
    let k = tom * (0.9 + 0.2 * fbm(u, v, 24, 2, 13)) * (0.92 + 0.16 * hash(Math.floor(u * 128), Math.floor(v * 128), 9))
    if (junta) return [1.05, 1.0, 0.85].map(x => x * 0.78) // argamassa clara, mais clara que o tijolo
    return [k * 1.0, k * 0.96, k * 0.92]
  },
  // chapa ondulada de telhado: ondas ao longo de x (corrimento ao longo de z), emendas, oxidação em faixas
  chapa(u, v) {
    const onda = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 8), painel = hash(Math.floor(u * 4), Math.floor(v * 2), 31), emenda = Math.min(mod(v * 2, 1), 1 - mod(v * 2, 1)) < 0.02
    let k = (0.78 + 0.3 * onda) * (0.9 + 0.2 * painel) * (0.92 + 0.16 * fbm(u, v, 8, 3, 41))
    const ox = cl(vn(u * 10, v * 3, 10, 23) * 1.9 - 1.0)
    if (emenda) k *= 0.7
    return [k * (1 + 0.15 * ox), k * (1 - 0.06 * ox), k * (1 - 0.22 * ox)]
  }
})
const tinta = { concreto: 'concreto', alvenaria: 'alvenaria', tijolo: 'tijolo', chapa: 'chapa' }

let cache
// DataTexture RGBA (alfa 255). Cache de módulo: os mesmos objetos servem a todos os mapas.
export function texturasObra() {
  if (cache) return cache
  cache = {}
  for (const nome of Object.keys(tinta)) {
    const N = TAMANHO, d = new Uint8Array(N * N * 4), g = GERADORES[nome]
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const c = g((i + 0.5) / N, (j + 0.5) / N), k = (j * N + i) * 4
      d[k] = cl(c[0] / 1.5, 0, 1) * 255; d[k + 1] = cl(c[1] / 1.5, 0, 1) * 255; d[k + 2] = cl(c[2] / 1.5, 0, 1) * 255; d[k + 3] = 255
    }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; t.name = 'obra-' + nome
    cache[nome] = t
  }
  return cache
}
export function liberarTexturasObra() { if (!cache) return; for (const t of Object.values(cache)) t.dispose(); cache = null }

// Registro dos uniforms de detalhe (perfil Alto), compartilhado por todos os materiais de obra.
const uDetalhe = { value: 1 }
export function definirDetalheObra(ativo) { uDetalhe.value = ativo ? 1 : 0 }
export const detalheObraAtivo = () => uDetalhe.value > 0.5

// Fábrica do material. tipo: concreto | alvenaria | tijolo | chapa; ladrilho: lado do ladrilho em unidades da cena;
// agua: { y, faixa } liga a marca de umidade (escurecimento + leve verde) até y+faixa (com borda irregular) no perfil Alto.
export function materialObra({ tipo, ladrilho = 2.4, cor = 0xffffff, roughness = 0.9, metalness = 0, agua = null } = {}) {
  if (!tinta[tipo]) throw new RangeError('tipo de textura desconhecido: ' + tipo)
  const m = new THREE.MeshStandardMaterial({ color: cor, roughness, metalness, envMapIntensity: .55 })
  const tex = texturasObra()[tipo]
  m.userData.obra = { tipo, ladrilho, agua }
  m.onBeforeCompile = sh => {
    sh.uniforms.uTexObra = { value: tex }; sh.uniforms.uLadrilho = { value: ladrilho }; sh.uniforms.uDetalhe = uDetalhe
    sh.uniforms.uAgua = { value: new THREE.Vector2(agua ? agua.y : -1e5, agua ? agua.faixa : 0) }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObraP;\nvarying vec3 vObraN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vObraP = (instanceMatrix * vec4(transformed, 1.0)).xyz; vObraN = mat3(instanceMatrix) * normal;
        #else
          vObraP = transformed; vObraN = normal;
        #endif`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObraP;\nvarying vec3 vObraN;\nuniform sampler2D uTexObra;\nuniform float uLadrilho;\nuniform float uDetalhe;\nuniform vec2 uAgua;')
      .replace('#include <map_fragment>', `
        vec3 nbO = pow(abs(normalize(vObraN)), vec3(4.0)); nbO /= (nbO.x + nbO.y + nbO.z);
        vec3 pO = vObraP / uLadrilho;
        vec3 tO = texture2D(uTexObra, pO.zy).rgb * nbO.x + texture2D(uTexObra, pO.xz).rgb * nbO.y + texture2D(uTexObra, pO.xy).rgb * nbO.z;
        if (uDetalhe > 0.5) {
          vec3 t2 = texture2D(uTexObra, pO.zy * 0.37 + 0.13).rgb * nbO.x + texture2D(uTexObra, pO.xz * 0.37 + 0.13).rgb * nbO.y + texture2D(uTexObra, pO.xy * 0.37 + 0.13).rgb * nbO.z;
          tO *= 0.7 + 0.9 * t2;
          float borda = uAgua.y * (0.75 + 0.5 * tO.g * 1.5);
          float um = 1.0 - smoothstep(uAgua.x, uAgua.x + borda, vObraP.y);
          tO *= mix(vec3(1.0), vec3(0.62, 0.7, 0.58), um * step(-9999.0, uAgua.x));
        }
        diffuseColor.rgb *= tO * 1.5;
      `)
  }
  m.customProgramCacheKey = () => 'obra-' + tipo + (agua ? '-agua' : '')
  return m
}

// Espuma: máscara de alfa (canal verde, usada como alphaMap) com borda irregular e bolhas; ladrilhável não é necessário (um anel por obstáculo).
let espumaTex
export function texturaEspuma() {
  if (espumaTex) return espumaTex
  const N = 64, d = new Uint8Array(N * N * 4)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N, v = (j + 0.5) / N, r = Math.hypot(u - 0.5, v - 0.5) * 2, n = fbm(u, v, 8, 3, 55), b = vn(u * 24, v * 24, 24, 3)
    let a = cl((1 - r) * 2.2) * cl((n - 0.32) * 2.6 + 0.2); a = Math.max(a, cl((b - 0.72) * 4) * cl((1 - r) * 3) * 0.9)
    const k = (j * N + i) * 4; d[k] = d[k + 2] = 255; d[k + 1] = Math.round(255 * cl(a)); d[k + 3] = 255
  }
  espumaTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); espumaTex.magFilter = THREE.LinearFilter; espumaTex.minFilter = THREE.LinearMipmapLinearFilter; espumaTex.generateMipmaps = true; espumaTex.needsUpdate = true; espumaTex.name = 'obra-espuma'
  return espumaTex
}
