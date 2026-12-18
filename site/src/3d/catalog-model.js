import {
  Box2, BufferGeometry, Float32BufferAttribute, Group,
  ExtrudeGeometry, Matrix4, Mesh, MeshStandardMaterial, Path, Quaternion, Shape, SphereGeometry,
  Vector2, Vector3,
} from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { carryHandles, closure, doppHandle, keyHardware, shoulderStrap, wristlet, zipper } from './leatherwork.js';

const inch = .0254;
const tileSize = span => clamp(span * 1.18, 5.25, 17.5);
const flatDepth = {
  '01': .34, '02': .32, '03': .32, '04': .42, '05': .26,
  '06': .15, '07': .15, '08': .29, '12': .30, '13': .12, '14': .12,
  '17': .42, '18': .52, '19': .13, '20': .13, '21': .13,
  '22': .13, '23': .13, '24': .13,
};
const bagDepth = { '105': 1.5, '09': .9, '10': .65, '11': 1.2 };
const dimensions = value => value.match(/\d+(?:\.\d+)?/g).map(Number);
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const signedPow = (n, p) => Math.sign(n) * Math.abs(n) ** p;

function finishes() {
  return {
    body: new MeshStandardMaterial({ name: 'Body Leather', color: '#68442d', roughness: .73 }),
    strap: new MeshStandardMaterial({ name: 'Strap Leather', color: '#272523', roughness: .76 }),
    edge: new MeshStandardMaterial({ name: 'Leather Edge', color: '#4f3425', roughness: .88 }),
    lining: new MeshStandardMaterial({ name: 'Interior Leather', color: '#4d3527', roughness: .9 }),
    hardware: new MeshStandardMaterial({ name: 'Hardware', color: '#d2b371', metalness: .82, roughness: .31 }),
    zipper: new MeshStandardMaterial({ name: 'Zipper Tape', color: '#302d2a', roughness: .95 }),
    stitch: new MeshStandardMaterial({ name: 'Stitching', color: '#433527', roughness: .91 }),
  };
}

function add(parent, name, geometry, material, position) {
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  if (position) mesh.position.copy(position);
  parent.add(mesh);
  return mesh;
}

function drawing(product, view) {
  const art = product.art[view];
  const [width, height] = dimensions(product.viewDimensions[view]);
  const [left, top, right, bottom] = art.bounds;
  const sx = width / (right - left), sy = height / (bottom - top);
  const paths = new SVGLoader().parse('<svg xmlns="http://www.w3.org/2000/svg">' +
    art.layers.map(([, path]) => `<path fill-rule="evenodd" d="${path}"/>`).join('') + '</svg>').paths;
  const point = (x, y) => new Vector2((x - (left + right) / 2) * sx, (bottom - y) * sy);
  const tile = tileSize(Math.max(width,height));
  let cut=0;
  return { ...art, width, height, sx, sy, point,
    parts: art.layers.map(([type], i) => ({ type, path: paths[i], tile, cut:type==='panel' ? ++cut : 0 })),
  };
}

function shapes(part, map) {
  return part.path.toShapes().map(source => {
    const outline = source.extractPoints(18);
    const transform = points => points.map(p => map(p.x, p.y));
    const shape = new Shape(transform(outline.shape));
    shape.holes = outline.holes.map(hole => new Path(transform(hole)));
    if (part.mount) {
      const hole = new Path();
      hole.absarc(...part.mount,.113,0,Math.PI*2,true);
      shape.holes.push(hole);
    }
    return shape;
  });
}

function geometryFrom(positions, indices, uv) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function plate(parent, name, part, map, surface, thickness, material, reverse = false, curved = false) {
  const outlines = shapes(part, map);
  if (!outlines.length) return null;
  const bevel = Math.min(.015, thickness * .22);
  let geometry = new ExtrudeGeometry(outlines, { depth: thickness, bevelEnabled: true,
    bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 12, steps: 1 });
  // Use the extrusion's face-local projection before bending the leather.
  // Switching axes vertex by vertex sheared the grain across bevel triangles.
  const uv = geometry.attributes.uv;
  // Give each pocket its own cut of the selected hide. The grain on adjacent
  // pieces should stay the same size without continuing across their seams.
  const phase = part.cut * 2.40;
  const u = .5+.145*Math.sin(phase), v = .11+.13*(1-Math.cos(phase));
  for (let i=0;i<uv.count;i++) uv.setXY(i,u+uv.getX(i)/part.tile,v+uv.getY(i)/part.tile);
  if (curved) geometry = new TessellateModifier(.20, 8).modify(geometry);
  const points = geometry.attributes.position;
  const normals = geometry.attributes.normal;
  const side = reverse ? -1 : 1;
  const normal = new Vector3();
  const step = .035;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i);
    // Rotate around Y for the back, preserving triangle winding.
    points.setXYZ(i, x * side, y, side * (surface(x * side, y) + points.getZ(i)));
    const slopeX = (surface((x+step)*side,y)-surface((x-step)*side,y))/(2*step);
    const slopeY = (surface(x*side,y+step)-surface(x*side,y-step))/(2*step);
    const nz = normals.getZ(i);
    normal.set(side*(normals.getX(i)-nz*slopeX),normals.getY(i)-nz*slopeY,side*nz).normalize();
    normals.setXYZ(i,normal.x,normal.y,normal.z);
  }
  return add(parent, name, geometry, material);
}

function outlineAt(points, y) {
  const hits = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
      hits.push(a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y));
    }
  }
  return hits.length ? [Math.min(...hits), Math.max(...hits)] : undefined;
}

function bagShell(parent, profile, width, height, open, dopp, materials) {
  const positions = [], uv = [], indices = [];
  const sides = dopp ? 192 : 96;
  const averageTile = tileSize(Math.max(width,height));
  const ringSize = sides + 1;
  const roundness = profile[0].roundness;
  const makeShell = (inner = false) => {
    const offset = positions.length / 3;
    for (const { y, center, halfWidth, halfDepth } of profile) {
      const inset = inner ? .10 : 0;
      const ring = [];
      let distance = 0;
      for (let i = 0; i <= sides; i++) {
        const angle = i / sides * Math.PI * 2 - Math.PI / 2;
        const sin = Math.sin(angle);
        let x = center + Math.max(.015, halfWidth - inset) * signedPow(Math.abs(sin)<1e-8 ? 0 : sin, roundness);
        const z = Math.max(.015, halfDepth - inset) * signedPow(Math.abs(Math.cos(angle)) < 1e-8 ? 0 : Math.cos(angle), roundness);
        if (dopp) {
          // Both ends fold inward where the handle is captured by the gusset.
          const tuck = (Math.abs(z)-1.80)/.095;
          const fade = clamp(Math.min(y,height-y-.28)/.58,0,1);
          x -= Math.sign(sin)*fade*.13*Math.exp(-tuck*tuck);
        }
        const previous = ring.at(-1);
        if (previous) distance += Math.hypot(x - previous.x, z - previous.z);
        ring.push({ x, z, distance });
      }
      for (const point of ring) {
        positions.push(point.x, inner ? Math.max(.12, y) : y, point.z);
        // Keep the center of the grain fixed as the side seams taper.
        const arc = point.distance < distance/2 ? point.distance : distance-point.distance;
        uv.push(.5+(arc-distance/4)/averageTile,.13+y/averageTile);
      }
    }
    for (let row = 0; row < profile.length - 1; row++) for (let i = 0; i < sides; i++) {
      const a = offset + row * ringSize + i, b = a + ringSize;
      if (inner) indices.push(a,b,a+1,b,b+1,a+1);
      else indices.push(a,a+1,b,b,a+1,b+1);
    }
    return offset;
  };
  function cap(start, reverse, y) {
    const center = positions.length / 3;
    positions.push(profile[0].center, y, 0);
    uv.push(.5,.5);
    const edge=center+1;
    for (let i=0;i<=sides;i++) {
      const [x,,z]=positions.slice((start+i)*3,(start+i)*3+3);
      positions.push(x,y,z);
      uv.push(.5+x/averageTile,.5+z/averageTile);
    }
    for (let i = 0; i < sides; i++) {
      if (reverse) indices.push(center,edge+i+1,edge+i);
      else indices.push(center,edge+i,edge+i+1);
    }
  }
  const outer = makeShell();
  cap(outer, true, 0);
  const top = (profile.length - 1) * ringSize;
  const shell = geometryFrom(positions,indices,uv);
  const normals = shell.attributes.normal;
  for (let i=0;i<=top;i+=ringSize) {
    const seam = new Vector3().fromBufferAttribute(normals,i).add(new Vector3().fromBufferAttribute(normals,i+sides)).normalize();
    for (const j of [i,i+sides]) normals.setXYZ(j,seam.x,seam.y,seam.z);
  }
  const exterior = add(parent,'Soft leather body and gussets',shell,materials.body);
  if (open) {
    const before = indices.length;
    const inner = makeShell(true);
    cap(inner, false, .12);
    for (let i = 0; i < sides; i++) {
      const a = top + i, b = inner + top + i;
      indices.push(a,a+1,b,b,a+1,b+1);
    }
    // The inside and rolled rim share the same grain with a darker leather tone.
    add(parent, 'Open tote lining and rim', geometryFrom(positions, indices.slice(before), uv), materials.lining);
  } else {
    const start = indices.length;
    cap(top, false, height);
    add(parent, 'Top leather closure', geometryFrom(positions, indices.slice(start), uv), materials.body);
  }
  return exterior;
}

function bagProfile(art, depth, open, dopp, satchel) {
  const points = shapes(art.parts[0], art.point)[0].getPoints(20);
  const h = art.height;
  const rows = Array.from({ length: 45 }, (_, i) => h * i / 44);
  const profile = rows.map(y => {
    const [left, right] = outlineAt(points, clamp(y, .002, h - .002)) ?? [-art.width / 2, art.width / 2];
    const t = y / h;
    const width = (right - left) / 2;
    const base = dopp ? 1-.08*(2*t-1)**6 : open || satchel
      ? .82+.18*Math.sin(Math.PI*t) : 1-.17*Math.exp(-t*28);
    const closure = clamp((1-t)/.52,0,1);
    const taper=closure*closure*(3-2*closure);
    const fold = Math.max(0,1-(h-y)/1.13);
    const top = satchel ? Math.sqrt(1-fold*fold) : open ? .72+.28*taper : dopp ? 1 : 1-.895*t**1.60;
    const halfDepth = Math.max(open || dopp || satchel ? .055 : .18, depth / 2 * base * top * Math.min(1, width / (art.width * .2)));
    return { y, center: (right + left) / 2, halfWidth: Math.max(.015, width), halfDepth, roundness: dopp ? .27 : .48 };
  });
  const surface = (x, y) => {
    const row = clamp(y / h, 0, 1) * (profile.length - 1);
    const a = profile[Math.floor(row)], b = profile[Math.ceil(row)];
    const t = row % 1;
    const interpolate = key => a[key] * (1 - t) + b[key] * t;
    const ratio = clamp(Math.abs(x - interpolate('center')) / interpolate('halfWidth'), 0, .9999);
    return interpolate('halfDepth') * (1 - ratio ** (2 / a.roundness)) ** (a.roundness / 2);
  };
  return { profile, surface };
}

function stitches(parent, art, part, surface, reverse, material) {
  const side = reverse ? -1 : 1;
  const segments = [];
  const thickness = clamp(art.width/500,.014,.026);
  const dash = new SphereGeometry(1,8,4).scale(.044,thickness*.58,thickness*.58);
  const direction = new Vector3(1,0,0);
  for (const contour of part.path.subPaths) {
    const length = contour.getLength();
    const count = Math.max(1, Math.floor(length * Math.min(art.sx,art.sy) / .14));
    for (let i = 0; i < count; i++) {
      const a = contour.getPointAt((i + .20) / count), b = contour.getPointAt((i + .78) / count);
      const point = art.point(a.x,a.y), end = art.point(b.x,b.y);
      const start3 = new Vector3(side*point.x,point.y,side*surface(side*point.x,point.y));
      const end3 = new Vector3(side*end.x,end.y,side*surface(side*end.x,end.y));
      const delta = end3.clone().sub(start3);
      if (delta.lengthSq() < 1e-8) continue;
      const segment = dash.clone().scale(delta.length() / .08,1,1);
      const rotation = new Quaternion().setFromUnitVectors(direction,delta.clone().normalize());
      segment.applyMatrix4(new Matrix4().makeRotationFromQuaternion(rotation));
      const middle = start3.add(end3).multiplyScalar(.5);
      segment.translate(middle.x,middle.y,middle.z);
      segments.push(segment);
    }
  }
  if (segments.length) add(parent, 'Stitched seam', mergeGeometries(segments), material);
}

function createBag(product, root, materials, front, back) {
  const open = product.category === 'Totes';
  const dopp = product.sku === '16';
  const depth = product.details.Depth ? dimensions(product.details.Depth)[0] : bagDepth[product.sku] ?? 2;
  const { profile, surface } = bagProfile(front, depth, open, dopp, product.sku==='106');
  const body = bagShell(root,profile,front.width,front.height,open,dopp,materials);
  const panels = [body];
  for (const [art, reverse] of [[front,false],[back,true]]) {
    for (const part of art.parts.slice(1)) {
      if (part.type === 'panel') {
        const mesh = plate(root,'Leather patch / flap',part,art.point,(x,y)=>surface(x,y)+.012,.085,materials.body,reverse,true);
        if (mesh) panels.push(mesh);
      }
      if (part.type === 'stitch') {
        const panelPart = art.parts.slice(1).find(p=>p.type==='panel');
        const panelShapes = panelPart && shapes(panelPart,art.point).map(s=>s.getPoints());
        // Only seams lying on a patch are lifted onto the patch face.
        const insidePanel = (x,y) => panelShapes?.some(points => {
          const span = outlineAt(points,y);
          return span && x >= span[0] && x <= span[1];
        });
        stitches(root,art,part,(x,y)=>surface(x,y)+(insidePanel(reverse ? -x : x,y) ? .112 : .006),reverse,materials.stitch);
      }
    }
  }
  const spec = { width:front.width, height:front.height, sku:product.sku, depth, surface, profile };
  if (open) {
    const mounts = front.rivets.map(p=>front.point(...p));
    const rivets = mounts.slice(0,2).map(p=>p.y);
    carryHandles(root,materials,{...spec,drop:11,spacing:Math.abs(mounts[0].x)*2,rivets});
  }
  if (front.features?.includes('shoulder')) shoulderStrap(root,materials,spec);
  if (front.features?.includes('zip')) zipper(root,materials,spec);
  if (dopp) doppHandle(root,materials,spec);
  return panels;
}

function leatherPlate(root, art, materials, thickness, z) {
  return plate(root, 'Leather body', art.parts[0],art.point,()=>z,thickness,[materials.body,materials.edge]);
}

function flatLayers(root, art, materials, start, reverse = false) {
  const layers = [];
  const panels = [];
  // Adjacent pockets share the same backing. Only overlapping pieces add depth.
  for (const part of art.parts.filter(p=>p.type==='panel')) {
    const outlines = shapes(part,art.point).map(shape=>shape.getPoints());
    const bounds = new Box2().setFromPoints(outlines.flat()).expandByScalar(-.025);
    let z = start;
    for (const layer of layers) if (bounds.intersectsBox(layer.bounds)) z=Math.max(z,layer.top-.012);
    const mesh=plate(root,'Leather pocket or flap',part,art.point,()=>z,.047,[materials.body,materials.edge],reverse);
    if (mesh) panels.push(mesh);
    layers.push({ bounds, outlines, top:z+.057 });
  }
  const layerAt = (x,y) => {
    let level = start+.006;
    const rayX = reverse ? -x : x;
    for (const layer of layers) {
      if (layer.outlines.some(outline=>{
        const span=outlineAt(outline,y);
        return span && rayX>=span[0] && rayX<=span[1];
      })) level = Math.max(level,layer.top);
    }
    return level;
  };
  for (const part of art.parts.slice(1)) {
    if (part.type==='stitch' || part.type==='detail') {
      stitches(root,art,part,layerAt,reverse,materials.stitch);
    }
    if (part.type==='metal') {
      const bounds = new Box2().setFromPoints(shapes(part,art.point).flatMap(s=>s.getPoints()));
      const {x,y} = bounds.getCenter(new Vector2());
      const kind = art.parts[0].mount ? (y>art.height/2 ? 'Socket' : 'Stud') : 'Magnetic closure';
      closure(root,materials,[x,y,layerAt(x,y)+.018],kind);
    }
  }
  return panels;
}

function makeRoot() {
  const group = new Group();
  group.scale.setScalar(inch);
  const root = new Group();
  group.add(root);
  return { group, root };
}

function projection(parent, art, surfaces, side = 'front') {
  const normal = side === 'back' ? new Vector3(0,0,-1) : side === 'end' ? new Vector3(1,0,0) : new Vector3(0,0,1);
  const map = (x,y) => {
    const p = art.point(x,y);
    if (side === 'back') return new Vector3(-p.x,p.y,0);
    if (side === 'end') return new Vector3(0,p.y,-p.x);
    return new Vector3(p.x,p.y,0);
  };
  return { parent, normal, map, surfaces, sx:art.sx, sy:art.sy };
}

export function createCatalogModel(product) {
  const materials = finishes();
  const views = Object.fromEntries(product.views.map(view => [view,drawing(product,view)]));
  const model = makeRoot();
  const groups = [model.group];
  const displays = new Map();
  const projections = new Map();
  const bags = ['Totes','Bags','Pouches'].includes(product.category);
  const keychain = Boolean(views.vertical);
  const coaster = product.sku === '13' || product.sku === '14';
  const front = views.front ?? views.vertical;
  const back = views.back;
  if (bags) {
    const panels = createBag(product,model.root,materials,front,back);
    for (const side of ['front','back','end']) {
      if (!views[side]) continue;
      displays.set(side,model.group);
      projections.set(side,projection(model.root,views[side],panels,side));
    }
  } else {
    const thickness = flatDepth[product.sku] ?? .18;
    if (product.sku==='02') front.parts[0].mount=[front.width/2-.48,front.height-.16];
    const body = leatherPlate(model.root,front,materials,thickness,-thickness/2);
    if (front.parts[0].mount) wristlet(model.root,materials,[...front.parts[0].mount,0]);
    const frontPanels = flatLayers(model.root,front,materials,thickness/2+.008);
    const side = keychain ? 'vertical' : 'front';
    displays.set(side,model.group);
    projections.set(side,projection(model.root,front,[body,...frontPanels]));
    if (back) {
      const backPanels = flatLayers(model.root,back,materials,thickness/2+.008,true);
      projections.set('back',projection(model.root,back,[body,...backPanels],'back'));
      displays.set('back',model.group);
    }
    if (keychain) {
      keyHardware(model.root,front,materials,thickness);
      displays.set('horizontal',model.group);
      const horizontal = projection(model.root,views.horizontal,[body]);
      const map = horizontal.map;
      horizontal.map = (x,y) => {
        const p = map(x,y);
        return new Vector3(p.y-front.width/2,front.height/2-p.x,0);
      };
      projections.set('horizontal',horizontal);
    }
    if (coaster) {
      model.root.rotation.x = -Math.PI/2;
      model.root.position.set(0,thickness/2,front.height/2);
    }
  }
  for (const side of ['interior','inside','outside']) {
    if (!views[side]) continue;
    const detail = makeRoot();
    const art = views[side];
    const thickness = side === 'interior' ? .10 : (flatDepth[product.sku] ?? .24) * .48;
    if (product.sku==='02') art.parts[0].mount=[art.width/2-.235,art.height/2];
    const backing = product.sku==='02' ? { ...materials,body:new MeshStandardMaterial({
      name:'Flesh Side',color:'#ab8055',roughness:.95,
    }) } : materials;
    const body = leatherPlate(detail.root,art,backing,thickness,-thickness/2);
    if (art.parts[0].mount) wristlet(detail.root,materials,[...art.parts[0].mount,0],true);
    const panels = flatLayers(detail.root,art,materials,thickness/2+.008);
    groups.push(detail.group);
    displays.set(side,detail.group);
    projections.set(side,projection(detail.root,art,[body,...panels]));
  }

  function display(view) {
    const group = displays.get(view);
    for (const candidate of groups) candidate.visible = candidate === group;
    if (keychain) {
      const horizontal = view === 'horizontal';
      model.root.rotation.z = horizontal ? Math.PI/2 : 0;
      model.root.position.set(horizontal ? front.height/2 : 0,horizontal ? front.width/2 : 0,0);
    }
    return group;
  }
  return { groups, materials, projections, display };
}
