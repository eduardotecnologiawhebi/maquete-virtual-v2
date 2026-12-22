import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,conflict,footprint} from '../src/layout.js'
import {JOINT_COUNT,total,JOINT_SPACING} from '../src/track.js'
import {passagemSonora,crossings,mix,seamless,PAIRS,SLOT} from '../src/sound.js'

test('Plataforma ocupa o retângulo na orientação atual',()=>{
  const station=[6,0,5,0]
  assert.equal(conflict(station,[station],0),'')
  assert.equal(conflict([6,0,5,1],[]),'Sobre os trilhos')
  assert.equal(conflict([6,0,0,1],[]),'')
  assert.deepEqual(footprint([6,0,0,1]),[2.28,6.05])
  assert.equal(conflict([6,0,0,1],[[0,1,5,0]]),'Espaço ocupado')
  assert.equal(conflict([6,0,0,1],[[0,4,0,0]]),'')
  assert.equal(conflict([6,12,0,0],[]),'')
  assert.equal(conflict([6,14,5,0],[]),'Sobre os trilhos')
})
test('10,8 km/h equivalem a uma unidade por segundo, independente dos quadros',()=>{
  assert.equal(advance(10.8,10.8,1).distance,1)
  for(let hz of [5,30,60,120]){
    let d=0,s=0
    for(let n=0;n<hz*10;n++){
      const step=advance(s,40,1/hz)
      d+=step.distance;s=step.speed
    }
    assert.ok(Math.abs(d-200/10.8)<1e-8)
    assert.ok(Math.abs(s-40)<1e-8)
  }
  assert.equal(advance(16,-12,2).speed,0)
  assert.equal(advance(16,-12,5).speed,-12)
})
test('Emendas em pares, nos dois sentidos, inclusive na passagem pelo início da volta',()=>{
  assert.equal(crossings(8,0).length,0)
  for(const dir of [-1,1]){
    let impacts=[]
    for(let n=0;n<1259;n++)impacts.push(...crossings((.2+dir*total*n/1259+total)%total,dir*total/1259))
    assert.equal(impacts.length,2*JOINT_COUNT)
    const pair=crossings(.5*JOINT_SPACING,dir*JOINT_SPACING)
    assert.equal(pair.length,2)
    assert.ok(pair[1].fraction-pair[0].fraction<.25)
  }
})
import {execFileSync} from 'node:child_process'
test('Os 18 contatos gravados são distintos e têm margem de volume',()=>{
  const raw=execFileSync('ffmpeg',['-v','error','-i','src/rodas.mp3','-ar','24000','-f','f32le','-'])
  const samples=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4)
  const size=Math.round(SLOT*24000)
  assert.equal(samples.length,size*PAIRS*2)
  const peaks=new Set()
  for(let i=0;i<2*PAIRS;i++){
    const slot=samples.subarray(size*i,size*(i+1))
    const peak=Math.max(...slot.map(Math.abs))
    assert.ok(peak>.25&&peak<1)
    assert.ok(Math.abs(slot.at(-1))<.005)
    peaks.add(peak)
  }
  assert.equal(peaks.size,PAIRS*2)
})
test('A emenda do ambiente tem transição contínua e a velocidade altera o som',()=>{
  const wave=Float32Array.from({length:3200},(_,i)=>Math.sin(i*.032))
  const loop=seamless(wave,1000)
  assert.ok(Math.abs(loop[0]-loop.at(-1))<.033)
  assert.ok(mix(12).rate<mix(24).rate)
  assert.ok(mix(40).contact+mix(40).roll<1)
})

test('Emendas no viaduto seguem a distância real a 40 km/h',()=>{
  for(const fps of [15,30,60]){
    const impactos=[]
    const trem=i=>({s:39.3*i/(fps*27),odometro:100*i/fps/9,v:40})
    const ouvir=(x,d)=>impactos.push(...crossings(x,d))
    for(let i=1;i<=27*fps;i++)passagemSonora(ouvir,trem(i-1),trem(i),1/fps)
    passagemSonora(ouvir,trem(0),trem(100),1/fps)
    assert.deepEqual(impactos.map(h=>h.truck),crossings(0,100).map(h=>h.truck))
  }
})
