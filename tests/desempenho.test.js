import test from 'node:test'
import assert from 'node:assert/strict'
import { criarPortao } from '../src/portao.mjs'
import { criarControlador } from '../src/experiencias.mjs'
import { qualityControl, profiles } from '../src/quality.js'
import { medirMapa } from './medir.mjs'

const DT = 1 / 60
// Reproduz o que o laço de view.js faz por quadro nos mapas de dois trens, contando chamadas a "render".
function cenario(id, { usarPortao, pausaDeS = 5, totalS = 10, aoQuadro = () => {} }) {
  let relogio = 0; const portao = criarPortao({ agora: () => relogio * 1000 }), c = criarControlador({ id }), perfil = profiles.high
  let renders = 0, vistaSim = 0; const imagens = []
  for (let i = 0; i < Math.round(totalS / DT); i++) {
    relogio = i * DT
    if (i === Math.round(pausaDeS / DT)) c.acoes.pausar()
    aoQuadro(i, c, portao)
    const { estado, cabine: q } = c.quadro(DT) // simulação, sinais e cabine continuam rodando SEMPRE, com ou sem portão
    const chave = [q.camera.posicao.join(), q.camera.alvo.join(), q.camera.fov, q.giro.toFixed(4), q.modo, q.seguindo, estado.pausado ? 'p' : estado.t, perfil.name].join('|')
    if (!usarPortao || portao.deveDesenhar({ pausado: estado.pausado, chave })) { renders++; imagens.push(chave) }
    vistaSim = estado.t
  }
  return { renders, simT: vistaSim, portao: portao.estatisticas(), imagens, c }
}

test('antes × depois (mesmo cenário: 10 s a 60 quadros/s, os últimos 5 s em pausa): chamadas de render caem de 600 para ~305; a simulação anda igual', () => {
  for (const id of ['blocos', 'encontro']) {
    const antes = cenario(id, { usarPortao: false }), depois = cenario(id, { usarPortao: true })
    assert.equal(antes.renders, 600)
    assert.ok(depois.renders <= 310 && depois.renders >= 300, `${id}: ${depois.renders}`) // 300 em marcha + 1 na pausa + reforço de 1 s (≈5)
    assert.equal(antes.simT, depois.simT); assert.ok(Math.abs(antes.simT - 5) < 0.02, 'a simulação parou na pausa em 5 s, igual com e sem portão')
    // a última imagem desenhada com portão é a mesma que o laço sem portão estaria mostrando durante toda a pausa
    assert.equal(depois.imagens.at(-1), antes.imagens.at(-1))
    console.log(`# ${id}: render ${antes.renders} → ${depois.renders} (${(100 * (1 - depois.renders / antes.renders)).toFixed(0)}% menos); economia só vale na pausa`)
  }
})

test('qualquer mudança visível durante a pausa redesenha: arrastar/olhar, trocar trem, trocar câmera, qualidade, tamanho', () => {
  for (const [nome, acao] of [['arrastar', c => c.cabine.arrastar(-80, 10)], ['trem', c => c.acoes.trem()], ['câmera', c => c.acoes.camera()], ['olhar', c => c.cabine.olharPara('passagem')]]) {
    const r = cenario('encontro', { usarPortao: true, aoQuadro: (i, c) => { if (i === 450) acao(c) } })
    const idx = r.imagens.length; assert.ok(idx > 300, nome)
    const base = cenario('encontro', { usarPortao: true }).imagens.length
    assert.ok(r.imagens.length > base, `${nome}: a ação em pausa gerou novos quadros (${r.imagens.length} > ${base})`)
  }
  // sinais externos à chave (qualidade/tamanho): a interface chama invalidar()
  const g = criarPortao({ agora: () => 0 }); assert.equal(g.deveDesenhar({ pausado: true, chave: 'a' }), true); assert.equal(g.deveDesenhar({ pausado: true, chave: 'a' }), false)
  g.invalidar(); assert.equal(g.deveDesenhar({ pausado: true, chave: 'a' }), true)
  assert.equal(g.deveDesenhar({ pausado: false, chave: 'a' }), true, 'em marcha sempre desenha'); assert.equal(g.deveDesenhar({ oculto: true, chave: 'b' }), false)
})

test('reforço periódico: mesmo parado e sem mudança, redesenha a cada 1 s (garante que nada fica velho)', () => {
  let t = 0; const g = criarPortao({ agora: () => t, reforcoMs: 1000 }); let n = 0
  for (let i = 0; i < 300; i++) { t = i * 16.67; if (g.deveDesenhar({ pausado: true, chave: 'x' })) n++ }
  assert.ok(n >= 5 && n <= 6, `${n} desenhos em 5 s parado`)
})



test('custo de CPU da simulação (Node, SEM gráfico): bem abaixo de 1 ms por quadro nos dois mapas; histórico não cresce', async () => {
  for (const id of ['blocos', 'encontro']) {
    const r = await medirMapa(id, { repeticoes: 2 }); console.log('#', JSON.stringify(r))
    assert.ok(r.quadroTotalMs < 1, `${id}: ${r.quadroTotalMs} ms`)
  }
  const c = criarControlador({ id: 'blocos' }); for (let i = 0; i < 60 * 600; i++) c.quadro(DT); assert.ok(c.sim.obterEstado().historico.length <= 60)
})
