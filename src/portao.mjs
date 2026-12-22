// Portão de quadro: decide se o laço de `view.js` precisa mesmo chamar renderer.render neste quadro.
// Hoje, nos mapas de dois trens, `animating` só leva em conta `traffic.paused` (a vista); a pausa do botão chama `sim.pausar(true)` e o laço continua
// desenhando 60 vezes por segundo uma cena idêntica (sombra, grama, desfoque do perfil Alto). O portão pula o desenho enquanto NADA muda.
//   const g = criarPortao({ agora: () => performance.now(), reforcoMs: 1000 })
//   no draw():  if (!g.deveDesenhar({ pausado, oculto, chave })) { requestAnimationFrame(draw); return }
//   nas ações da interface (trocar trem/câmera/olhar/velocidade/qualidade/redimensionar):  g.invalidar()
// `chave` = string/número com TUDO que altera a imagem: posição/alvo/fov da câmera (quadro.camera), giro, inclinação, modo, trem seguido, perfil gráfico,
// tamanho da janela, opacidades em transição (fading) e, se a simulação roda, o tempo `t`. Simulação em andamento ⇒ sempre desenha (não é o caso útil).
// Segurança: o portão NÃO toca na simulação, na sinalização nem no áudio: quem chama continua rodando sim.atualizar/quadro normalmente; só o render é pulado.
export function criarPortao({ agora = () => Date.now(), reforcoMs = 1000 } = {}) {
  let ultimaChave = null, ultimoDesenho = -Infinity, sujo = true
  const est = { quadros: 0, desenhados: 0, pulados: 0 }
  return {
    estatisticas: () => ({ ...est }),
    invalidar() { sujo = true },
    deveDesenhar({ pausado = false, oculto = false, chave = "" } = {}) {
      est.quadros++
      if (oculto) { est.pulados++; return false }                        // aba escondida: nada a mostrar
      const t = agora()
      if (!pausado || sujo || chave !== ultimaChave || t - ultimoDesenho >= reforcoMs) {
        sujo = false; ultimaChave = chave; ultimoDesenho = t; est.desenhados++; return true
      }
      est.pulados++; return false
    }
  }
}
