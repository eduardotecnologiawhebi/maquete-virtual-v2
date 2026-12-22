// Offline preview of the same recordings and mix used by the simulator.
import {crossings,mix,seamless,PAIRS,SLOT} from '../src/sound.js'
import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {METRES_PER_UNIT} from '../src/layout.js'
const rate=24000,pcm=new Float32Array(rate*14)
function read(name){
  const data=execFileSync('ffmpeg',['-v','error','-i','src/'+name+'.mp3','-ar',String(rate),'-ac','1','-f','f32le','-'],{maxBuffer:4e6})
  return new Float32Array(data.buffer,data.byteOffset,data.length/4)
}
const bed=seamless(read('rodagem'),rate),hits=read('rodas')
let d=12.7,count=0,phase=0,pair=0
const frameSamples=rate/60
for(let frame=0;frame<pcm.length/frameSamples;frame++){
  const speed=frame<300?12:frame<480?12+(frame-300)/15:24
  const delta=speed/(3.6*METRES_PER_UNIT*60),levels=mix(speed)
  for(let j=0;j<frameSamples;j++){
    const i=Math.floor(phase),f=phase-i
    pcm[frame*frameSamples+j]+=levels.roll*((1-f)*bed[i]+f*bed[(i+1)%bed.length])
    phase=(phase+levels.rate)%bed.length
  }
  for(const {fraction,truck} of crossings(d,delta)){
    if(truck>0)pair=(pair+5)%PAIRS
    const offset=Math.floor((frame+fraction)*frameSamples)
    const start=Math.round((pair*2+(truck>0?0:1))*SLOT*rate)
    for(let i=0;i<.30*rate&&offset+i<pcm.length;i++){
      pcm[offset+i]+=hits[start+Math.floor(i*(.975+speed*.001))]*levels.contact*(truck>0?1:.86)
    }
    count++
  }
  d+=delta
}
for(let i=0;i<pcm.length;i++)pcm[i]*=Math.min(1,i/(.13*rate),(pcm.length-i)/(.45*rate))
const data=Buffer.from(pcm.buffer)
writeFileSync('rodagem-real.wav',execFileSync('ffmpeg',['-v','error','-f','f32le','-ar',String(rate),'-ac','1','-i','-','-c:a','pcm_s16le','-f','wav','-'],{input:data}))
console.log(count,'impactos')
