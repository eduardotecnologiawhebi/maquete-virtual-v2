import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {criarMapa} from '../src/mapas.mjs'
import {amostrasDoViaduto,construirViaduto} from '../src/viaduto.mjs'

for(const leve of [true,false])test('Trilhos contínuos nas duas agulhas e nos dois cruzamentos elevados, leve='+leve,()=>{
  const mapa=criarMapa('ultrapassagens')
  const via=construirViaduto(mapa,{leve})
  const trilhos=via.grupo.getObjectByName('via-detalhada').children.filter(o=>o.name.startsWith('trilho-'))
  const raio=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,1)
  let cruzamentos=0,antes=false
  for(const p of amostrasDoViaduto(mapa.longo,.06).pts){
    const cruza=p.y>2 && mapa.indices[0].distancia(p.x,p.z,2)<.8
    if(cruza&&!antes)cruzamentos++
    antes=cruza
    const margem=Math.min(p.d,mapa.longo.peca.comprimento-p.d)
    if(!cruza&&(margem>5||margem<.01))continue
    for(const lat of [-.31,.31]){
      raio.ray.origin.set(p.x-p.tz*lat,p.y+.5,p.z+p.tx*lat)
      assert.ok(raio.intersectObjects(trilhos,false).length,'trilho ausente em '+p.d)
    }
  }
  assert.equal(cruzamentos,2)
  via.liberar()
})

test('O viaduto sai e retorna em tangência nas retas do túnel',()=>{
  const {track,longo}=criarMapa('ultrapassagens')
  assert.ok(longo.raios.at(-1)>=12)
  for(const [u,d,s] of [[longo.uA,0,1],[longo.uB,longo.peca.comprimento,-1]]){
    for(const delta of [0,s*.01]){
      const [x,z]=track.route(u+delta)
      const [X,y,Z]=longo.peca.amostra(d+delta)
      assert.ok(Math.hypot(x-X,y,z-Z)<.0001)
    }
  }
})

test('A face iluminada da laje e dos dois guarda-corpos fica no topo',()=>{
  const mapa=criarMapa('ultrapassagens')
  const via=construirViaduto(mapa)
  const p=mapa.longo.peca.amostra(85)
  const q=mapa.longo.peca.amostra(85.01)
  const a=Math.atan2(q[2]-p[2],q[0]-p[0])
  for(const lat of [-1.42,0,1.42]){
    const obj=via.grupo.getObjectByName(lat?'guarda-corpos':'tabuleiro')
    const raio=new Raycaster(new Vector3(p[0]-Math.sin(a)*lat,p[1]+1,p[2]+Math.cos(a)*lat),new Vector3(0,-1,0))
    const [hit]=raio.intersectObject(obj)
    assert.ok(Math.abs(hit.point.y-(p[1]-.08+(lat?.34:0)))<.01)
    assert.ok(hit.face.normal.y>.99)
  }
  via.liberar()
})
