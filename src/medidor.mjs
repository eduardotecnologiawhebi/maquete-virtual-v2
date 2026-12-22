// Medidor OPCIONAL de tempo entre quadros (diagnóstico local). Desligado por padrão, sem rede, sem telemetria, sem armazenamento.
// Só mede o que o navegador entrega em requestAnimationFrame; nunca converte em "FPS" (use a mediana em ms; 16,7 ms ≈ 60 quadros/s etc. só como leitura do próprio aparelho).
// Ignora: intervalos em que a simulação estava pausada, a aba oculta, ou dialog aberto (o chamador informa `ativo:false`), e a retomada logo depois (intervalo > limiteMs).
export const PADRAO = { maxAmostras: 600, limiteMs: 250, descartarAposPausa: 2 }

export function ligado(search = '') { return /(?:^|[?&])medir=1(?:&|$)/.test(search) } // só liga com ?medir=1 na URL

export function resumir(amostras) {
  const n = amostras.length; if (!n) return { n: 0, medianaMs: null, p95Ms: null, maxMs: null }
  const o = Float64Array.from(amostras).sort()
  const q = p => { const i = (n - 1) * p, a = Math.floor(i), b = Math.ceil(i); return o[a] + (o[b] - o[a]) * (i - a) } // percentil com interpolação linear
  const r2 = x => Math.round(x * 100) / 100
  return { n, medianaMs: r2(q(0.5)), p95Ms: r2(q(0.95)), maxMs: r2(o[n - 1]) }
}

export function criarMedidor(opcoes = {}) {
  const c = { ...PADRAO, ...opcoes }
  let amostras = [], ultimo = null, pular = 0, ignorados = { pausa: 0, oculta: 0, salto: 0 }
  return {
    // ts: timestamp do rAF em ms; ativo: false quando pausado / aba oculta / dialog aberto (o chamador decide; não confie em estimativas)
    registrar(ts, { ativo = true, oculta = false } = {}) {
      if (oculta) { ignorados.oculta++; ultimo = null; pular = c.descartarAposPausa; return }
      if (!ativo) { ignorados.pausa++; ultimo = null; pular = c.descartarAposPausa; return }
      if (ultimo !== null) {
        const dt = ts - ultimo
        if (dt <= 0) { ultimo = ts; return }
        if (dt > c.limiteMs) ignorados.salto++
        else if (pular > 0) pular--
        else { amostras.push(dt); if (amostras.length > c.maxAmostras) amostras.shift() }
      }
      ultimo = ts
    },
    resumo() { return { ...resumir(amostras), ignorados: { ...ignorados }, janela: c.maxAmostras } },
    limpar() { amostras = []; ultimo = null; pular = 0; ignorados = { pausa: 0, oculta: 0, salto: 0 } },
    texto() { const r = this.resumo(); return r.n ? `quadro: mediana ${r.medianaMs} ms · p95 ${r.p95Ms} ms · máx ${r.maxMs} ms (${r.n} amostras)` : 'quadro: sem amostras' }
  }
}

// Diagnóstico local habilitado pela URL. Reinicia a janela ao mudar de perfil.
export function instalar({ documento = document, search = location.search } = {}) {
  if (!ligado(search)) return null
  const m = criarMedidor(), el = documento.createElement('div')
  el.className = 'frameMeter'
  el.setAttribute('aria-hidden','true')
  documento.body.append(el)
  let ultimo = -Infinity, perfil
  documento.addEventListener('visibilitychange', () => {
    if (documento.hidden) m.registrar(0,{oculta:true})
  })
  return (ts, ativo, nome) => {
    if (perfil !== nome) { perfil = nome; m.limpar(); ultimo = -Infinity }
    m.registrar(ts,{ativo,oculta:documento.hidden})
    if (ts - ultimo < 1000) return
    ultimo = ts
    const r = m.resumo()
    const leitura = r.n ? 'Mediana ' + r.medianaMs + ' ms · P95 ' + r.p95Ms + ' ms' : 'Coletando amostras'
    el.textContent = nome + ' · ' + leitura + (r.ignorados.salto ? ' · >250 ms ' + r.ignorados.salto : '')
  }
}
