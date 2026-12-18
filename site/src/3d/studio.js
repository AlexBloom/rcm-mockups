import {
  DataTexture, DoubleSide, EquirectangularReflectionMapping, FloatType,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MirroredRepeatWrapping,
  OrthographicCamera, PlaneGeometry, RedFormat, RGBAFormat, ShaderMaterial,
  Vector3, WebGLRenderTarget,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { HorizontalBlurShader } from 'three/addons/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/addons/shaders/VerticalBlurShader.js';

// Reflect light cards separated by dark flags in polished hardware. This leaves
// the room environment and fixed Studio key unchanged for the leather.
export function metalReflections(pmrem) {
  const w=512, h=w/2;
  const pixels=new Float32Array(w*h*4);
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const a=i/w, y=j/h;
    const softbox = (a>.07 && a<.23 || a>.55 && a<.61 || a>.79 && a<.84) && y>.36 && y<.78;
    const strip = (a>.30 && a<.32 || a>.875 && a<.906) && y>.24 && y<.77;
    const ceiling = y>.76 && y<.90;
    const floor = y<.42 ? .16+.48*(1-y/.42) : .038;
    const light = strip ? 5 : softbox ? 2.3 : ceiling ? 1.2 : floor;
    const offset=(j*w+i)*4;
    pixels[offset]=light;
    pixels[offset+1]=light;
    pixels[offset+2]=light;
    pixels[offset+3]=1;
  }
  const source=new DataTexture(pixels,w,h,RGBAFormat,FloatType);
  source.mapping=EquirectangularReflectionMapping;
  source.needsUpdate=true;
  const target=pmrem.fromEquirectangular(source);
  source.dispose();
  return target;
}

// Isolate local grain from the broad brightness variations in the swatch.
// A single channel with mipmaps keeps the relief stable at catalog scale.
export function grainMap(texture) {
  const canvas=document.createElement('canvas');
  const size=canvas.width=canvas.height=Math.min(texture.image.width,768);
  const ctx=canvas.getContext('2d');
  ctx.drawImage(texture.image,0,0,size,size);
  const pixels=ctx.getImageData(0,0,size,size).data;
  const gray=new Uint8Array(size*size);
  const bump=new Uint8ClampedArray(size*size);
  for (let i=0;i<gray.length;i++) gray[i]=(pixels[i*4]+2*pixels[i*4+1]+pixels[i*4+2])/4;
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const i=y*size+x;
    const left=gray[i-Math.min(x,3)], right=gray[i+Math.min(size-1-x,3)];
    const above=gray[i-Math.min(y,3)*size], below=gray[i+Math.min(size-1-y,3)*size];
    bump[i]=128+(gray[i]-(left+right+above+below)*.25)*4;
  }
  const map=new DataTexture(new Uint8Array(bump.buffer),size,size,RedFormat);
  map.wrapS=map.wrapT=MirroredRepeatWrapping;
  map.minFilter=LinearMipmapLinearFilter;
  map.magFilter=LinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=Math.min(4,texture.anisotropy);
  map.needsUpdate=true;
  return map;
}

// A short repeat of interlaced warp and weft on the No. 5 zipper tape.
export function wovenTape() {
  const size=64;
  const pixels=new Uint8Array(size*size*4);
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const strand=(Math.floor(x/4)+Math.floor(y/4))%2 ? x : y;
    const value=205+32*Math.sin((strand+.5)*Math.PI/2)+15*Math.cos(x*Math.PI/4);
    const offset=(y*size+x)*4;
    pixels[offset]=pixels[offset+1]=pixels[offset+2]=value;
    pixels[offset+3]=255;
  }
  const map=new DataTexture(pixels,size,size);
  map.wrapS=map.wrapT=MirroredRepeatWrapping;
  map.minFilter=LinearMipmapLinearFilter;
  map.magFilter=LinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

// A single depth pass from below gives the actual footprint of each product,
// including straps and rings. Only a pose change needs a new shadow.
export function contactShadow(renderer,scene) {
  const resolution=384;
  const footprint=new WebGLRenderTarget(resolution,resolution);
  const scratch=new WebGLRenderTarget(resolution,resolution,{depthBuffer:false});
  const ground=new Mesh(new PlaneGeometry(1,1),new MeshBasicMaterial({
    color:'#37271c',alphaMap:footprint.texture,transparent:true,opacity:.53,
    side:DoubleSide,depthWrite:false,toneMapped:false,
  }));
  ground.rotation.x=Math.PI/2;
  scene.add(ground);
  const depth=new ShaderMaterial({
    side:DoubleSide,
    vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:'void main(){gl_FragColor=vec4(vec3(exp(-4.6*gl_FragCoord.z)),1.0);}',
  });
  const camera=new OrthographicCamera();
  camera.up.set(0,0,1);
  const blurX=new ShaderMaterial({...HorizontalBlurShader,uniforms:{tDiffuse:{value:footprint.texture},h:{value:0}}});
  const blurY=new ShaderMaterial({...VerticalBlurShader,uniforms:{tDiffuse:{value:scratch.texture},v:{value:0}}});
  const quad=new FullScreenQuad(blurX);
  let last;
  return (bounds,view)=>{
    if (last===view) return;
    last=view;
    const center=bounds.getCenter(new Vector3());
    const size=bounds.getSize(new Vector3());
    const span=Math.max(size.x,size.z,size.y*.75)*1.38;
    ground.scale.set(span,span,1);
    ground.position.set(center.x,bounds.min.y-.0001,center.z);
    camera.position.copy(ground.position);
    camera.lookAt(center);
    Object.assign(camera,{left:-span/2,right:span/2,top:span/2,bottom:-span/2,near:0,far:span*.23});
    camera.updateProjectionMatrix();
    const previous=renderer.getRenderTarget();
    const shadows=renderer.shadowMap.enabled;
    ground.visible=false;
    renderer.shadowMap.enabled=false;
    scene.overrideMaterial=depth;
    try {
      renderer.setRenderTarget(footprint);
      renderer.render(scene,camera);
      for (const radius of [2.1,1.4]) {
        blurX.uniforms.h.value=blurY.uniforms.v.value=radius/resolution;
        quad.material=blurX;
        renderer.setRenderTarget(scratch);
        quad.render(renderer);
        quad.material=blurY;
        renderer.setRenderTarget(footprint);
        quad.render(renderer);
      }
    } finally {
      renderer.setRenderTarget(previous);
      scene.overrideMaterial=null;
      renderer.shadowMap.enabled=shadows;
      ground.visible=true;
    }
  };
}
