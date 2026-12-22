import test from 'node:test'
import assert from 'node:assert/strict'
import {criarControlador} from '../src/experiencias.mjs'
import {viasParaPoses} from '../src/mapas.mjs'
import {poses,distanciaRetangulos} from '../src/poses.mjs'
import {MAX_VAGOES} from '../src/composicao.mjs'
import {conflict,footprint} from '../src/layout.js'
import {criarSolo} from '../src/terreno.mjs'
import {montarRiacho} from '../src/curta.mjs'
import {TABULEIRO} from '../src/ultrapassagens.mjs'

const montar=()=>criarControlador({id:'ultrapassagens'}).sim
function medir(sim,segundos,visitar){
  const m=sim.mapa,vias=viasParaPoses(m)
  for(let i=0;i<segundos*4;i++){
    sim.atualizar(.25)
    const e=sim.obterEstado()
    assert.equal(e.violacoes,0)
    assert.equal(e.bloqueio,false)
    const [A,B]=m.trens.map(t=>poses(vias,e,t.id,t.composicao))
    for(const trem of [A,B])for(const g of trem.engates)assert.ok(g.folgaCorpos>0)
    for(const trem of [A,B])for(const u of trem.unidades){
      assert.ok(Number.isFinite(u.x+u.z))
      // Plataformas centradas em ±20,4, com meia largura de 2,275.
      for(const [x,z] of u.retangulo)assert.ok(Math.abs(x)>6.05||Math.abs(Math.abs(z)-21.4)>2.275)
    }
    for(const a of A.unidades)for(const b of B.unidades){
      if(Math.hypot(a.x-b.x,a.z-b.z)<6&&Math.abs((a.y??0)-(b.y??0))<2.6)assert.ok(distanciaRetangulos(a.retangulo,b.retangulo)>0,'colisão em '+e.t)
    }
    visitar?.(e,A,B)
  }
}
test('Grande, rio sinuoso, túnel e duas plataformas com capacidade para ambos os trens',()=>{
  const m=montar().mapa
  assert.equal(m.track.board,TABULEIRO) // Grande local com meia profundidade 38 (o global não muda)
  assert.equal(m.track.viasExtras.length,3) // duas estações + desvio externo do terminal
  assert.equal(m.river.pontes.length,1)
  assert.ok(m.track.tunnel)
  assert.equal(m.items.some((it,i)=>conflict(it,m.items,i,m.track)),false)
  const c=m.river.curso,solo=criarSolo(c)
  assert.ok(solo.index.count>0)
  for(const it of m.items){
    const [w,h]=footprint(it)
    assert.ok(!c.amostras.some(p=>Math.abs(it[1]-p.x)<w+.125&&p.dir[1]<it[2]+h&&p.esq[1]>it[2]-h))
  }
  for(const leve of [true,false]){
    const riacho=montarRiacho(m.track,c,leve)
    assert.equal(riacho.info.pontes,1)
    riacho.atualizar(.1);riacho.liberar()
  }
  solo.dispose()
  assert.equal(m.items.filter(x=>x[0]===6).length,2)
  for(const t of m.trens){
    assert.equal(t.composicao.length,MAX_VAGOES)
    for(const p of m.patios)assert.ok(p.fim-p.inicio-60>t.comprimentoM+m.limites.folgaCaudaM+m.limites.margemParadaM)
  }
  assert.deepEqual(m.trens[1].composicao,Array(4).fill(['carga','tanque']).flat())
})
test('o expresso passa nos dois pátios e o cargueiro retoma a marcha',()=>{
  const sim=montar(),passou=new Set()
  medir(sim,390,(e,a,b)=>{
    const [x,y]=e.trens
    if(Math.abs(x.s-y.s)<2&&x.v>y.v&&Math.abs(a.cabeca.z-b.cabeca.z)>2.9)passou.add(Math.sign(a.cabeca.z))
  })
  assert.equal(passou.size,2)
  assert.ok(sim.obterEstado().trens.every(t=>t.voltas>0))
})
test('sem ultrapassagem automática, B segue na principal e respeita as ordens manuais',()=>{
  const sim=montar()
  sim.automatizar(false);sim.reiniciar()
  medir(sim,180,e=>assert.ok(!e.trens[1].ocupa.some(id=>id.startsWith('D'))))
  sim.configurar(0,'B','desvio')
  let passou=false
  medir(sim,160,e=>{if(e.trens[1].ocupa.includes('D00'))passou=true})
  assert.ok(passou)
})
test('expresso para oito segundos, mantém a pausa, parte e atende a outra estação',()=>{
  const sim=montar()
  for(const i of [0,1])sim.configurar(i,'parar',true)
  sim.reiniciar()
  const duracao={}
  // O cargueiro segue à frente a 12 km/h durante o embarque no Sul.
  medir(sim,205,e=>{
    const t=e.trens[0],p=t.embarque
    if(!p)return
    assert.equal(t.v,0)
    assert.ok(t.ocupa.some(id=>id.startsWith('D')))
    if(!duracao[p.estacao]){
      sim.pausar(true);sim.atualizar(3)
      assert.deepEqual(sim.obterEstado().trens[0].embarque,p)
      sim.pausar(false)
    }
    duracao[p.estacao]=(duracao[p.estacao]||0)+.25
  })
  for(const nome of ['Norte','Sul'])assert.ok(Math.abs(duracao[nome]-8)<=.25,JSON.stringify(duracao))
})
test('mudanças durante a circulação não trocam uma via sob a composição',()=>{
  const sim=montar()
  let n=0
  medir(sim,500,e=>{
    if(e.t%7!==0)return
    const i=n%2
    sim.configurar(i,'B',['desvio','auto','principal'][n%3])
    sim.configurar(i,'A',n%3!==1)
    sim.configurar(i,'parar',n%4===0)
    sim.definirVelocidade('A',18+(n*7)%23)
    sim.definirVelocidade('B',10+(n*13)%29)
    sim.automatizar(n%5!==0);n++
  })
  assert.ok(sim.obterEstado().trens.every(t=>t.voltas>1))
})

test('o automático dispensa o desvio se não houver expresso alcançando o cargueiro',()=>{
  const sim=montar()
  sim.definirVelocidade('A',25)
  sim.definirVelocidade('B',26)
  let principal=false
  medir(sim,200,e=>{
    const b=e.trens[1]
    if(b.ocupa.includes('P10'))principal=true
    assert.ok(!b.ocupa.includes('D10'))
  })
  assert.ok(principal)
})

test('vagões independentes em pausa e em movimento, com câmera na cauda',()=>{
  const c=criarControlador({id:'ultrapassagens'}),s=c.sim
  c.acoes.camera('cauda')
  const antes=c.quadro(1)
  s.pausar(true)
  assert.ok(s.definirVagoes('A',1))
  assert.ok(s.definirVagoes('B',5))
  const depois=c.quadro(1)
  assert.equal(depois.estado.t,antes.estado.t)
  assert.deepEqual(depois.cabine.posicoes.A.cabeca,antes.cabine.posicoes.A.cabeca)
  assert.equal(depois.cabine.posicoes.A.unidades.length,2)
  assert.equal(depois.cabine.posicoes.B.unidades.length,6)
  assert.deepEqual(s.mapa.trens[1].composicao,['carga','tanque','carga','tanque','carga'])
  for(const n of [0,9,1.5])assert.throws(()=>s.definirVagoes('A',n),RangeError)
  s.pausar(false)
  let n=0
  medir(s,360,e=>{
    if(e.t%5===0){
      s.definirVagoes('A',n%8+1)
      s.definirVagoes('B',8-n%8)
      n++
    }
  })
})
test('aumentar o trem aguarda espaço e o reinício conserva as quantidades',()=>{
  const s=montar()
  s.definirVagoes('B',1)
  s.automatizar(false)
  s.reiniciar()
  let esperou=false
  medir(s,180,e=>{
    const [a,b]=e.trens
    const d=(b.s-a.s+s.mapa.rotas.A.voltaM)%s.mapa.rotas.A.voltaM
    if(!esperou&&d<120){
      assert.equal(s.definirVagoes('B',8),false)
      assert.equal(s.pendenteVagoes('B'),8)
      assert.equal(s.mapa.trens[1].composicao.length,1)
      s.automatizar(true)
      esperou=true
    }
  })
  assert.ok(esperou)
  assert.equal(s.pendenteVagoes("B"),undefined)
  assert.equal(s.mapa.trens[1].composicao.length,8)
  s.reiniciar()
  assert.equal(s.mapa.trens[1].composicao.length,8)
  assert.equal(s.pendenteVagoes('B'),undefined)
})
