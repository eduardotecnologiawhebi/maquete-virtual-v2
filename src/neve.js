// Neve acumulada: clareia o que está virado para cima em qualquer material da cena. uNeve (0 a 1) sobe aos poucos.
export const neve={uNeve:{value:0}}
export function comNeve(m,forca=1){
  if(m.userData.neve)return m
  m.userData.neve=true
  const antes=m.onBeforeCompile,chave=m.customProgramCacheKey
  m.onBeforeCompile=function(sh,r){
    antes?.call(m,sh,r);Object.assign(sh.uniforms,neve)
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uNeve;')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if(uNeve>.01){float nv=uNeve*${forca.toFixed(2)}*smoothstep(.35,.80,inverseTransformDirection(normalize(vNormal),viewMatrix).y*(gl_FrontFacing?1.:-1.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.85,.92)*(.82+.6*min(.3,diffuseColor.g)),nv);}`)
  }
  const texto=antes?antes.toString():''
  m.customProgramCacheKey=()=>'neve'+forca+(chave===Object.getPrototypeOf(m).customProgramCacheKey?texto:chave.call(m))
  return m
}
