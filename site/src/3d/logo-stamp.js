import {
  BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Mesh,
  MeshStandardMaterial, Raycaster, SRGBColorSpace, Vector3,
} from 'three';

const inch = .0254;
const surfaces = {
  body: { left: 84, top: 129, width: 471.11, height: 318.69, widthInches: 17, heightInches: 11.5, floor: 0 },
  patch: { left: 180.99, top: 215.60, width: 277.13, height: 166.28, widthInches: 10, heightInches: 6, floor: 2.15 },
  interior: { left: 136.50, top: 120, width: 367.10, height: 220.26, widthInches: 10, heightInches: 6, floor: 0 },
};

const metals = {
  'black-foil': { color: '#35322e', metalness: .56, roughness: .33 },
  'gold-foil': { color: '#e5b856', metalness: .78, roughness: .31 },
  'silver-foil': { color: '#e7e8e9', metalness: .78, roughness: .29 },
};

function textureFor(artwork, deboss) {
  if (!deboss) {
    const canvas = document.createElement('canvas');
    canvas.width = artwork.canvas.width;
    canvas.height = artwork.canvas.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(artwork.canvas, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }

  const canvas = document.createElement('canvas');
  canvas.width = artwork.canvas.width;
  canvas.height = artwork.canvas.height;
  const ctx = canvas.getContext('2d');
  const layer = document.createElement('canvas');
  layer.width = canvas.width;
  layer.height = canvas.height;
  const tone = layer.getContext('2d');
  const shift = Math.max(1, Math.min(canvas.width, canvas.height) * .013);
  for (const [offset, color] of [[shift, '#efce915c'], [-shift, '#21150d9c'], [0, '#301d12a6']]) {
    tone.clearRect(0,0,layer.width,layer.height);
    tone.globalCompositeOperation = 'source-over';
    tone.drawImage(artwork.canvas, 0, offset);
    tone.globalCompositeOperation = 'source-in';
    tone.fillStyle = color;
    tone.fillRect(0,0,layer.width,layer.height);
    ctx.drawImage(layer, 0, 0);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function logoMaterial(texture, finish) {
  const deboss = finish === 'deboss';
  const material = new MeshStandardMaterial({
    ...(deboss ? { roughness: .92 } : metals[finish]),
    map: texture,
    transparent: true,
    depthWrite: false,
    alphaTest: .012,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  material.name = `Logo · ${finish}`;
  return material;
}

function stampGeometry(panel, target, parent, box, reverse) {
  const segments = 12;
  const stride = segments + 1;
  const side = reverse ? -1 : 1;
  const origin = new Vector3();
  const direction = new Vector3(0, 0, -side);
  const ray = new Raycaster(origin, direction, 0, 2);
  const positions = [], uv = [], indices = [];
  target.updateWorldMatrix(true, false);

  // Ray tracing the real leather mesh keeps the imprint flush as the tote
  // rotates. Each location targets only its own panel, never a nearby trim mesh.
  for (let row = 0; row <= segments; row++) {
    for (let column = 0; column <= segments; column++) {
      const u = column / segments, v = row / segments;
      const x = ((box.x + u * box.width - panel.left) / panel.width - .5) * panel.widthInches;
      const y = (1 - (box.y + (1 - v) * box.height - panel.top) / panel.height) * panel.heightInches + panel.floor;
      origin.set(x * inch * side, y * inch, side);
      ray.set(origin, direction);
      const hit = ray.intersectObject(target, false)[0];
      if (!hit) return null;
      hit.point.z += side * .00032;
      parent.worldToLocal(hit.point);
      positions.push(hit.point.x, hit.point.y, hit.point.z);
      uv.push(u,v);
      if (row > 0 && column < segments) {
        const a = (row - 1) * stride + column;
        const b = a + stride;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createLogoStamp(tote, scene) {
  let body;
  let patch;
  tote.traverse(part => {
    if (part.userData.name === 'Tapered body and gussets') body = part;
    if (part.userData.name === 'Front patch pocket 10 by 6 inches') patch = part;
  });
  if (!body || !patch) throw new Error('The Deluxe Tote model is missing its logo panels.');

  // Use the same stitched pocket contour as an isolated interior detail while
  // the exterior model remains zipped closed.
  const detail = new Group();
  detail.name = 'Interior pocket detail';
  const interior = patch.clone();
  interior.name = 'Interior pocket leather';
  interior.scale.setScalar(inch);
  interior.position.set(0, -2.15 * inch, -1.73 * inch);
  detail.add(interior);
  detail.visible = false;
  scene.add(detail);

  let mesh;
  let cachedArtwork;
  const textures = new Map();

  function update(artwork, zone, box, finish) {
    if (mesh) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh = null;
    }
    if (cachedArtwork !== artwork) {
      for (const texture of textures.values()) texture.dispose();
      textures.clear();
      cachedArtwork = artwork;
    }
    if (!artwork) return;

    const isInterior = zone.view === 'interior';
    const isPatch = zone.view === 'front' && ['2','3'].includes(zone.catalogId);
    const panel = isInterior ? surfaces.interior : isPatch ? surfaces.patch : surfaces.body;
    const parent = isInterior ? detail : tote;
    const geometry = stampGeometry(panel, isInterior ? interior : isPatch ? patch : body, parent, box, zone.view === 'back');
    if (!geometry) return;
    const deboss = finish === 'deboss';
    if (!textures.has(deboss)) textures.set(deboss, textureFor(artwork, deboss));
    const material = logoMaterial(textures.get(deboss), finish);
    mesh = new Mesh(geometry, material);
    mesh.name = `Logo · location ${zone.catalogId}`;
    mesh.renderOrder = 2;
    parent.add(mesh);
  }

  return { detail, update };
}

function projectedGeometry(projection, box) {
  const { parent, normal, map, surfaces, sx, sy } = projection;
  parent.updateWorldMatrix(true,true);
  const direction = normal.clone().transformDirection(parent.matrixWorld).negate();
  const ray = new Raycaster(new Vector3(),direction,0,10);
  const centerX = box.x + box.width/2, centerY = box.y + box.height/2;
  const scale = Math.min(sx,sy);
  const sample = (u,v, targets) => {
    const point = map(centerX+(u-.5)*box.width*scale/sx,centerY+(.5-v)*box.height*scale/sy);
    const origin = parent.localToWorld(point.addScaledVector(normal,100));
    ray.set(origin,direction);
    return ray.intersectObjects(targets,false)[0];
  };
  const middle = sample(.5,.5,surfaces);
  if (!middle) return null;
  const segments=12, stride=segments+1;
  const positions=[], uv=[], indices=[];
  for (let row=0;row<=segments;row++) for(let column=0;column<=segments;column++) {
    const u=column/segments,v=row/segments;
    const hit=sample(u,v,[middle.object]);
    if (!hit) return null;
    const point=parent.worldToLocal(hit.point).addScaledVector(normal,.0126);
    positions.push(point.x,point.y,point.z);
    uv.push(u,v);
    if (row>0 && column<segments) {
      const a=(row-1)*stride+column,b=a+stride;
      indices.push(a,a+1,b,b,a+1,b+1);
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createCatalogLogoStamp(projections) {
  const stamps=[];
  const textures=new Map();
  let cachedArtwork;
  function update(artwork, placements, finish) {
    for (const mesh of stamps.splice(0)) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    if (cachedArtwork!==artwork) {
      for (const texture of textures.values()) texture.dispose();
      textures.clear();
      cachedArtwork=artwork;
    }
    if (!artwork) return;
    const deboss=finish==='deboss';
    if (!textures.has(deboss)) textures.set(deboss,textureFor(artwork,deboss));
    for (const { zone, box } of placements) {
      const projection=projections.get(zone.view);
      const geometry=projection && projectedGeometry(projection,box);
      if (!geometry) continue;
      const mesh=new Mesh(geometry,logoMaterial(textures.get(deboss),finish));
      mesh.name=`Logo · location ${zone.catalogId}`;
      mesh.renderOrder=2;
      projection.parent.add(mesh);
      stamps.push(mesh);
    }
  }
  return { update };
}
