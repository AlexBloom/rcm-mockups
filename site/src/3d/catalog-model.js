import {
  BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Group,
  ExtrudeGeometry, Matrix4, Mesh, MeshStandardMaterial, Path, Quaternion, Shape, SphereGeometry,
  TorusGeometry, Vector2, Vector3,
} from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';

const inch = .0254;
const bodyTile = 17.5;
const strapTile = 9;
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
  return { ...art, width, height, sx, sy, point,
    parts: art.layers.map(([type], i) => ({ type, path: paths[i] })),
  };
}

function shapes(part, map) {
  return part.path.toShapes().map(source => {
    const outline = source.extractPoints(18);
    const transform = points => points.map(p => map(p.x, p.y));
    const shape = new Shape(transform(outline.shape));
    shape.holes = outline.holes.map(hole => new Path(transform(hole)));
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

function leatherUV(geometry, tile) {
  const points = geometry.attributes.position;
  const normals = geometry.attributes.normal;
  const uv = [];
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
    if (Math.abs(normals.getZ(i)) > .5) uv.push(.42 + x / tile, .24 + y / tile);
    else if (Math.abs(normals.getX(i)) > Math.abs(normals.getY(i))) uv.push(.42 + z / tile, .24 + y / tile);
    else uv.push(.42 + x / tile, .24 + z / tile);
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
}

function plate(parent, name, part, map, surface, thickness, material, reverse = false, curved = false) {
  const outlines = shapes(part, map);
  if (!outlines.length) return null;
  const bevel = Math.min(.015, thickness * .22);
  let geometry = new ExtrudeGeometry(outlines, { depth: thickness, bevelEnabled: true,
    bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 12, steps: 1 });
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
  leatherUV(geometry, part.type === 'strap' ? strapTile : bodyTile);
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

function bagShell(parent, profile, width, depth, height, open, materials) {
  const positions = [], uv = [], indices = [];
  const sides = 72;
  const averageTile = (width + depth) / 1.12;
  const ringSize = sides + 1;
  const roundness = .48;
  const makeShell = (inner = false) => {
    const offset = positions.length / 3;
    for (const { y, center, halfWidth, halfDepth } of profile) {
      const inset = inner ? .10 : 0;
      const ring = [];
      let distance = 0;
      for (let i = 0; i <= sides; i++) {
        const angle = i / sides * Math.PI * 2 - Math.PI / 2;
        const x = center + Math.max(.015, halfWidth - inset) * signedPow(Math.sin(angle), roundness);
        const z = Math.max(.015, halfDepth - inset) * signedPow(Math.cos(angle), roundness);
        const previous = ring.at(-1);
        if (previous) distance += Math.hypot(x - previous.x, z - previous.z);
        ring.push({ x, z, distance });
      }
      for (const point of ring) {
        positions.push(point.x, inner ? Math.max(.12, y) : y, point.z);
        uv.push(.08 + 2 * point.distance / distance, .13 + y / averageTile);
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
  const exterior = add(parent, 'Soft leather body and gussets', geometryFrom(positions, indices, uv), materials.body);
  if (open) {
    const before = indices.length;
    const inner = makeShell(true);
    cap(inner, false, .12);
    for (let i = 0; i < sides; i++) {
      const a = top + i, b = inner + top + i;
      indices.push(a,b,a+1,b,b+1,a+1);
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

function bagProfile(art, depth, open, dopp) {
  const points = shapes(art.parts[0], art.point)[0].getPoints(20);
  const h = art.height;
  const rows = Array.from({ length: 45 }, (_, i) => h * i / 44);
  const profile = rows.map(y => {
    const [left, right] = outlineAt(points, clamp(y, .002, h - .002)) ?? [-art.width / 2, art.width / 2];
    const t = y / h;
    const width = (right - left) / 2;
    const base = dopp ? 1-.08*(2*t-1)**6 : .82 + .18 * Math.sin(Math.PI * t);
    const closure = clamp((1-t)/.52,0,1);
    const taper=closure*closure*(3-2*closure);
    const top = open ? .72+.28*taper : dopp ? 1 : .12+.88*taper;
    const halfDepth = Math.max(.055, depth / 2 * base * top * Math.min(1, width / (art.width * .2)));
    return { y, center: (right + left) / 2, halfWidth: Math.max(.015, width), halfDepth };
  });
  const surface = (x, y) => {
    const row = clamp(y / h, 0, 1) * (profile.length - 1);
    const a = profile[Math.floor(row)], b = profile[Math.ceil(row)];
    const t = row % 1;
    const interpolate = key => a[key] * (1 - t) + b[key] * t;
    const ratio = clamp(Math.abs(x - interpolate('center')) / interpolate('halfWidth'), 0, .9999);
    return interpolate('halfDepth') * (1 - ratio ** (2 / .48)) ** (.48 / 2);
  };
  return { profile, surface };
}

// A real, thin leather ribbon with UV distances measured along its curve.
function ribbon(points, width, thickness, tile = strapTile, acrossAxis = new Vector3(0,0,1)) {
  const center = new CatmullRomCurve3(points);
  const steps = Math.max(24, Math.ceil(center.getLength() * 5));
  const length = center.getLength();
  const section = [[-.5,-.5,0],[.5,-.5,width],[.5,.5,width+thickness],
    [-.5,.5,2*width+thickness],[-.5,-.5,2*(width+thickness)]];
  const positions = [], uv = [], indices = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = center.getPointAt(t), tangent = center.getTangentAt(t);
    const across = acrossAxis.clone().cross(tangent).normalize();
    const normal = tangent.clone().cross(across).normalize();
    for (const [lateral, offset, distance] of section) {
      const q = p.clone().addScaledVector(across,lateral*width).addScaledVector(normal,offset*thickness);
      positions.push(q.x,q.y,q.z);
      uv.push(.37+distance/tile,.22+t*length/tile);
    }
    if (i < steps) for (let j = 0; j < 4; j++) {
      const a = i * 5 + j, b = a + 1;
      indices.push(a,b,a+5,b,b+5,a+5);
    }
  }
  indices.push(0,3,2,0,2,1);
  const end = steps * 5;
  indices.push(end,end+1,end+2,end,end+2,end+3);
  return geometryFrom(positions,indices,uv);
}

function stitches(parent, art, part, surface, reverse, material) {
  const side = reverse ? -1 : 1;
  const segments = [];
  const thickness = Math.max(.011, Math.min(.021, art.width / 650));
  const dash = new RoundedBoxGeometry(.08, thickness, thickness, 1, thickness * .4);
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

function zipper(parent, art, materials, dopp = false) {
  const w = art.width, h = art.height;
  const span = w - .46, tapeWidth = .42;
  add(parent, 'Zipper tape', new RoundedBoxGeometry(span,.065,tapeWidth,1,.022), materials.zipper,new Vector3(0,h+.015,0));
  const tooth = new RoundedBoxGeometry(.073,.055,.115,1,.013);
  const number = Math.max(1,Math.floor(span/.139));
  const teeth = Array.from({ length: number }, (_, i) => tooth.clone().translate(
    -span/2 + (i+.5)*span/number,h+.071,i%2 ? -.016 : .016));
  add(parent,'Rounded staggered zipper teeth',mergeGeometries(teeth),materials.hardware);
  const [x] = art.slider ? art.point(...art.slider).toArray() : [w*.4];
  const slideX = clamp(x,-w*.45,w*.45);
  add(parent,'Zipper slider',new RoundedBoxGeometry(.38,.11,.28,1,.035),materials.hardware,new Vector3(slideX,h+.13,0));
  const pull = [[slideX,h+.18,0],[slideX+.20,h+.27,.12],[slideX+.46,h+.11,.21],[slideX+.60,h-.31,.27]]
    .map(p => new Vector3(...p));
  add(parent,'Leather zipper pull',ribbon(pull,.23,.075,bodyTile),materials.body);
  if (dopp) {
    add(parent,'End zipper tape',new RoundedBoxGeometry(.09,h*.43,.42,1,.026),materials.zipper,new Vector3(w/2-.05,h*.78,0));
    const endTeeth = Array.from({ length: Math.floor(h*.43/.139) }, (_, i) =>
      tooth.clone().rotateZ(Math.PI/2).translate(w/2,h*.98-i*.139,i%2 ? -.016 : .016));
    if (endTeeth.length) add(parent,'End zipper teeth',mergeGeometries(endTeeth),materials.hardware);
  }
}

function shoulder(parent, art, surface, materials, depth) {
  const { width:w,height:h } = art;
  const x = w*.44, y = h*.84;
  const back = -surface(x,y) - .14;
  const path = [
    [-x,y,back],[-w*.53,h*.62,-depth*.42],[-w*.49,h*.28,-depth*.63],
    [-w*.31,.30,-depth*.63],[w*.04,.18,-depth*.67],[w*.40,.35,-depth*.59],
    [w*.57,h*.35,-depth*.32],[w*.59,h*.64,-depth*.26],[x,y,back],
  ].map(p => new Vector3(...p));
  add(parent,'Continuous shoulder strap',ribbon(path,.70,.11),materials.strap);
  add(parent,'Shoulder strap adjuster',new TorusGeometry(.32,.036,8,18),materials.hardware,
    new Vector3(w*.51,h*.30,-depth*.35)).scale.set(.8,1.28,1);
}

function createBag(product, root, materials, front, back) {
  const open = product.category === 'Totes';
  const dopp = product.sku === '16';
  const depth = product.details.Depth ? dimensions(product.details.Depth)[0] : bagDepth[product.sku] ?? 2;
  const { profile, surface } = bagProfile(front, depth, open, dopp);
  const body = bagShell(root,profile,front.width,depth,front.height,open,materials);
  const panels = [body];
  for (const [art, reverse] of [[front,false],[back,true]]) {
    for (const part of art.parts.slice(1)) {
      if (part.type === 'panel') {
        const mesh = plate(root,'Leather patch / flap',part,art.point,(x,y)=>surface(x,y)+.042,.085,materials.body,reverse,true);
        if (mesh) panels.push(mesh);
      }
      if (part.type === 'strap' && !dopp) {
        const base = (x,y) => {
          const h = front.height;
          return surface(x,Math.min(y,h)) + .075 + Math.max(0,y-h) * .015;
        };
        plate(root,'Leather carry handle / mounting tab',part,art.point,base,.12,materials.strap,reverse,true);
      }
      if (part.type === 'ring' || part.type === 'metal') {
        plate(root,'Metal attachment',part,art.point,(x,y)=>surface(x,y)+.14,.075,materials.hardware,reverse);
      }
      if (part.type === 'stitch') {
        const panelPart = art.parts.slice(1).find(p=>p.type==='panel');
        const panelShapes = panelPart && shapes(panelPart,art.point).map(s=>s.getPoints());
        // Only seams lying on a patch are lifted onto the patch face.
        const insidePanel = (x,y) => panelShapes?.some(points => {
          const span = outlineAt(points,y);
          return span && x >= span[0] && x <= span[1];
        });
        stitches(root,art,part,(x,y)=>surface(x,y)+(insidePanel(reverse ? -x : x,y) ? .15 : .014),reverse,materials.stitch);
      }
    }
    for (const [x,y] of art.rivets ?? []) {
      const p = art.point(x,y);
      const side = reverse ? -1 : 1;
      const rivet = add(root,'Handle rivet',new SphereGeometry(.095,12,8),materials.hardware,
        new Vector3(p.x*side,p.y,side*(surface(p.x*side,p.y)+.205)));
      rivet.scale.z = .45;
    }
  }
  if (front.features?.includes('shoulder')) {
    shoulder(root,front,surface,materials,depth);
    if (product.sku === '106') for (const sign of [-1,1]) {
      add(root,'Shoulder attachment ring',new TorusGeometry(.27,.058,8,22),materials.hardware,
        new Vector3(sign*front.width*.44,front.height*.84,-surface(sign*front.width*.44,front.height*.84)-.10));
    }
  }
  if (front.features?.includes('zip')) zipper(root,front,materials,dopp);
  if (dopp) {
    const w=front.width, h=front.height;
    const section=profile[Math.round((profile.length-1)/2)];
    const z=section.halfDepth*.82;
    const x=section.center+section.halfWidth*(1-.82**(2/.48))**(.48/2);
    const points = [[x+.01,h*.5,-z],[w*.52,h*.5,-z*.55],[w*.55,h*.5,0],
      [w*.52,h*.5,z*.55],[x+.01,h*.5,z]].map(p=>new Vector3(...p));
    const handle = ribbon(points,.72,.13,strapTile,new Vector3(1,0,0));
    // The end handle lies across the depth of the bag.
    add(root,'End carry handle',handle,materials.strap);
  }
  return panels;
}

function leatherPlate(root, art, materials, thickness, z) {
  return plate(root, 'Leather body', art.parts[0],art.point,()=>z,thickness,[materials.body,materials.edge]);
}

function flatLayers(root, art, materials, start, reverse = false, includePull = true) {
  const panels = [];
  const panelOutlines = art.parts.filter(p=>p.type==='panel').map(part =>
    shapes(part,art.point).map(outline => outline.getPoints()));
  let depth = start;
  for (const part of art.parts.slice(1)) {
    if (part.type === 'panel') {
      const mesh = plate(root,'Leather pocket or flap',part,art.point,()=>depth,.047,[materials.body,materials.edge],reverse);
      if (mesh) panels.push(mesh);
      depth += .057;
    }
    if (part.type === 'strap' || includePull && part.type === 'pull') {
      plate(root,'Leather pull / tab',part,art.point,()=>start-.025,.085,
        part.type === 'strap' ? materials.strap : materials.body,reverse);
    }
    if (part.type === 'metal' || includePull && part.type === 'ring') {
      plate(root,'Hardware',part,art.point,()=>depth,.055,materials.hardware,reverse);
    }
    if (part.type === 'stitch' || part.type === 'detail') {
      // Trace at the height of the leather layer beneath each stitch.
      const last = depth;
      const layerAt = (x,y) => {
        const sign = reverse ? -1 : 1;
        const rayX = sign*x;
        let level = start+.009;
        for (const [index,outlines] of panelOutlines.entries()) {
          if (outlines.some(outline=>{
            const span=outlineAt(outline,y);
            return span && rayX>=span[0] && rayX<=span[1];
          })) level = start+(index+1)*.057+.007;
        }
        return Math.min(last+.007,level);
      };
      stitches(root,art,part,layerAt,reverse,materials.stitch);
    }
  }
  return panels;
}

function keyHardware(root, art, materials) {
  const point = art.point((art.bounds[0]+art.bounds[2])/2,art.bounds[1]+19.5);
  const radius = art.features.includes('split') ? .35 : .31;
  const center = new Vector3(point.x,point.y+radius*.84,.035);
  if (art.features.includes('split')) {
    const ring = add(root,'Split key ring',new TorusGeometry(radius,.041,10,36),materials.hardware,center);
    ring.rotation.set(.35,.25,-.12);
    add(root,'Split ring second turn',new TorusGeometry(radius,.033,9,36,Math.PI*1.76),materials.hardware,
      center.clone().add(new Vector3(0,0,.062))).rotation.copy(ring.rotation);
  } else {
    const beads = [];
    for (let i=0;i<25;i++) {
      const a=i/25*Math.PI*2;
      beads.push(new SphereGeometry(.044,10,8).translate(center.x+Math.cos(a)*radius*.82,
        center.y+Math.sin(a)*radius*1.25,center.z+Math.cos(a)*.11));
    }
    add(root,'Ball chain',mergeGeometries(beads),materials.hardware);
    add(root,'Chain clasp',new RoundedBoxGeometry(.10,.20,.10,1,.033),materials.hardware,
      center.clone().add(new Vector3(radius*.74,0,.09))).rotation.z = -.32;
  }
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
    const body = leatherPlate(model.root,front,materials,thickness,-thickness/2);
    const frontPanels = flatLayers(model.root,front,materials,thickness/2+.008);
    const side = keychain ? 'vertical' : 'front';
    displays.set(side,model.group);
    projections.set(side,projection(model.root,front,[body,...frontPanels]));
    if (back) {
      const backPanels = flatLayers(model.root,back,materials,thickness/2+.008,true,false);
      projections.set('back',projection(model.root,back,[body,...backPanels],'back'));
      displays.set('back',model.group);
    }
    if (keychain) {
      keyHardware(model.root,front,materials);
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
    const body = leatherPlate(detail.root,art,materials,thickness,-thickness/2);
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
