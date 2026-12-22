// Efeito de miniatura do perfil Alto (mesmo desfoque de foco raso de view.js) para os mapas novos, mais suavização das bordas (MSAA no alvo de render).
// O trem e a via em foco ficam nítidos; só o cenário distante é suavizado. Foco < 0 (cabine, vista aérea, último vagão) = sem desfoque.
// Usa só `three`: o mapa de profundidade é convertido em distância com o near/far da própria câmera. Nada é alocado por quadro.
import * as T from 'three'

export const MIN_AMOSTRAS = 4
export function criarMiniatura(renderer, {amostras = MIN_AMOSTRAS, raio = 5.2} = {}) {
  const buffer = new T.WebGLRenderTarget(1, 1, {samples: amostras, type: T.HalfFloatType, depthTexture: new T.DepthTexture(1, 1)})
  const post = new T.Scene(), plano = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const uniform = {image: {value: buffer.texture}, depthMap: {value: buffer.depthTexture}, pixel: {value: new T.Vector2()}, focus: {value: -1}, near: {value: 0.1}, far: {value: 400}, raio: {value: raio}}
  const material = new T.ShaderMaterial({
    uniforms: uniform, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
      varying vec2 v;
      uniform sampler2D image, depthMap;
      uniform vec2 pixel;
      uniform float focus, near, far, raio;
      void main(){
        float z=texture2D(depthMap,v).x;
        float d=near*far/(far-z*(far-near));
        float blur=focus<0.?0.:smoothstep(.23,.82,abs(d-focus)/focus)*raio;
        vec3 c=texture2D(image,v).rgb;
        if(blur>.18){
          vec2 q=vec2(.23,0.);
          for(int i=0;i<14;i++){
            q=mat2(-.737,.676,-.676,-.737)*q;
            c+=texture2D(image,v+pixel*blur*q*sqrt(float(i+1))).rgb;
          }
          c/=15.;
        }
        c*=1.05-.55*dot(v-.5,v-.5);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  post.add(new T.Mesh(new T.PlaneGeometry(2, 2), material))
  let ativa = false
  return {
    get ativa() { return ativa }, buffer, uniform,
    // chamar a cada mudança de perfil/tamanho. Fora do Alto o alvo encolhe para 1×1 (sem memória nem custo).
    ajustar(w, h, ativo) {
      ativa = !!ativo
      if (ativa) buffer.setSize(w, h); else buffer.setSize(1, 1)
      uniform.pixel.value.set(1 / w, 1 / h)
    },
    // foco: distância da câmera ao alvo (>0) ou -1 para nítido em toda a imagem
    desenhar(scene, camera, foco) {
      uniform.focus.value = foco; uniform.near.value = camera.near; uniform.far.value = camera.far
      renderer.setRenderTarget(buffer); renderer.render(scene, camera)
      renderer.setRenderTarget(null); renderer.render(post, plano)
    },
    liberar() { buffer.dispose(); buffer.depthTexture.dispose(); material.dispose() }
  }
}
// Vistas com desfoque de foco raso: só as externas (Acompanhar e Lateral). Cabine, vista aérea e último vagão ficam nítidos.
export const focoMiniatura = (modo, camera, alvo) => modo === 'externa' || modo === 'lateral' ? camera.position.distanceTo(alvo) : -1
