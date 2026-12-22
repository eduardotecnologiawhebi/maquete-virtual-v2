// Mede, em Node, o custo de CPU da SIMULAÇÃO por quadro nos dois mapas (sem GPU). NÃO mede FPS nem desempenho gráfico do navegador.
// Uso: node medir.mjs [dir-src] [segundos]   (padrão: clone em ../src, 120 s simulados a 60 quadros/s, mesmo cenário sempre)
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const src = resolve(process.argv[2] ?? new URL('../src', import.meta.url).pathname), segundos = Number(process.argv[3] ?? 120)
const imp = f => import(pathToFileURL(resolve(src, f)).href)
const { criarControlador } = await imp('experiencias.mjs'), { criarSinais } = await imp('sinais.mjs')
const THREE = await import('three')
const DT = 1 / 60, N = Math.round(segundos / DT)

export async function medirMapa(id, { repeticoes = 5 } = {}) {
  const resultados = []
  for (let r = 0; r < repeticoes + 1; r++) { // a primeira rodada aquece o JIT e é descartada
    const c = criarControlador({ id, criarSinais: m => criarSinais(m) }), sim = c.sim, T = { sim: 0, estado: 0, sinais: 0, cabine: 0, quadro: 0 }
    const t0 = performance.now()
    for (let i = 0; i < N; i++) {
      const a = performance.now(); c.quadro(DT); T.quadro += performance.now() - a
    }
    const total = performance.now() - t0
    // decomposição (mesmo cenário, em separado) para localizar o custo
    const c2 = criarControlador({ id, criarSinais: m => criarSinais(m) })
    for (let i = 0; i < N; i++) {
      let a = performance.now(); c2.sim.atualizar(DT); T.sim += performance.now() - a
      a = performance.now(); const e = c2.sim.obterEstado(); T.estado += performance.now() - a
      a = performance.now(); c2.sinais?.atualizar(e); T.sinais += performance.now() - a
      a = performance.now(); c2.cabine.atualizar(DT, e); T.cabine += performance.now() - a
    }
    if (r) resultados.push({ total, ...T })
  }
  const med = k => { const v = resultados.map(x => x[k]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)] }
  const msPorQuadro = k => +(med(k) / N).toFixed(4)
  return { id, quadros: N, quadroTotalMs: msPorQuadro('quadro'), decomposto: { simulacaoMs: msPorQuadro('sim'), obterEstadoMs: msPorQuadro('estado'), sinaisMs: msPorQuadro('sinais'), cabineMs: msPorQuadro('cabine') } }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) for (const id of ['blocos', 'encontro']) console.log(JSON.stringify(await medirMapa(id)))
