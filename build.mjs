import {build} from 'esbuild'
import {readFileSync as read, writeFileSync, readdirSync, existsSync} from 'node:fs'
// Listas geradas: decalques próprios (src/decalques/*.png)
const glb=readdirSync('docs/modelos').filter(f=>f.endsWith('.glb'))
const leves=existsSync('docs/modelos/leve')?readdirSync('docs/modelos/leve'):[]
const materiais=f=>{const b=read(f),n=b.readUInt32LE(12);return JSON.parse(b.subarray(20,20+n).toString()).materials?.map(m=>m.name.replace(/\.\d+$/,''))??[]}
const modelos=Object.fromEntries(glb.map(f=>[f.slice(0,-4),[+leves.includes(f),[...new Set([...materiais('docs/modelos/'+f),...(leves.includes(f)?materiais('docs/modelos/leve/'+f):[])])]]]))
const png=readdirSync('src/decalques').filter(f=>f.endsWith('.png')).sort()
writeFileSync('src/decalques/lista.js','// Gerado por build.mjs\n'+png.map((f,i)=>`import d${i} from './${f}'`).join('\n')+`\nexport const decalques={${png.map((f,i)=>`${JSON.stringify(f.slice(0,-4))}:d${i}`).join(',')}}\n`)
const js=await build({entryPoints:['src/start.js'],loader:{'.jpg':'dataurl','.png':'dataurl','.webp':'dataurl','.mp3':'dataurl','.glb':'binary'},define:{MODELOS:JSON.stringify(modelos),VERSAO:JSON.stringify(Date.now().toString(36))},bundle:true,minify:true,write:false,format:'iife',target:'es2020',legalComments:'none'})
const html=read('src/index.html','utf8')
  .replace('LOGO_DATA',read('src/logo-cordeiros.png','base64'))
  .replace('/*styles*/',()=>read('src/style.css','utf8'))
  .replace('/*bundle*/',()=>js.outputFiles[0].text.replaceAll('</script','<\\/script'))
  .replace('<!--license-->',()=> '<!-- Three.js\n'+read('node_modules/three/LICENSE','utf8')+' -->')
// docs/ é a pasta publicada pelo GitHub Pages. Modelos, texturas, miniaturas e capas moram lá; aqui só a página é refeita.
writeFileSync('docs/index.html',html)
writeFileSync('docs/.nojekyll','')
console.log('index.html',(html.length/1048576).toFixed(2),'MB ·',glb.length,'modelos')
