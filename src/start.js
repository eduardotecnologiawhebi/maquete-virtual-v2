// Cada viagem tem uma cena WebGL própria. Reiniciar o documento encerra a
// cena anterior, inclusive ao voltar e avançar entre rotas com fragmento.
import {garantir,definirDetalhe} from './acervo.js'
import {profiles,nivelInicial} from './quality.js'
import {carregarSolo} from './solo.js'
import {CARGAS,engines} from './models.js'
import {PECAS} from './pecas.mjs'
import {lerFrota,modelosDaFrota} from './frota.js'
import {MODELOS as DA_VILA} from './serra-vila.js'
import {decode} from './storage.js'
import {criarMapa} from './mapas.mjs'

window.addEventListener('hashchange',()=>location.reload())
document.addEventListener('click',event=>{
  const link=event.target.closest('a[href^="#"]')
  if(!link||event.defaultPrevented||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return
  if(link.hash===location.hash){
    event.preventDefault()
    link.closest('dialog')?.close()
  }
})
const tela=document.getElementById('loading'),verde=['arvore','arvore2','ipe','pinheiro','araucaria','coqueiro','arbusto','flor','capim','pedra','pedra2']
const falha=e=>{
  console.error(e)
  if(tela)tela.innerHTML='<p>'+(/^(Modelo|Textura)/.test(e?.message??'')?'Não foi possível baixar os modelos. Verifique a conexão e recarregue a página.':'Não foi possível iniciar o 3D. Verifique se a aceleração gráfica está ativa e use um navegador com WebGL 2.')+'</p>'
}
async function baixar(ids){
  definirDetalhe(profiles[nivelInicial()])
  tela.innerHTML='<div class="carga"><strong>Montando a maquete</strong><i><b></b></i><span>0%</span></div>'
  const barra=tela.querySelector('b'),texto=tela.querySelector('span')
  await Promise.all([carregarSolo(),garantir(ids,p=>{barra.style.width=p*100+'%';texto.textContent=Math.round(p*100)+'%'})])
}
const basicos=['casa','caixa','cerca','sinal','estacao',...verde]
function doEditor(codigo){
  const extra=[]
  try{
    const s=codigo?decode(codigo):null
    if(s){
      extra.push(engines[s.engine][6],...(s.types||[]).filter(t=>t!=='carga'&&t!=='tanque'&&t!=='passageiros'))
      for(const [k] of s.items){const p=PECAS[k];extra.push(...(p.passagem?['cancela','braco']:[p.modelo]))}
    }
  }catch{}
  return [...basicos,'sd40','tanque','passageiros',...CARGAS,...extra]
}
const rota=location.hash
async function abrir(){
  if(rota===''||rota==='#'||rota==='#inicio')return (await import('./inicio.js')).inicio()
  if(rota.startsWith('#vitrine'))return (await import('./vitrine.js')).vitrine(rota.slice(9))
  if(rota==='#serra-das-pontes'){
    await baixar([...verde,...DA_VILA,...modelosDaFrota(lerFrota())])
    return (await import('./serra.js')).serra()
  }
  if(rota==='#grande-entroncamento'){
    const [{MODELOS},e]=await Promise.all([import('./entr-cena.js'),import('./entroncamento.js')])
    await baixar([...MODELOS,'sd40','u28','c39','sw12',...CARGAS,'tanque',...e.modelosDosTrens()])
    return e.entroncamento()
  }
  if(rota==='#ponte'){await baixar([...verde,'sd40','u28','tanque','passageiros','armazem']);return (await import('./bridge.js')).bridge()}
  if(['#ultrapassagens','#blocos','#encontro'].includes(rota)){
    const mapa=criarMapa(rota.slice(1)),pecas=mapa.items.flatMap(([k])=>PECAS[k]?.passagem?['cancela','braco']:PECAS[k]?.modelo??[])
    await baixar([...basicos,...mapa.trens.map(t=>engines[t.motor][6]),'ftb','tanque','passageiros',...CARGAS,'armazem',...pecas])
    return import('./main.js')
  }
  let codigo=rota.startsWith('#m=')?rota.slice(3):null
  if(rota==='#montar')try{codigo=localStorage.getItem('cordeiros:serra:v2')}catch{}
  await baixar(rota==='#serra'?doEditor().concat('c39'):doEditor(codigo))
  return import('./main.js')
}
abrir().then(m=>{window.maquete=m}).catch(falha)
