import test from 'node:test'
import assert from 'node:assert/strict'
import {cameras,canFade} from '../src/camera-mode.js'
test('A cabine e a vista aérea preservam a opacidade, inclusive ao trocar de câmera',()=>{
  assert.equal(cameras[3],'Cabine')
  assert.deepEqual(cameras.map((_,i)=>canFade(i,false)),[true,true,false,false,true])
  assert.ok(cameras.every((_,i)=>!canFade(i,true)))
})

import {cameraCauda} from '../src/cauda.mjs'
import {criarControlador} from '../src/experiencias.mjs'
import {PerspectiveCamera,Vector3} from 'three'

function conferir(unidades,cam,aspecto){
  const c=new PerspectiveCamera(cam.fov,aspecto,cam.near,cam.far)
  c.position.fromArray(cam.posicao);c.lookAt(...cam.alvo);c.updateMatrixWorld()
  for(const u of unidades)for(const x of [-2.87,2.87])for(const y of [.15,1.95])for(const z of [-.57,.57]){
    const p=new Vector3(x,y,z).applyAxisAngle(new Vector3(0,1,0),u.rotacaoY)
    p.add(new Vector3(u.x,0,u.z)).project(c)
    assert.ok(Math.abs(p.x)<.85&&Math.abs(p.y)<.66&&Math.abs(p.z)<1,JSON.stringify(p))
  }
}

test('Último vagão mostra de zero a cinco vagões, em reta e curva, nas duas orientações',()=>{
  assert.equal(cameras[4],'Último vagão')
  for(const asp of [375/740,16/9])for(let n=0;n<=5;n++)for(const curva of [0,.37,-.37,.59]){
    const u=Array.from({length:n+1},(_,i)=>({x:curva?5.63*Math.sin(curva*i)/curva:5.63*i,z:curva?5.63*(Math.cos(curva*i)-1)/curva:0,rotacaoY:curva*i}))
    const cam=cameraCauda(u,asp)
    conferir(u,cam,asp)
    const fim=u.at(-1)
    assert.ok((cam.posicao[0]-fim.x)*Math.cos(fim.rotacaoY)-(cam.posicao[2]-fim.z)*Math.sin(fim.rotacaoY)>0)
  }
})
test('cauda acompanha o trem selecionado sem esconder a locomotiva, incluindo troca em pausa',()=>{
 for(const id of ['blocos','encontro']){
  const c=criarControlador({id})
  c.acoes.camera('cauda')
  for(const asp of [375/740,16/9]){
    c.cabine.aspecto(asp)
    for(let i=0;i<40;i++){
      const q=c.quadro(.4).cabine
      conferir(q.posicoes[q.seguindo].unidades,q.camera,asp)
      assert.equal(q.visibilidade[q.seguindo].every(Boolean),true)
    }
    c.acoes.pausar();const anterior=c.cabine.seguindo;c.acoes.trem()
    const q=c.quadro(0).cabine
    assert.notEqual(q.seguindo,anterior);assert.equal(q.modo,'cauda')
    conferir(q.posicoes[q.seguindo].unidades,q.camera,asp)
    c.acoes.continuar()
  }
 }
})
