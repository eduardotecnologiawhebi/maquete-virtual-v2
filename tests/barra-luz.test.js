import test from 'node:test'
import assert from 'node:assert/strict'
import {barraLuz} from '../src/camera-bar.js'

test('alternar o horário mantém a câmera, o mapa e a entrada de histórico',t=>{
  const element=()=>({children:[],attrs:{},append(o){this.children.push(o)},setAttribute(k,v){this.attrs[k]=v}})
  const barra=element(),hora={atual:'tarde'},urls=[]
  globalThis.document={createElement:element}
  globalThis.location=new URL('https://example.org/?camera=cauda#blocos')
  globalThis.history={state:{},replaceState(_,title,url){urls.push(url)}}
  t.after(()=>{delete globalThis.document;delete globalThis.location;delete globalThis.history})
  const atualizar=barraLuz(hora,v=>hora.atual=v,barra)
  const botoes=barra.children[0].children
  const ativos=()=>botoes.filter(b=>b.attrs['aria-pressed']==='true').map(b=>b.attrs['aria-label'])
  assert.deepEqual(ativos(),['Fim de tarde'])
  assert.equal(urls.length,0)
  botoes[2].onclick()
  assert.deepEqual(ativos(),['Noite'])
  assert.equal(urls[0].searchParams.get('hora'),'noite')
  assert.equal(urls[0].searchParams.get('camera'),'cauda')
  assert.equal(urls[0].hash,'#blocos')
  hora.atual='dia';atualizar()
  assert.deepEqual(ativos(),['Dia'])
})
