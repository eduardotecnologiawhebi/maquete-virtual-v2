// Compacta os GLB gravados: solda, reordena e quantiza (EXT_meshopt_compression). uso: node comprimir.mjs entrada saida
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS,EXTMeshoptCompression} from '@gltf-transform/extensions'
import {dedup,prune,weld,reorder,quantize} from '@gltf-transform/functions'
import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer'
import {readdirSync,statSync} from 'node:fs'
await MeshoptEncoder.ready;await MeshoptDecoder.ready
const [,,de,para]=process.argv,io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder})
let t=0
for(const f of readdirSync(de).filter(f=>f.endsWith('.glb'))){
  const d=await io.read(de+'/'+f)
  await d.transform(dedup(),prune({keepAttributes:true}),weld(),reorder({encoder:MeshoptEncoder}),quantize({quantizePosition:14,quantizeNormal:9,quantizeTexcoord:12,quantizeColor:12}))
  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.FILTER})
  await io.write(para+'/'+f,d);const s=statSync(para+'/'+f).size;t+=s;console.log(f,Math.round(s/1024)+' KB')
}
console.log('total',Math.round(t/1024)+' KB')
