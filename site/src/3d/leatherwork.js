import {
  BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  Group, InstancedMesh, Matrix4, Mesh, Path, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const Y = new Vector3(0,1,0);
const Z = new Vector3(0,0,1);
const point = xyz => new Vector3(...xyz);
const tau = 2 * Math.PI;

export function part(parent, name, geometry, material, at = [0,0,0]) {
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  mesh.position.set(...at);
  parent.add(mesh);
  return mesh;
}

function assembly(parent, name, at) {
  const group = new Group();
  group.name = name;
  group.position.set(...at);
  parent.add(group);
  return group;
}

function wire(parent, name, points, radius, material, closed = false) {
  const path = new CatmullRomCurve3(points.map(point),closed);
  return part(parent,name,new TubeGeometry(path, Math.max(24,points.length*(points.length>40 ? 2 : 5)), radius, 10, closed),material);
}

// Control points specify both the centerline and the local width direction.
// Projecting the latter onto the normal plane avoids a sudden twist at a turn.
function strapPath(controls) {
  const curve = new CatmullRomCurve3(controls.map(point));
  curve.arcLengthDivisions = Math.max(200,controls.length*48);
  const axes = controls.map(p => point(p.slice(3)));
  const length = curve.getLength();
  function frame(distance) {
    const t = curve.getUtoTmapping(Math.min(1,Math.max(0,distance/length)));
    const index = t * (axes.length-1);
    const start = Math.min(axes.length-2,Math.floor(index));
    const tangent = curve.getTangent(t);
    const across = axes[start].clone().lerp(axes[start+1],index-start);
    across.addScaledVector(tangent,-across.dot(tangent)).normalize();
    const normal = tangent.clone().cross(across);
    return { center:curve.getPoint(t), across, normal, tangent };
  }
  // Resolve tight folds around rings independently of long, straight runs.
  const distances = curve.getLengths(curve.arcLengthDivisions);
  const stations = [];
  for (let i=1;i<distances.length-1;i++) {
    if (i%6===0) stations.push(distances[i]);
  }
  return { length, frame, stations };
}

function bandGeometry(path, width, thickness, options) {
  const { roundStart=false, roundEnd=false, tile=9, offset=0, profile } = options;
  const bevel = Math.min(thickness*.32,.035);
  const samples = Math.max(12,Math.ceil(path.length*7));
  const stations = Array.from({length:samples+1},(_,i)=>i/samples*path.length);
  stations.push(...(path.stations ?? []));
  for (let i=1;i<=9;i++) {
    const inset=width*.49*(1-Math.cos(i/9*Math.PI/2));
    if (roundStart) stations.push(inset);
    if (roundEnd) stations.push(path.length-inset);
  }
  const ordered = stations.sort((a,b)=>a-b).filter((d,i)=>!i || d-stations[i-1]>.0001);
  const steps = ordered.length-1;
  const positions = [], normals = [], uv = [], indices = [];
  const stride = 12;
  for (let i=0; i<=steps; i++) {
    const distance = ordered[i];
    const { center, across, normal } = path.frame(distance);
    const endDistance = Math.min(roundStart ? distance : Infinity,roundEnd ? path.length-distance : Infinity);
    const radius = width*.49;
    const rounding = Math.max(0,radius-endDistance);
    const half = Math.max(bevel+.003, width/2-radius+Math.sqrt(radius**2-rounding**2));
    const halfWidth = half * (profile ? profile(distance) : 1);
    for (let j=0; j<stride; j++) {
      const corner = Math.floor(j/3);
      const angle = (corner+(j%3)/2)*Math.PI/2;
      const nx = Math.cos(angle), ny = Math.sin(angle);
      const x = (corner===0 || corner===3 ? 1 : -1)*(halfWidth-bevel)+nx*bevel;
      const y = (corner<2 ? 1 : -1)*(thickness/2-bevel)+ny*bevel;
      const v = center.clone().addScaledVector(across,x).addScaledVector(normal,y+offset);
      const n = across.clone().multiplyScalar(nx).addScaledVector(normal,ny);
      positions.push(v.x,v.y,v.z);
      normals.push(n.x,n.y,n.z);
      uv.push(.39+(x+y*.5)/tile,.19+distance/tile);
      if (i===steps) continue;
      const a = i*stride+j, b = i*stride+(j+1)%stride;
      indices.push(a,b,a+stride,b,b+stride,a+stride);
    }
  }
  for (let j=1; j<stride-1; j++) {
    const end = steps*stride;
    indices.push(0,j+1,j,end,end+j,end+j+1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new Float32BufferAttribute(normals,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  return geometry;
}

function band(parent, name, controls, width, thickness, material, options = {}) {
  const path = strapPath(controls);
  part(parent,name,bandGeometry(path,width,thickness,options),material);
  return path;
}

function cap(parent, at, normal, radius, material, name = 'Domed rivet') {
  const mesh = part(parent,name,new SphereGeometry(radius,20,10),material,at.toArray());
  mesh.scale.z = .36;
  mesh.quaternion.setFromUnitVectors(Z,normal);
}

function fasten(parent, path, distance, material, offset=.065) {
  const { center, normal } = path.frame(distance);
  const outside = normal.multiplyScalar(Math.sign(offset));
  cap(parent,center.addScaledVector(outside,Math.abs(offset)),outside,.181,material);
}

export function carryHandles(parent, materials, { height, drop, spacing, rivets, surface }) {
  const short = drop < 5;
  const half = spacing/2;
  const bottom = Math.min(...rivets)-.40;
  for (const side of [-1,1]) {
    const foot = sign => {
      const x = half*sign;
      const heights = [bottom,...rivets,height-.55,height].sort((a,b)=>a-b);
      return heights.map(y=>[x,y,side*(surface(x,y)+.063),-1,0,0]);
    };
    const rise = height+drop;
    const z = side*(surface(half,height)+.063);
    const top = side*(short ? .48 : .62);
    const arch = [
      [-half*.94,height+drop*.41,z*.81+top*.19,-.96,.14,side*.23],
      [-half*.70,height+drop*.81,top*1.15,-.61,.28,side*.77],
      [-half*.38,rise-drop*.041,top,-.22,.14,side*.98],
      [0,rise,top,0,0,side],
      [half*.38,rise-drop*.041,top,.22,.14,side*.98],
      [half*.70,height+drop*.81,top*1.15,.61,.28,side*.77],
      [half*.94,height+drop*.41,z*.81+top*.19,.96,.14,side*.23],
    ];
    const right = foot(1).reverse().map(([x,y,z])=>[x,y,z,1,0,0]);
    band(parent,side>0 ? 'Front carry handle' : 'Back carry handle',
      [...foot(-1),...arch,...right],.875,.129,materials.strap,{roundStart:true,roundEnd:true});
    for (const x of [-half,half]) for (const y of rivets) {
      const z = surface(x,y);
      const slope = (surface(x,y+.02)-surface(x,y-.02))/.04;
      const normal = new Vector3(0,-slope,side).normalize();
      cap(parent,new Vector3(x,y,side*(z+.128)),normal,.181,materials.hardware);
      if (!short) cap(parent,new Vector3(x,y,side*(z-.10)),normal.negate(),.14,materials.hardware,'Inside rivet back');
    }
  }
}

function dRing(parent, at, metal) {
  const ring = assembly(parent,'3/4 inch D-ring',at);
  const contour = [[-.31,0,0],[.31,0,0],[.445,-.055,0],[.49,-.21,0],[.47,-.47,0],
    [.33,-.64,0],[0,-.73,0],[-.33,-.64,0],[-.47,-.47,0],[-.49,-.21,0],[-.445,-.055,0]];
  wire(ring,'Forged dee',contour,.066,metal,true);
  return ring;
}

function shoulderAnchor(parent, materials, sign, { width,height,surface,sku }) {
  const deluxe = sku==='104';
  const x = sign*(width/2-(deluxe ? .98 : 1));
  const y = height-(deluxe ? .75 : 1.04);
  const bottom = y-(deluxe ? 2.38 : 1.3);
  const tabX = at => x-sign*(y-at)*(deluxe ? .12 : .045);
  const tabZ = at => -surface(tabX(at),at)-.044;
  const z = Math.min(tabZ(y)-.17,tabZ(y-.75)-.16);
  const tab = [
    [tabX(bottom),bottom,tabZ(bottom)],
    [tabX(bottom+.37),bottom+.37,tabZ(bottom+.37)],
    [tabX(y-.52),y-.52,tabZ(y-.52)],
    [x,y-.16,z+.13],[x,y+.06,z+.115],[x,y+.14,z],[x,y+.065,z-.115],
    [x,y-.16,z-.13],[tabX(y-.52),y-.52,tabZ(y-.52)-.10],
    [tabX(bottom+.37),bottom+.37,tabZ(bottom+.37)-.093],
    [tabX(bottom),bottom,tabZ(bottom)-.093],
  ].map(([tx,ty,tz])=>{
    const slope=(surface(tx-.035,ty)-surface(tx+.035,ty))/.07;
    return [tx,ty,tz,1,0,ty<y-.4 ? slope : 0];
  });
  band(parent,'Folded D-ring tab',tab,.75,.092,materials.strap,{roundStart:true,roundEnd:true});
  for (const at of deluxe ? [bottom+.39,bottom+1.61] : [bottom+.39]) {
    const tx=tabX(at);
    const normal=new Vector3(surface(tx-.5,at)-surface(tx+.5,at),surface(tx,at-.5)-surface(tx,at+.5),-1).normalize();
    cap(parent,new Vector3(tx,at,tabZ(at)-.14),normal,.181,materials.hardware);
  }
  const ring = dRing(parent,[x,y,z],materials.hardware);
  ring.rotation.x = .29;
  const toe = new Vector3(0,-.73,0).applyQuaternion(ring.quaternion).add(ring.position);
  const shoulderZ = Math.min(toe.z-.32,-surface(x,y-1.54)-.34);
  return [
    [x,toe.y-.93,shoulderZ+.12],[x,toe.y-.36,shoulderZ+.12],
    [x,toe.y-.04,toe.z+.135],[x,toe.y+.115,toe.z+.08],
    [x,toe.y+.13,toe.z-.07],[x,toe.y-.04,toe.z-.15],
    [x,toe.y-.39,shoulderZ],[x-.034,toe.y-.70,shoulderZ-.02],
    [x-.21,toe.y-1.12,shoulderZ-.07],
  ].map((p,i)=>[...p,1,i===8 ? -.49 : i===7 ? -.16 : 0,0]);
}

function satchelAnchor(parent, materials, sign, { width,height }) {
  const x = sign*(width/2+.045);
  const ys = [height-2.4,height-2.0,height-.71,height-.28];
  for (const y of ys.slice(1,3)) {
    cap(parent,new Vector3(x+sign*.067,y,0),new Vector3(sign,0,0),.181,materials.hardware);
  }
  return [...ys.map(y=>[x,y,0,0,0,1]),[x+sign*.24,height+.50,-.32,.25,.38,.92],
    [x+sign*.34,height+.87,-1.07,.67,.71,.27],
    [x+sign*.28,height+.69,-1.92,.96,.23,-.23],
    [x+sign*.18,height-.14,-2.38,1,0,0]];
}

function buckle(parent, materials, position, length, distance) {
  const group = assembly(parent,'Center-bar buckle and adjustment holes',position);
  const path = new Path();
  path.moveTo(-.56,-.53);
  path.lineTo(.56,-.53);
  path.absarc(.56,-.405,.125,-Math.PI/2,0,false);
  path.lineTo(.685,.405);
  path.absarc(.56,.405,.125,0,Math.PI/2,false);
  path.lineTo(-.56,.53);
  path.absarc(-.56,.405,.125,Math.PI/2,Math.PI,false);
  path.lineTo(-.685,-.405);
  path.absarc(-.56,-.405,.125,Math.PI,Math.PI*1.5,false);
  const contour = path.getPoints(5).slice(0,-1).map(p=>[p.x,p.y,.115]);
  wire(group,'Rounded buckle frame',contour,.061,materials.hardware,true);
  wire(group,'Center bar',[[0,-.53,.11],[0,-.41,-.15],[0,.41,-.15],[0,.53,.11]],.052,materials.hardware);
  wire(group,'Buckle tongue',[[0,0,-.15],[0,0,.09],[-.23,0,.145],[-.57,0,.146],[-.73,0,.178]],.037,materials.hardware);

  const strap = new Shape();
  strap.moveTo(-2.61,-.42);
  strap.lineTo(length-.4,-.42);
  strap.absarc(length-.4,0,.42,-Math.PI/2,Math.PI/2,false);
  strap.lineTo(-2.61,.42);
  strap.closePath();
  for (const x of [-2,-1,0,1,2,3,4]) {
    const hole = new Path();
    hole.absarc(x,0,.072,0,tau,true);
    strap.holes.push(hole);
  }
  const tip = new ExtrudeGeometry(strap,{depth:.09,bevelThickness:.014,bevelSize:.012,bevelSegments:2,curveSegments:12});
  tip.translate(0,0,-.045);
  const vertices = tip.attributes.position, uv = tip.attributes.uv;
  for (let i=0;i<vertices.count;i++) {
    uv.setXY(i,.39+(-vertices.getY(i)-vertices.getZ(i)*.5)/9,.19+(distance+vertices.getX(i)+2.61)/9);
  }
  part(group,'Punched strap end',mergeVertices(tip),materials.strap);
}

export function shoulderStrap(parent, materials, spec) {
  const { width, height, depth, sku } = spec;
  const satchel = sku==='106';
  const anchor = satchel ? satchelAnchor : shoulderAnchor;
  const left = anchor(parent,materials,-1,spec);
  const right = anchor(parent,materials,1,spec);
  const edge = -width/2;
  const back = -depth/2-.71;
  const x = edge+1.8;
  const y = .60;
  const z = depth/2+1.55;
  const longPath = [
    ...right,
    [width*.34,height*.45,back+.10,.87,-.49,0],
    [width*.12,height*.23,back-.22,.45,-.91,.05],
    [-width*.22,sku==='104' ? 1.03 : .78,back-.66,.12,-1,.04],
    [edge-.48,.52,back-.34,0,-1,.04],
    [edge-2.82,.48,-depth*.38,0,-1,.01],
    [edge-2.69,.48,z-1.14,0,-1,.06],
    [x-3.46,y-.026,z-.071,0,-1,0],
    [x-2.84,y,z,0,-1,0],
    [x-2.61,y,z,0,-1,0],
  ];
  const shortPath = [...left,
    [edge-.52,height*.48,left.at(-1)[2]+.10,.53,-.84,.12],
    [edge-1.57,height*.39,-.18,.41,-.87,-.29],
    [edge-1.44,height*.28,z*.44,.17,-.89,-.41],
    [edge-.51,1.34,z-.72,-.25,-.92,-.26],
    [x-1.15,.76,z-.32,-.19,-.98,-.07],
    [x-.55,y,z-.26,0,-1,0],[x-.05,y,z-.255,0,-1,0],
    [x+.11,y,z-.19,0,-1,0],[x+.05,y,z-.105,0,-1,0],[x-.85,y,z-.115,0,-1,0],
  ];
  const long = band(parent,'Long shoulder strap',longPath,.86,.113,materials.strap,{roundStart:true});
  const short = band(parent,'Short shoulder strap',shortPath,.86,.113,materials.strap,{roundStart:true,roundEnd:true});
  if (!satchel) {
    for (const [strap,fold] of [[long,right],[short,left]]) {
      fasten(parent,strap,strapPath(fold).length-.58,materials.hardware,-.064);
    }
  }
  fasten(parent,short,short.length-.31,materials.hardware,.065);
  buckle(parent,materials,[x,y,z],Math.min(6,width*.52),long.length);
  if (sku==='104') {
    const start = long.length*.335;
    const pad = { length:9.75,frame:d=>long.frame(start+d) };
    part(parent,'Tapered shoulder pad',bandGeometry(pad,1.75,.112,{
      offset:.108,profile:d=>.62+.38*Math.min(1,d/2.7,(9.75-d)/2.7),
    }),materials.strap);
  }
}

// The tape, teeth, slider and stops all use the same arc-length coordinates.
// Local X follows the chain, Y points out of the bag and Z spans the tape.
function zipperFrame(path, distance) {
  const { center,tangent,normal,across } = path.frame(distance);
  return new Matrix4().makeBasis(tangent,normal.negate(),across).setPosition(center);
}

function zipperSlider(parent, materials, path, at, sku) {
  const slider = assembly(parent,'No. 5 bell-pull slider',[0,0,0]);
  slider.applyMatrix4(zipperFrame(path,at));
  const metal = materials.hardware;
  const shoe = new Shape();
  shoe.moveTo(-.20,-.10);
  shoe.lineTo(.08,-.145);
  shoe.bezierCurveTo(.255,-.15,.255,.15,.08,.145);
  shoe.lineTo(-.20,.10);
  shoe.closePath();
  const casting = new ExtrudeGeometry(shoe,{depth:.07,bevelThickness:.018,bevelSize:.018,bevelSegments:3});
  casting.rotateX(-Math.PI/2);
  part(slider,'Slider body',casting,metal,[0,.064,0]);
  wire(slider,'Pull bridge',[[-.13,.13,0],[-.10,.231,0],[.06,.231,0],[.13,.135,0]],.038,metal);
  const handle = assembly(slider,'Hinged bell tab',[.014,.19,0]);
  handle.rotation.z = sku==='16' ? .03 : .14;
  handle.rotation.y = sku==='16' ? 0 : -.18;
  const bell = new Shape();
  bell.moveTo(-.058,-.092);
  bell.bezierCurveTo(.18,-.091,.32,-.178,.521,-.172);
  bell.bezierCurveTo(.67,-.16,.67,.16,.521,.172);
  bell.bezierCurveTo(.32,.178,.18,.091,-.058,.092);
  bell.closePath();
  for (const [x,r] of [[.025,.060],[.453,.105]]) {
    const slot = new Path();
    slot.absarc(x,0,r,0,tau,true);
    bell.holes.push(slot);
  }
  const tab = new ExtrudeGeometry(bell,{depth:.028,bevelThickness:.008,bevelSize:.008,bevelSegments:2});
  tab.rotateX(-Math.PI/2);
  part(handle,'Slotted bell pull',tab,metal,[0,-.014,0]);
  const tail = sku==='16' ? [[1.06,-.026,0],[1.66,.055,0],[2.46,.016,0],[2.89,-.09,0]]
    : ['09','10','11','105','107','108'].includes(sku)
      ? [[1.04,-.14,0],[1.48,-.36,.055],[1.99,-.64,.085],[2.47,-.79,.15]]
      : [[.91,-.20,.02],[1.10,-.56,.065],[1.21,-1.26,.085],[1.23,-1.79,.17]];
  const pull = [[.92,-.023,0],[.62,.111,0],[.467,.065,0],[.45,-.044,0],[.547,-.11,0],
    [.695,-.102,0],...tail].map(p=>[...p,0,0,1]);
  band(handle,'Knotted leather zip pull',pull,.37,.072,materials.body,{
    roundStart:true,roundEnd:true,profile:d=>.42+.58*Math.min(1,Math.abs(d-.51)*2.7),
  });
}

export function zipper(parent, materials, {sku,width,height,profile}) {
  const dopp = sku==='16';
  const span = width-(sku==='104' ? .28 : .46);
  const y = height+.012;
  let route = [[-span/2,y],[-span*.32,y],[0,y],[span*.32,y],[span/2,y]];
  if (dopp) {
    const end = profile.filter(p=>p.y>height*.565 && p.y<height-.09).reverse();
    const bend = side=>end.map(p=>[p.center+side*(p.halfWidth+.014),p.y]);
    route = [...bend(-1).reverse(),[-width/2+.29,y],[0,y],[width/2-.29,y],...bend(1)];
  }
  const tape = band(parent,'Woven zipper tape',route.map(([x,y])=>[x,y,0,0,0,1]),
    sku==='104' ? .49 : .42,.055,materials.zipper,{tile:.21});
  const sliderAt = tape.length-(dopp ? .38 : .29);
  const tooth = new Shape();
  tooth.moveTo(-.049,.087);
  tooth.lineTo(.049,.087);
  tooth.lineTo(.042,.038);
  tooth.lineTo(.019,.024);
  tooth.lineTo(.020,-.007);
  tooth.quadraticCurveTo(0,-.028,-.020,-.007);
  tooth.lineTo(-.019,.024);
  tooth.lineTo(-.042,.038);
  tooth.closePath();
  const blank = new ExtrudeGeometry(tooth,{depth:.038,bevelSize:.005,bevelThickness:.006,bevelSegments:1,curveSegments:3});
  blank.rotateX(-Math.PI/2).translate(0,.026,0);
  const link = mergeVertices(blank);
  const pitch = .064;
  const teeth = new InstancedMesh(link,materials.hardware,Math.ceil((sliderAt-.226)/pitch));
  teeth.name = 'Interlocking zipper teeth';
  const reverse = new Matrix4().makeRotationY(Math.PI);
  for (let i=0;i<teeth.count;i++) {
    const frame = zipperFrame(tape,.106+i*pitch);
    teeth.setMatrixAt(i,i%2 ? frame.multiply(reverse) : frame);
  }
  parent.add(teeth);
  for (const distance of [.045,tape.length-.056]) {
    const stop = new RoundedBoxGeometry(.092,.064,.192,1,.018);
    part(parent,'Zipper stop',stop.translate(0,.048,0).applyMatrix4(zipperFrame(tape,distance)),materials.hardware);
  }
  for (const side of [-1,1]) {
    const piping = Array.from({length:Math.ceil(tape.length*6)+1},(_,i)=>{
      const frame = zipperFrame(tape,i/Math.ceil(tape.length*6)*tape.length);
      return new Vector3(0,.032,side*.11).applyMatrix4(frame).toArray();
    });
    wire(parent,'Tape binding',piping,.014,materials.zipper);
  }
  zipperSlider(parent,materials,tape,sliderAt,sku);
}

export function doppHandle(parent, materials, {height,profile}) {
  const middle = profile[Math.floor(profile.length/2)];
  const x = middle.center+middle.halfWidth;
  const z = middle.halfDepth;
  const curve = [[-.60,-.76],[-.11,-.76],[.37,-.667],[.75,-.37],[.84,0],
    [.75,.37],[.37,.667],[-.11,.76],[-.60,.76]];
  band(parent,'End carry handle',curve.map(([dx,t])=>[x+dx,height*.5,t*z,0,1,0]),.75,.124,materials.strap);
  const end = middle.center-middle.halfWidth;
  band(parent,'Folded end tab',[[end+.10,0],[end-.4,-.04],[end-.6,.06],[end-.46,.19],[end+.12,.20]]
    .map(([x,dy])=>[x,height*.5+dy,0,0,0,1]),1,.093,materials.strap);
}

function eyelet(parent, metal, thickness, bore) {
  const rim = bore+.041;
  for (const side of [-1,1]) {
    part(parent,'Rolled eyelet lip',new TorusGeometry(rim,.036,12,36),metal,[0,0,side*(thickness/2+.016)]);
  }
  const liner = new CylinderGeometry(bore,bore,thickness+.032,36,1,true).rotateX(Math.PI/2);
  // The bore is viewed from its inner wall.
  const index = liner.index;
  for (let i=0;i<index.count;i+=3) {
    const a=index.getX(i);
    index.setX(i,index.getX(i+1));
    index.setX(i+1,a);
  }
  liner.computeVertexNormals();
  part(parent,'Eyelet barrel',liner,metal);
}

function splitRing(parent, metal, radius, angle) {
  const turns = 1.92;
  const coil = [];
  for (let i=0;i<=96;i++) {
    const t = i/96;
    const a = (t-.5)*turns*tau+Math.PI;
    const x = radius*Math.sin(a);
    const z = (t-.5)*.133;
    coil.push([x*Math.cos(angle)+z*Math.sin(angle),radius*(1-Math.cos(a)),z*Math.cos(angle)-x*Math.sin(angle)]);
  }
  wire(parent,'Split ring · two turns',coil,.033,metal);
}

export function keyHardware(parent, art, materials, thickness) {
  const metal = materials.hardware;
  const group = assembly(parent,'Keychain hardware',[0,art.height-.259,0]);
  eyelet(group,metal,thickness,.091);
  if (art.features.includes('split')) {
    splitRing(group,metal,.53,1.12);
    return;
  }
  const controls = [[0,0,0],[-.038,.085,.22],[-.26,.58,.37],[-.45,1.23,.44],
    [-.36,1.83,.32],[.05,2.21,.13],[.49,2.13,-.19],[.68,1.6,-.35],
    [.52,.99,-.30],[.14,.39,-.26],[.024,.073,-.20]];
  const path = new CatmullRomCurve3(controls.map(point),true);
  const scale = 6/path.getLength();
  for (const p of path.points) p.multiplyScalar(scale);
  path.updateArcLengths();
  const count=Math.round(6/.133);
  const bead = new SphereGeometry(.047,12,8);
  const beads = [];
  const clasp = 10;
  for (let i=0;i<count;i++) {
    if (Math.abs(i-clasp)<=1) continue;
    const p = path.getPointAt(i/count);
    beads.push(bead.clone().translate(p.x,p.y,p.z));
  }
  part(group,'No. 3 ball chain',mergeGeometries(beads),metal);
  part(group,'Chain links',new TubeGeometry(path,count*4,.013,6,true),metal);
  const join = assembly(group,'Ball chain connector',path.getPointAt(clasp/count).toArray());
  join.quaternion.setFromUnitVectors(Y,path.getTangentAt(clasp/count));
  part(join,'Coupling',new CapsuleGeometry(.063,.266,6,14),metal);
  for (const offset of [-.104,.104]) {
    part(join,'Coupling rim',new TorusGeometry(.062,.009,8,20).rotateX(Math.PI/2),metal,[0,offset,0]);
  }
}

export function wristlet(parent, materials, mount, open=false) {
  const ring = assembly(parent,'Wristlet mount',mount);
  if (open) ring.rotation.z=-Math.PI/2;
  splitRing(ring,materials.hardware,.35,1.10);
  const strap = assembly(ring,'Folded wrist strap',[0,.70,0]);
  // Fold across the tangent of the ring, leaving room under its curved crown.
  strap.rotation.y=1.10-Math.PI/2;
  const controls = [
    [-.96,.062,0],[-.52,-.010,0],[-.22,-.134,0],[-.016,-.174,0],
    [.102,-.108,0],[.128,.022,0],[.046,.111,0],[-.21,.102,0],
    [-.54,.084,0],[-.91,.132,.04],[-2.52,.48,.73],[-4.98,1.31,2.13],
    [-5.86,1.91,2.67],[-5.99,2.30,2.72],[-5.56,2.53,2.42],
    [-4.44,2.31,1.83],[-2.31,1.06,.55],[-1.01,.31,.015],
    [-.54,.169,0],[-.23,.165,0],
  ];
  const path = band(strap,'Wrist loop',controls.map(([x,y,z],i)=>[x,y,z,0,i>9 && i<17 ? .17 : 0,1]),
    .50,.082,materials.strap,{roundStart:true,roundEnd:true});
  fasten(strap,path,path.length-.32,materials.hardware,-.044);
}

export function closure(parent, materials, at, kind) {
  const base = assembly(parent,kind,at);
  const metal = materials.hardware;
  const magnet = kind==='Magnetic closure';
  const radius = magnet ? .236 : .258;
  part(base,'Snap flange',new CylinderGeometry(radius,radius,.046,32).rotateX(Math.PI/2),metal);
  part(base,'Rolled rim',new TorusGeometry(radius-.032,.031,10,36),metal,[0,0,.024]);
  if (kind==='Socket') {
    part(base,'Snap recess',new CylinderGeometry(.136,.136,.02,32).rotateX(Math.PI/2),materials.edge,[0,0,.025]);
    part(base,'Socket lip',new TorusGeometry(.13,.024,10,36),metal,[0,0,.052]);
  } else {
    part(base,'Stud',new CylinderGeometry(.108,.084,.08,28).rotateX(Math.PI/2),metal,[0,0,.063]);
    cap(base,new Vector3(0,0,.098),Z,.11,metal,'Stud crown');
  }
}
