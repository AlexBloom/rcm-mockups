import {
  ACESFilmicToneMapping, Box3, Color, DirectionalLight, HemisphereLight,
  MirroredRepeatWrapping, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Scene, Mesh, ShadowMaterial, SRGBColorSpace, TextureLoader,
  Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCatalogModel } from './catalog-model.js';
import { createCatalogLogoStamp, createLogoStamp } from './logo-stamp.js';

const studio = { key: 2.1, fill: 1.15, rim: 1.45, position: [-.50,.82,.60], color: '#fff1de', environment: .65 };
const defaultCamera = new Vector3(.49,.40,.72);
const target = new Vector3(0,.185,0);
const backCamera = new Vector3(-.49,.40,-.72);
const detailCamera = new Vector3(.14,.18,.51);
const detailTarget = new Vector3(0,.076,0);
const views = {
  front: new Vector3(.52,.36,1), back: new Vector3(-.52,.36,-1),
  end: new Vector3(1,.28,-.25), interior: new Vector3(.25,.29,1),
  inside: new Vector3(.25,.30,1), outside: new Vector3(.32,.30,1),
  vertical: new Vector3(.42,.26,1), horizontal: new Vector3(.30,.35,1),
};

function fitCamera(bounds, direction, camera) {
  const middle = bounds.getCenter(new Vector3());
  const forward = direction.clone().normalize();
  const right = new Vector3(0,1,0).cross(forward).normalize();
  const up = forward.clone().cross(right);
  const vertical = Math.tan(camera.fov*Math.PI/360);
  const horizontal = vertical*camera.aspect;
  let distance=0;
  for (const x of [bounds.min.x,bounds.max.x]) for (const y of [bounds.min.y,bounds.max.y]) for (const z of [bounds.min.z,bounds.max.z]) {
    const delta = new Vector3(x,y,z).sub(middle);
    distance = Math.max(distance,delta.dot(forward)+Math.max(Math.abs(delta.dot(right))/horizontal,Math.abs(delta.dot(up))/vertical));
  }
  return { middle, distance:distance*1.20, forward };
}

async function deluxeModel(scene) {
  const modelUrl = new URL('../../assets/models/104-deluxe-tote.glb', import.meta.url);
  modelUrl.search = new URL(import.meta.url).search;
  const { scene:model } = await new GLTFLoader().loadAsync(modelUrl.href);
  scene.add(model);
  const stamp=createLogoStamp(model,scene);
  return {
    groups:[model,stamp.detail],
    display(view) {
      model.visible=view!=='interior';
      stamp.detail.visible=view==='interior';
      return view==='interior' ? stamp.detail : model;
    },
    stamp(artwork,placements,finish) {
      const { zone,box }=placements[0] ?? {};
      stamp.update(artwork,zone,box,finish);
    },
  };
}

function catalogModel(product,scene) {
  const model=createCatalogModel(product);
  scene.add(...model.groups);
  const stamp=createCatalogLogoStamp(model.projections);
  return { ...model, stamp:stamp.update };
}

export async function createProductViewer(container,product) {
  const renderer = new WebGLRenderer({ antialias:true, alpha:true });
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(36,1,.003,10);
  const environment = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(environment,.045);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = studio.environment;
  environment.dispose();
  pmrem.dispose();

  const key = new DirectionalLight(studio.color,studio.key);
  const fill = new HemisphereLight('#f5f0e6','#6f6055',studio.fill);
  const rim = new DirectionalLight('#eff3ff',studio.rim);
  key.castShadow = true;
  key.shadow.mapSize.set(1024,1024);
  key.shadow.bias = -.0002;
  key.shadow.radius = 3;
  scene.add(key,key.target,fill,rim);
  const ground = new Mesh(new PlaneGeometry(8,8),new ShadowMaterial({ opacity:.13 }));
  ground.rotation.x=-Math.PI/2;
  ground.receiveShadow=true;
  scene.add(ground);

  const deluxe = product.sku==='104';
  let model;
  try {
    model=deluxe ? await deluxeModel(scene) : catalogModel(product,scene);
  } catch (error) {
    envTarget.dispose();
    renderer.dispose();
    throw error;
  }
  const materials=new Map();
  for (const group of model.groups) group.traverse(node=>{
    if (!node.isMesh) return;
    node.castShadow=true;
    node.receiveShadow=true;
    for (const material of [].concat(node.material)) materials.set(material.name,material);
  });
  let view=product.views[0];
  let activeGroup=model.display(view);
  let stampedArtwork;
  let stampState;
  const canvas=renderer.domElement;
  canvas.setAttribute('aria-label',`Rotatable 3D model of ${product.name}`);
  canvas.tabIndex=0;
  container.append(canvas);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;
  orbit.maxPolarAngle=Math.PI*.484;
  orbit.minPolarAngle=.24;

  const render=()=>{
    if (container.clientWidth && container.clientHeight) renderer.render(scene,camera);
  };
  function lightFor(bounds) {
    const center=bounds.getCenter(new Vector3());
    const size=bounds.getSize(new Vector3());
    const scale=deluxe ? 1 : Math.max(size.x,size.y,size.z)/.45;
    const aim=deluxe ? target : center;
    key.target.position.copy(aim);
    key.position.set(...studio.position).multiplyScalar(scale);
    rim.position.set(.25,.55,-.58).multiplyScalar(scale);
    if (!deluxe) {
      key.position.add(aim);
      rim.position.add(aim);
    }
    Object.assign(key.shadow.camera,{ left:-.46*scale,right:.46*scale,top:.52*scale,bottom:-.52*scale,near:.1*scale,far:2*scale });
    key.shadow.normalBias=.003*scale;
    key.shadow.camera.updateProjectionMatrix();
    ground.position.y=deluxe ? -.006 : bounds.min.y-.002*scale;
  }
  function resetCamera() {
    activeGroup.updateWorldMatrix(true,true);
    const bounds=new Box3().setFromObject(activeGroup);
    lightFor(bounds);
    if (deluxe) {
      const detail=view==='interior';
      camera.position.copy(detail ? detailCamera : view==='back' ? backCamera : defaultCamera);
      orbit.target.copy(detail ? detailTarget : target);
      orbit.minDistance=.43;
      orbit.maxDistance=1.65;
    } else {
      const direction = ['13','14'].includes(product.sku) ? new Vector3(.38,1,.75) : views[view] ?? views.front;
      const fitted=fitCamera(bounds,direction,camera);
      orbit.target.copy(fitted.middle);
      camera.position.copy(fitted.middle).addScaledVector(fitted.forward,fitted.distance);
      orbit.minDistance=fitted.distance*.40;
      orbit.maxDistance=fitted.distance*2.5;
    }
    orbit.update();
    render();
  }
  let lastAspect=0;
  function resize() {
    const { clientWidth:width,clientHeight:height }=container;
    if (!width || !height) return;
    const aspect=width/height;
    camera.aspect=aspect;
    camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
    if (!lastAspect || Math.abs(aspect-lastAspect)>.15) resetCamera();
    else render();
    lastAspect=aspect;
  }
  orbit.addEventListener('change',render);
  canvas.addEventListener('keydown',event=>{
    const rotation={ ArrowLeft:-1,ArrowRight:1 }[event.key];
    if (!rotation) return;
    event.preventDefault();
    camera.position.sub(orbit.target).applyAxisAngle(new Vector3(0,1,0),rotation*.20).add(orbit.target);
    orbit.update();
  });
  new ResizeObserver(resize).observe(container);
  resize();

  const cache=new Map();
  const leatherSlots=[
    ['Body Leather','body',1],['Strap Leather','strap',1],
    ['Leather Edge','body',.72],['Interior Leather','body',.67],
  ];
  let materialRevision=0;
  let currentMaterials;
  let selectedTextures=Promise.resolve([]);
  function getTexture(source) {
    if (!cache.has(source)) {
      const texture=new TextureLoader().loadAsync(source).then(value=>{
        value.colorSpace=SRGBColorSpace;
        value.flipY=false;
        value.wrapS=value.wrapT=MirroredRepeatWrapping;
        value.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);
        return value;
      }).catch(error=>{ cache.delete(source); throw error; });
      cache.set(source,texture);
    }
    return cache.get(source);
  }
  function setMaterials(selection) {
    if (currentMaterials && ['body','strap','hardware','zipper'].every(key=>currentMaterials[key]===selection[key])) return;
    currentMaterials=selection;
    const revision=++materialRevision;
    if (selection.hardware) materials.get('Hardware')?.color.set(selection.hardware.metal[1]);
    if (selection.zipper) materials.get('Zipper Tape')?.color.set(selection.zipper.color);
    materials.get('Stitching')?.color.copy(new Color(selection.body.color).multiplyScalar(.53));
    selectedTextures=Promise.allSettled(leatherSlots.filter(([name])=>materials.has(name)).map(async ([name,slot,tint])=>{
      const material=materials.get(name);
      const leather=selection[slot] ?? selection.body;
      material.map=null;
      material.color.set(leather.color).multiplyScalar(tint);
      material.needsUpdate=true;
      const texture=await getTexture(leather.texture);
      if (revision!==materialRevision) return;
      material.map=texture;
      material.color.setRGB(tint,tint,tint);
      material.needsUpdate=true;
      render();
    }));
    render();
  }
  function setView(next) {
    if (next===view) return;
    view=next;
    activeGroup=model.display(view);
    resetCamera();
  }
  function setArtwork(artwork,placements,finish) {
    const state=placements.map(({zone,box})=>[zone.id,finish,box.x,box.y,box.width,box.height].join(':')).join('|');
    if (artwork===stampedArtwork && state===stampState) return;
    model.stamp(artwork,placements,finish);
    stampedArtwork=artwork;
    stampState=state;
    render();
  }

  async function downloadScreenshot() {
    let revision,results;
    do {
      revision=materialRevision;
      results=await selectedTextures;
    } while (revision!==materialRevision);
    if (results.some(result=>result.status==='rejected')) throw new Error('A leather scan did not load.');
    renderer.render(scene,camera);
    const screenshot=document.createElement('canvas');
    screenshot.width=canvas.width;
    screenshot.height=canvas.height;
    const ctx=screenshot.getContext('2d');
    const {width,height}=screenshot;
    const gradient=ctx.createRadialGradient(width*.45,height*.44,width*.04,width*.45,height*.44,Math.max(width,height)*.72);
    gradient.addColorStop(0,'#f8f4ea');
    gradient.addColorStop(1,'#e6dfd0');
    ctx.fillStyle=gradient;
    ctx.fillRect(0,0,width,height);
    ctx.drawImage(canvas,0,0);
    const blob=await new Promise(resolve=>screenshot.toBlob(resolve,'image/png'));
    if (!blob) throw new Error('The image could not be created.');
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');
    link.href=url;
    link.download=[product.sku,product.name.toLowerCase().replace(/[^a-z0-9]+/g,'-'),currentMaterials.body.id,view].join('-')+'.png';
    link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),10000);
  }
  return { resize, resetCamera, setMaterials, setView, setArtwork, downloadScreenshot };
}
