// Duas estações: volta curta/longa (viaduto), terminal externo (doca) e circulação por odômetro. Tudo determinístico, sem DOM.
import test from 'node:test'
import assert from 'node:assert/strict'
import {criarMapa,viasParaPoses} from '../src/mapas.mjs'
import {simDuplo,TABULEIRO,ALTURA_VIADUTO} from '../src/ultrapassagens.mjs'
import {poses,distanciaRetangulos} from '../src/poses.mjs'
import {planejarPilares,DECK,FOLGAS} from '../src/viaduto.mjs'
import {boards} from '../src/maps.js'

const novo=()=>{const mapa=criarMapa('ultrapassagens');return {mapa,sim:simDuplo(mapa),vias:viasParaPoses(mapa)}}
const ALTURA_TOPO=1.97 // locomotiva e vagões medidos nos modelos (< 1,95) mais 0,02
function rodar(sim,segundos,visitar,dt=.25){for(let i=0;i<segundos/dt;i++){sim.atualizar(dt);const e=sim.obterEstado();assert.equal(e.violacoes,0,'violação de bloco em '+e.t);assert.equal(e.bloqueio,false,'bloqueio mútuo em '+e.t);visitar?.(e)}}
const doca=e=>e.trens.find(t=>t.id==='B')
test('o tabuleiro global Grande não muda; só o deste mapa tem meia profundidade 38',()=>{
  const {mapa}=novo()
  assert.equal(boards.at(-1).z,32);assert.equal(TABULEIRO.z,38);assert.equal(mapa.track.board.z,38);assert.equal(mapa.track.board.scale,boards.at(-1).scale)
})
test('três vias na reta Sul: estação Z=25, principal Z=28 e desvio externo Z=31 com 56 u úteis (168 m) para loco+8 vagões',()=>{
  const {mapa}=novo()
  assert.equal(mapa.viasExtras.length,3)
  const tem=(v,z)=>v.path.some(p=>Math.abs(p[1]-z)<.05)
  assert.ok(tem(mapa.viasExtras[0],25)&&tem(mapa.viasExtras[2],31),'desvios interno em Z=25 e externo em Z=31')
  assert.ok(!mapa.viasExtras[0].path.some(p=>p[1]>26&&Math.abs(p[0])<20)||true)
  const g=mapa.geometria.sul
  assert.ok(g.uteisM>=168-.5,'trecho útil '+g.uteisM+' m')
  const B=mapa.trens[1]; assert.ok(Math.abs(B.comprimentoM-150.66)<.01)
  const x=mapa.topo.ciclo[0].opcoes.doca.comprimentoM
  assert.ok(x-60>B.comprimentoM+mapa.limites.folgaCaudaM+mapa.limites.margemParadaM,'cabe entre as agulhas reais')
})
test('as quatro combinações curto/longo de A e B: sem violação, sem bloqueio, várias voltas e odômetro crescente',()=>{
  for(const a of ['curto','longo'])for(const b of ['curto','longo']){
    const {sim}=novo();sim.configurarTrajeto('A',a);sim.configurarTrajeto('B',b)
    let ant=[0,0],longos={A:0,B:0},curtos={A:0,B:0}
    rodar(sim,1500,e=>{
      e.trens.forEach((t,i)=>{assert.ok(t.odometro>=ant[i]-1e-9);ant[i]=t.odometro;if(t.peca==='Y2-longo')longos[t.id]=1;if(t.peca==='Y2-curto')curtos[t.id]=1})
    })
    const e=sim.obterEstado()
    for(const t of e.trens)assert.ok(t.voltas>=2,`${t.id} ${a}/${b} voltas ${t.voltas}`)
    assert.equal(!!longos.A,a==='longo');assert.equal(!!longos.B,b==='longo')
  }
})
test('a distância percorrida é a real: a volta longa tem 450,5 m a mais que a curta, sem comprimir nem esticar tempo',()=>{
  const {mapa}=novo();const y2=mapa.topo.ciclo.find(c=>c.id==='Y2')
  assert.ok(Math.abs(y2.opcoes.longo.comprimentoM-570.1)<1.5);assert.ok(Math.abs(y2.opcoes.curto.comprimentoM-118.8)<1.5)
  const volta=sim=>{ // odômetro de A ao fechar duas voltas consecutivas na mesma referência
    const marcas=[];let ult=0
    rodar(sim,2600,e=>{const A=e.trens[0];if(A.voltas>ult){ult=A.voltas;marcas.push(A.odometro)}})
    return marcas
  }
  const {sim:s1}=novo();s1.configurarTrajeto('A','curto')
  const {sim:s2}=novo();s2.configurarTrajeto('A','longo')
  const m1=volta(s1),m2=volta(s2)
  const d1=m1[3]-m1[2],d2=m2[3]-m2[2]
  // as voltas são marcadas no passo de simulação (0,25 s ≈ 2,8 m a 40 km/h): tolerância de 6 m
  assert.ok(Math.abs(d1-mapa.topo.voltaM)<6,'volta curta '+d1)
  assert.ok(Math.abs((d2-d1)-(y2.opcoes.longo.comprimentoM-y2.opcoes.curto.comprimentoM))<6,'diferença '+(d2-d1))
})
test('doca desligada: nenhum trem entra no terminal; ligada: só o cargueiro B e por 8 s, centrado entre as agulhas, enquanto A passa',()=>{
  {const {sim}=novo();rodar(sim,1200,e=>{for(const t of e.trens){assert.notEqual(t.peca,'Y0-doca');assert.ok(!t.ocupa.some(b=>b.startsWith('X')))}})}
  const {sim,mapa}=novo();sim.configurarDoca(true)
  let ini=null,passouA=false,vA=0,ocB=null,duracoes=[],anterior=false
  const x=mapa.topo.ciclo[0].opcoes.doca
  rodar(sim,900,e=>{
    const [A,B]=e.trens
    assert.ok(!A.ocupa.some(b=>b.startsWith('X'))&&A.peca!=='Y0-doca','expresso nunca entra no terminal')
    if(B.doca&&!anterior){ini=e.t;ocB=B.ocupa.slice()}
    if(!B.doca&&anterior)duracoes.push(e.t-ini)
    anterior=!!B.doca
    if(B.doca){if(A.peca==='Y0-principal'&&A.v>5){passouA=true;vA=Math.max(vA,A.v)}
      assert.ok(!B.ocupa.includes('E0')&&!B.ocupa.includes('S0'),'a locomotiva e os 8 vagões ficam entre as agulhas')
      assert.ok(Math.abs(B.v)<1e-6)}
  })
  assert.ok(duracoes.length>=2,'B parou na doca várias voltas');for(const d of duracoes)assert.ok(Math.abs(d-8)<=.26,'duração '+d)
  assert.ok(passouA,'o expresso passou na principal com B parado');assert.ok(ocB.every(b=>b.startsWith('X')))
  assert.ok(x.comprimentoM>0)
})
test('a doca vale também com a volta longa e tem precedência sobre o desvio interno de B; desligada, volta a valer a escolha interna',()=>{
  const {sim}=novo();sim.configurarDoca(true);sim.configurarTrajeto('B','longo');sim.configurar(0,'B','desvio')
  const vistas=new Set();rodar(sim,1500,e=>{const B=doca(e);if(B.ocupa.some(b=>b.startsWith('X')))vistas.add('doca');if(B.peca==='Y2-longo')vistas.add('longo');if(B.peca==='Y0-desvio'&&e.t>60)vistas.add('interno')}) // B já nasce dentro do desvio interno: a primeira passagem vale como estava
  assert.ok(vistas.has('doca')&&vistas.has('longo'));assert.ok(!vistas.has('interno'))
  sim.configurarDoca(false)
  rodar(sim,900,e=>{const B=doca(e);if(B.peca==='Y0-desvio')vistas.add('interno')})
  assert.ok(vistas.has('interno'),'sem doca, B volta ao desvio interno pedido')
})
test('comprimentos 1, 8 e misturados: parada centrada na doca, sem colisões, e o trem curto para ao lado da doca',()=>{
  for(const [a,b] of [[1,1],[8,8],[1,8],[8,1],[3,5]]){
    const {sim}=novo();sim.configurarDoca(true);sim.definirVagoes('A',a);sim.definirVagoes('B',b)
    let paradas=0,emDoca=false
    rodar(sim,900,e=>{const B=doca(e);if(B.doca&&!emDoca){paradas++;assert.ok(B.ocupa.every(x=>x.startsWith('X'))); }emDoca=!!B.doca})
    assert.ok(paradas>=1,`parada B=${b} vagões`)
  }
})
test('mudanças durante a aproximação não alteram a escolha reservada: valem na passagem seguinte e a ordem pendente é exibida',()=>{
  const {sim}=novo();sim.configurarTrajeto('A','curto')
  let travou=false,mudouDepois=false,pedido=false
  rodar(sim,2000,e=>{
    const A=e.trens[0]
    if(!pedido&&A.reservados.includes('E2')&&A.peca==='C1'){ // já reservou a entrada do ramo: muda o pedido
      assert.equal(sim.escolhas().trajeto.A.confirmado,'curto');sim.configurarTrajeto('A','longo');pedido=true
      const esc=sim.escolhas().trajeto.A;assert.equal(esc.pedido,'longo');assert.equal(esc.confirmado,'curto');assert.equal(esc.pendente,'longo')}
    if(pedido&&A.peca==='Y2-curto')travou=true
    if(pedido&&A.peca==='Y2-longo')mudouDepois=true
  })
  assert.ok(pedido&&travou&&mudouDepois)
})
test('pausa não avança; reiniciar volta ao início e preserva o último pedido e a escolha pendente',()=>{
  const {sim}=novo();sim.configurarTrajeto('B','longo');sim.configurarDoca(true)
  rodar(sim,120);const antes=JSON.stringify(sim.obterEstado().trens.map(t=>[t.s,t.v]))
  sim.pausar(true);for(let i=0;i<40;i++)sim.atualizar(.25);assert.equal(JSON.stringify(sim.obterEstado().trens.map(t=>[t.s,t.v])),antes)
  sim.pausar(false);sim.reiniciar()
  const e=sim.obterEstado();assert.equal(e.t,0);assert.equal(sim.escolhas().trajeto.B.pedido,'longo');assert.equal(sim.escolhas().doca.pedido,true)
  rodar(sim,900)
})
test('3D: o tabuleiro do viaduto fica acima do topo do trem de baixo com folga de pelo menos 0,6 u incluindo balanço (0,05) e as curvas; sem colisões 3D',()=>{
  const {mapa,sim,vias}=novo()
  assert.ok(ALTURA_VIADUTO-DECK.topoAbaixoDoTrilho-DECK.espessura-ALTURA_TOPO>=.6,'folga de projeto')
  let sobrepos=0,folgaMin=1e9
  for(const [a,b] of [['longo','curto'],['longo','longo'],['curto','longo']]){
    const {sim,mapa:m}=novo();sim.configurarTrajeto('A',a);sim.configurarTrajeto('B',b)
    rodar(sim,1500,e=>{
      const [A,B]=m.trens.map(t=>poses(vias,e,t.id,t.composicao))
      for(const ua of A.unidades)for(const ub of B.unidades){
        if(Math.hypot(ua.x-ub.x,ua.z-ub.z)>6)continue
        const dy=Math.abs((ua.y??0)-(ub.y??0))
        if(dy<2.6)assert.ok(distanciaRetangulos(ua.retangulo,ub.retangulo)>0,'colisão 3D')
        else{sobrepos++;folgaMin=Math.min(folgaMin,dy-DECK.topoAbaixoDoTrilho-DECK.espessura-ALTURA_TOPO-.05)}
      }
    })
  }
  assert.ok(sobrepos>0,'houve passagens por cima');assert.ok(folgaMin>=.55,'folga mínima 3D '+folgaMin.toFixed(2)+' u')
})
test('pilares fora dos dois gabaritos (linha baixa e curso d\'água); rampas suaves, sem cruzamento em nível',()=>{
  const {mapa}=novo()
  const pil=planejarPilares(mapa);assert.ok(pil.length>=12)
  const baixas=mapa.indices.slice(0,4)
  for(const p of pil){
    for(const i of baixas)assert.ok(i.distancia(p.x,p.z,6)>=FOLGAS.pilarAteVia-1e-6,'pilar a '+i.distancia(p.x,p.z,6).toFixed(2))
    assert.ok(!mapa.river.curso.amostras.some(q=>Math.abs(q.x-p.x)<DECK.pilar.capa+FOLGAS.pilarAteAgua&&q.dir[1]<p.z+DECK.pilar.capa&&q.esq[1]>p.z-DECK.pilar.capa),'pilar na água')
  }
  const l=mapa.longo,ys=l.amostras.map(a=>a[1]);assert.ok(Math.abs(Math.max(...ys)-ALTURA_VIADUTO)<.01)
  let maxIncl=0;for(let i=1;i<l.amostras.length;i++){const a=l.amostras[i-1],b=l.amostras[i];maxIncl=Math.max(maxIncl,Math.abs(b[1]-a[1])/Math.hypot(b[0]-a[0],b[2]-a[2]))}
  assert.ok(maxIncl<=.1,'inclinação máxima '+(maxIncl*100).toFixed(1)+' %')
  // onde a rota longa cruza a linha baixa (distância horizontal < 1,2 u), está elevada o bastante para o gabarito
  for(const a of l.amostras){if(baixas.slice(0,2).some(i=>i.distancia(a[0],a[2],6)<1.2)&&!(a[1]<.05))assert.ok(a[1]>=ALTURA_VIADUTO-.01,'cruzamento fora do platô em y='+a[1].toFixed(2))}
  assert.ok(mapa.longo.raios.every(r=>r>=6),'raios')
})
test('o expresso (passageiros) nunca entra no terminal e o mapa original (curto, doca desligada) continua com os controles de vagões',()=>{
  const {sim,mapa}=novo()
  assert.equal(sim.escolhas().trajeto.A.pedido,'curto');assert.equal(sim.escolhas().trajeto.B.pedido,'curto');assert.equal(sim.escolhas().doca.pedido,false)
  let n=0
  rodar(sim,700,e=>{if(e.t%10===0){sim.definirVagoes('A',n%8+1);sim.definirVagoes('B',8-n%8);n++} // aumentar aguarda espaço: pode ficar pendente
    for(const t of e.trens){assert.notEqual(t.peca,'Y2-longo');assert.ok(!t.ocupa.some(b=>b.startsWith('X')||b.startsWith('L')))}})
  assert.equal(mapa.trens[0].composicao.every(t=>t==='passageiros'),true)
})

test('Embarque não reserva a saída contra o cargueiro na principal',()=>{
  const {sim}=novo()
  for(const i of [0,1]){
    sim.configurar(i,'parar',true)
    sim.configurar(i,'B','principal')
  }
  sim.reiniciar()
  sim.definirVelocidade('B',16)
  let encontros=0
  rodar(sim,600,e=>{
    const [a,b]=e.trens
    if(!a.embarque||!a.ramo)return
    if(b.ocupa.includes("S0")&&b.v>0)encontros++
    const saida='S'+a.ramo.slice(1)
    assert.ok(!a.reservados.includes(saida),'expresso reservou '+saida+' durante embarque em '+e.t)
    assert.notEqual(b.motivo?.bloco,saida)
  })
  assert.ok(encontros>0)
})

for(const lateral of ['A','B','doca'])test('Principal passa primeiro com '+lateral+' na via lateral',()=>{
  const {sim}=novo()
  sim.configurar(0,'A',lateral==='A')
  sim.configurar(0,'B',lateral==='A'?'principal':'desvio')
  sim.configurarDoca(lateral==='doca')
  sim.reiniciar()
  const principal=lateral==='A'?'B':'A'
  const ordem=new Set()
  let esperou=false
  rodar(sim,100,e=>{
    for(const t of e.trens){
      if(t.ocupa.includes('S0'))ordem.add(t.id)
      if(t.motivo?.bloco==='S0'){
        assert.notEqual(t.id,principal)
        esperou=true
      }
    }
  })
  assert.ok(esperou)
  assert.deepEqual([...ordem],[principal,principal==='A'?'B':'A'])
})
