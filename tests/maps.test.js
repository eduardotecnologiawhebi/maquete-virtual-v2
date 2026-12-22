import test from 'node:test'
import assert from 'node:assert/strict'
import {boards,standard} from '../src/maps.js'
import {makeTrack,presetsFor,original} from '../src/track.js'
import {blocked,conflict,resizeIssue,relocate} from '../src/layout.js'
import {encode,decode} from '../src/storage.js'

const large=boards[2]
const sample=decode('AwACCgIBBy8aAxoDAhECGgoiAi8CBEkzmpFRfLFr0R0K')
test('A expansão mantém o traçado em todas as posições e permite voltar sem deslocar objetos',()=>{
  for(const board of boards){
    const track=makeTrack(sample.track.points,board)
    for(let d=-30;d<200;d+=.75)assert.deepEqual(track.route(d),sample.track.route(d))
    const state={...sample,track}
    assert.equal(resizeIssue(state,standard),'')
    const copy=decode(encode(state))
    assert.equal(copy.track.board,board)
    assert.deepEqual(copy.items,sample.items)
    assert.deepEqual(copy.track.points,sample.track.points)
  }
})
test('Os nove modelos respeitam os limites e crescem junto com o mapa',()=>{
  for(const board of boards){
    for(const [i,[,points]] of presetsFor(board).entries()){
      const track=makeTrack(points,board)
      if(board.id)assert.ok(track.length>makeTrack(presetsFor(boards[board.id-1])[i][1],boards[board.id-1]).length)
      for(const [x,z] of track.path)assert.ok(Math.abs(x)<board.x&&Math.abs(z)<board.z)
      assert.deepEqual(decode(encode({...sample,track})).track.points,points)
    }
  }
})
test('Limites protegem casas, estações giradas, quantidades e traçados ao reduzir',()=>{
  const track=makeTrack(original.points,large),station=[6,22,0,0]
  assert.equal(conflict([2,49,25,0],[],-1,track),'')
  assert.equal(conflict([2,49,25,0],[],-1,original),'Fora da maquete')
  assert.equal(conflict([2,51,25,0],[],-1,track),'Fora da maquete')
  assert.match(resizeIssue({track,items:[station]},standard),/peças/)
  assert.equal(resizeIssue({track,items:[[6,22,0,1]]},standard),'')
  assert.match(resizeIssue({track,items:Array(121).fill([0,0,0,0])},standard),/120/)
  assert.match(resizeIssue({track:makeTrack(presetsFor(large)[1][1],large),items:[]},standard),/trilhos/)
})
test('Um mapa com 240 peças e 40 pontos cabe no compartilhamento e preserva coordenadas grandes',()=>{
  const points=[]
  for(let i=0;i<10;i++)points.push([-50+i*10,-30])
  for(let i=0;i<10;i++)points.push([50,-30+i*6])
  for(let i=0;i<10;i++)points.push([50-i*10,30])
  for(let i=0;i<10;i++)points.push([-50,30-i*6])
  const track=makeTrack(points,large)
  const items=Array.from({length:240},(_,i)=>[i%6,((i%20)*40-381)/10,Math.floor(i/20)*4-22.5,i%4])
  items[0]=[5,51.7,31.6,3];items[1]=[5,-51.6,-31.6,2]
  items.forEach((item,i)=>assert.equal(conflict(item,items,i,track),''))
  const code=encode({...sample,items,track})
  assert.ok(code.length<=1400)
  const copy=decode(code)
  assert.deepEqual(copy.items,items)
  assert.deepEqual(copy.track.points,points)
  assert.equal(encode(copy),code)
  assert.throws(()=>decode(encode({...sample,track,items:items.concat([items[0]])})))
  assert.throws(()=>makeTrack(points,boards[1]))
})
test('A busca de espaço na extensão evita conflitos e conserva as peças',()=>{
  const track=makeTrack(presetsFor(large)[2][1],large)
  const items=[[2,44,0,1],[1,0,0,0]]
  const hits=blocked(items,track)
  assert.deepEqual(hits,[0])
  const moved=relocate(items,track,hits)
  assert.deepEqual(blocked(moved,track),[])
  assert.deepEqual(moved[1],items[1])
  assert.ok(moved[0][1]>26)
})
