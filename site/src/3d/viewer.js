import {
  ACESFilmicToneMapping, Color, DirectionalLight, HemisphereLight, PCFSoftShadowMap,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, Mesh, ShadowMaterial,
  SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer,
} from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const profiles = {
  studio: { key: 2.1, fill: 1.15, rim: 1.45, position: [-.50,.82,.60], color: '#fff1de', environment: .65 },
  daylight: { key: 1.6, fill: 1.65, rim: .7, position: [-.40,.82,.35], color: '#f0f4ff', environment: .9 },
  edge: { key: 2.5, fill: .65, rim: 1.1, position: [.68,.47,.20], color: '#fff0d6', environment: .48 },
};
const defaultCamera = new Vector3(.49,.40,.72);
const target = new Vector3(0,.185,0);

export async function createDeluxeViewer(container) {
  const renderer = new WebGLRenderer({ antialias:true, alpha:true });
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const scene = new Scene();
  const camera = new PerspectiveCamera(36,1,.015,10);
  const environment = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(environment,.045);
  scene.environment = envTarget.texture;
  environment.dispose();
  pmrem.dispose();

  const key = new DirectionalLight('#fff1de', 2.1);
  const fill = new HemisphereLight('#f5f0e6','#6f6055',1.15);
  const rim = new DirectionalLight('#eff3ff',1.45);
  key.castShadow = true;
  key.target.position.copy(target);
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{ left:-.46, right:.46, top:.52, bottom:-.52, near:.1, far:2 });
  key.shadow.normalBias = .003;
  key.shadow.bias = -.0002;
  key.shadow.radius = 3;
  rim.position.set(.25,.55,-.58);
  scene.add(key,key.target,fill,rim);
  const ground = new Mesh(new PlaneGeometry(8,8),new ShadowMaterial({ opacity:.13 }));
  ground.rotation.x = -Math.PI/2;
  ground.position.y = -.006;
  ground.receiveShadow = true;
  scene.add(ground);

  let model;
  try {
    const modelUrl = new URL('../../assets/models/104-deluxe-tote.glb', import.meta.url);
    const result = await new GLTFLoader().loadAsync(modelUrl.href);
    model = result.scene;
  } catch (error) {
    envTarget.dispose();
    renderer.dispose();
    throw error;
  }

  const materials = new Map();
  model.traverse(node => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    materials.set(node.material.name,node.material);
  });
  scene.add(model);

  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label','Rotatable 3D model of the Deluxe Tote');
  canvas.tabIndex = 0;
  container.append(canvas);
  const orbit = new OrbitControls(camera,canvas);
  orbit.enablePan = false;
  orbit.target.copy(target);
  orbit.minDistance = .43;
  orbit.maxDistance = 1.65;
  orbit.maxPolarAngle = Math.PI * .484;
  orbit.minPolarAngle = .24;

  const render = () => {
    if (container.clientWidth && container.clientHeight) renderer.render(scene,camera);
  };
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
    render();
  };
  const resetCamera = () => {
    camera.position.copy(defaultCamera);
    orbit.target.copy(target);
    orbit.update();
    render();
  };
  orbit.addEventListener('change',render);
  canvas.addEventListener('keydown', event => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    camera.position.sub(target).applyAxisAngle(new Vector3(0,1,0),direction*.20).add(target);
    orbit.update();
  });
  new ResizeObserver(resize).observe(container);
  resetCamera();
  resize();

  const cache = new Map();
  const leatherSlots = [['Body Leather','body'],['Strap Leather','strap']];
  let materialRevision = 0;
  let currentMaterials;
  let selectedTextures = Promise.resolve();
  const setLighting = name => {
    const profile = profiles[name] ?? profiles.studio;
    key.intensity = profile.key;
    key.color.set(profile.color);
    key.position.set(...profile.position);
    fill.intensity = profile.fill;
    rim.intensity = profile.rim;
    scene.environmentIntensity = profile.environment;
    render();
    return profile.key;
  };
  setLighting('studio');

  function getTexture(source) {
    if (!cache.has(source)) {
      const texture = new TextureLoader().loadAsync(source).then(value => {
        value.colorSpace = SRGBColorSpace;
        value.flipY = false;
        value.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(),8);
        return value;
      }).catch(error => {
        cache.delete(source);
        throw error;
      });
      cache.set(source,texture);
    }
    return cache.get(source);
  }

  function setMaterials(selection) {
    if (currentMaterials && ['body','strap','hardware','zipper'].every(key => currentMaterials[key] === selection[key])) return;
    currentMaterials = selection;
    const revision = ++materialRevision;
    materials.get('Hardware').color.set(selection.hardware.metal[1]);
    materials.get('Zipper Tape').color.set(selection.zipper.color);
    materials.get('Thread').color.copy(new Color(selection.body.color).multiplyScalar(.54));
    selectedTextures = Promise.allSettled(leatherSlots.map(async ([name, slot]) => {
      const material = materials.get(name);
      const leather = selection[slot];
      material.map = null;
      material.color.set(leather.color);
      material.needsUpdate = true;
      const texture = await getTexture(leather.texture);
      if (revision !== materialRevision) return;
      material.map = texture;
      material.color.set('#ffffff');
      material.needsUpdate = true;
      render();
    }));
    render();
  }

  async function download() {
    let revision;
    let results;
    do {
      revision = materialRevision;
      results = await selectedTextures;
    } while (revision !== materialRevision);
    if (results.some(result => result.status === 'rejected')) throw new Error('A leather scan did not load.');
    const used = currentMaterials;
    const snapshot = model.clone(true);
    const materialCopies = new Map();
    snapshot.traverse(node => {
      if (!node.isMesh) return;
      const material = node.material;
      if (!materialCopies.has(material)) materialCopies.set(material,material.clone());
      node.material = materialCopies.get(material);
    });
    const exporter = new GLTFExporter();
    const buffer = await exporter.parseAsync(snapshot,{ binary:true, maxTextureSize:1024 });
    const url = URL.createObjectURL(new Blob([buffer],{ type:'model/gltf-binary' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `104-deluxe-tote-${used.body.id}-${used.strap.id}.glb`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url),10000);
  }

  return { resize, resetCamera, setMaterials, setLighting, download, setKey(value) { key.intensity = value; render(); } };
}
