import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {horario} from '../src/horario.mjs'
import {suspensao} from '../src/balanco.mjs'

test('ao entardecer o farol segue a cabine oculta e desliga com os faróis',()=>{
 const scene=new T.Scene(),sun=new T.DirectionalLight(),sky=new T.HemisphereLight(),cam=new T.PerspectiveCamera()
 scene.background=new T.Color();scene.fog=new T.Fog()
 const h=horario(scene,sun,sky,()=>{},'?hora=tarde')
 const head=new T.Group(),f=new T.SpotLight()
 head.userData={facho:f,lamps:{visible:true}}
 head.visible=false;head.position.set(10,0,0);head.rotation.y=Math.PI/2;f.position.set(-2,1.67,0)
 h.quadro(cam,head,null,true)
 const beam=scene.children.find(o=>o.isSpotLight)
 assert.equal(beam.visible,true)
 assert.ok(Math.abs(beam.position.z-2)<1e-6&&beam.target.position.z>6)
 head.userData.lamps.visible=false;h.quadro(cam,head,null,true);assert.equal(beam.visible,false)
 h.selecionar('dia',2);h.quadro(cam,head,null,false)
 assert.equal(sun.position.y,62);assert.equal(f.intensity,24)
 assert.equal(scene.background.getHex(),0xc7dded)
})
test('balanço limitado e amortecido em retas e curvas, pausa e reposicionamento',()=>{
 const p=new T.Group(),m=suspensao(p,'tanque'),pos=new T.Vector3()
 let max=0
 for(let i=0;i<180;i++){
   pos.x-=.05;m.passo(pos,i*.01,1/60)
   max=Math.max(max,Math.abs(p.rotation.x))
 }
 assert.ok(max>.005&&max<=.027)
 const antes=p.rotation.x
 m.passo(pos,1.79,0);assert.equal(p.rotation.x,antes)
 for(let i=0;i<180;i++)m.passo(pos,1.79,1/60)
 assert.ok(Math.abs(p.rotation.x)<.0001)
 pos.x=45;m.passo(pos,0,1/60);assert.equal(p.rotation.x,0)
})
test('os vagões reagem ao mesmo trecho com atraso e sem sincronismo forçado',()=>{
 const a=new T.Group(),b=new T.Group(),ma=suspensao(a),mb=suspensao(b)
 const valores=[]
 for(let i=0;i<250;i++){
  ma.passo({x:-i/20,z:0},0,1/60);mb.passo({x:(100-i)/20,z:0},0,1/60)
  valores.push(a.rotation.x)
 }
 assert.ok(Math.abs(valores[149]-b.rotation.x)<.0001)
 assert.notEqual(a.rotation.x,b.rotation.x)
})

