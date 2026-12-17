import { writeFile } from 'node:fs/promises';
import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute,
  Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// The exporter reads its binary blob through FileReader in browsers.
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(result => {
      this.result = result;
      this.onloadend?.();
    }).catch(error => this.onerror?.(error));
  }
};

const inches = 0.0254;
const tote = new Group();
tote.name = 'RCM 104 Deluxe Tote';
tote.scale.setScalar(inches);
tote.userData = {
  sku: '104', units: 'meters',
  bodyWidthInches: 14, zipperWidthInches: 17, heightInches: 11.5, depthInches: 4.5,
  pocketInches: [10, 6], handleDropInches: 3.5,
};

const finishes = {
  'Body Leather': new MeshStandardMaterial({ color: '#5c3720', roughness: .68 }),
  'Strap Leather': new MeshStandardMaterial({ color: '#262321', roughness: .74 }),
  Hardware: new MeshStandardMaterial({ color: '#c39952', metalness: .82, roughness: .31 }),
  'Zipper Tape': new MeshStandardMaterial({ color: '#2a2826', roughness: .94 }),
  Thread: new MeshStandardMaterial({ color: '#30251b', roughness: 1 }),
};
for (const [name, material] of Object.entries(finishes)) material.name = name;

function add(name, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geometry, finishes[material]);
  mesh.name = name;
  mesh.position.set(x, y, z);
  tote.add(mesh);
  return mesh;
}

// Assembled profiles from the catalog dimensions. The taper and soft curves
// between these points describe the closed bag, independent of cut patterns.
const profile = [
  // Height, half width, half depth, roundness
  [0,6.58,1.92,.49], [.16,6.86,2.14,.43], [.40,7,2.25,.37],
  [2.1,7.15,2.19,.36], [4.4,7.48,1.98,.34], [7.1,7.89,1.60,.36],
  [9.55,8.23,1.04,.43], [11.18,8.46,.46,.62], [11.5,8.5,.25,.78],
];
const sides = 72;
const signedPow = (number, power) => Math.sign(number) * Math.abs(number) ** power;

function panelSurface() {
  const positions = [], uv = [], indices = [];
  for (const [height, halfWidth, halfDepth, roundness] of profile) {
    for (let step = 0; step <= sides; step++) {
      const angle = (step / sides) * Math.PI * 2 - Math.PI / 2;
      const x = halfWidth * signedPow(Math.sin(angle), roundness);
      const z = halfDepth * signedPow(Math.cos(angle), roundness);
      positions.push(x, height, z);
      uv.push(step / sides, height / 11.5);
    }
  }
  for (let ring = 0; ring < profile.length - 1; ring++) {
    for (let step = 0; step < sides; step++) {
      const a = ring * (sides + 1) + step;
      const b = a + sides + 1;
      indices.push(a,a+1,b,b,a+1,b+1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function basePanel() {
  const [y, halfWidth, halfDepth, roundness] = profile[0];
  const positions = [0,y,0], uvs = [.5,.5], indices = [];
  for (let step = 0; step < sides; step++) {
    const angle = step / sides * Math.PI * 2 - Math.PI / 2;
    const x = signedPow(Math.sin(angle), roundness);
    const z = signedPow(Math.cos(angle), roundness);
    positions.push(x * halfWidth, y, z * halfDepth);
    uvs.push(.5 + x / 2, .5 + z / 2);
    indices.push(0,(step + 1) % sides + 1,step + 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

add('Tapered body and gussets', panelSurface(), 'Body Leather');
add('Base panel', basePanel(), 'Body Leather');
add('Top zipper tape', new BoxGeometry(16.72,.08,.49), 'Zipper Tape', 0,11.49,0);

function depthAt(y) {
  const index = profile.findIndex(entry => entry[0] > y);
  if (index < 1) return profile.at(-1)[2];
  const [y0, , z0] = profile[index - 1];
  const [y1, , z1] = profile[index];
  return z0 + (z1 - z0) * (y - y0) / (y1 - y0);
}

function pocket(width, height, lower, radius, uplift) {
  const points = [];
  const top = lower + height;
  points.push([-width/2,top], [-width/2,lower+radius]);
  for (let i = 1; i <= 8; i++) {
    const angle = Math.PI + (i/8)*Math.PI/2;
    points.push([-width/2 + radius + Math.cos(angle)*radius, lower+radius + Math.sin(angle)*radius]);
  }
  for (let i = 0; i <= 8; i++) {
    const angle = -Math.PI/2 + (i/8)*Math.PI/2;
    points.push([width/2 - radius + Math.cos(angle)*radius, lower+radius + Math.sin(angle)*radius]);
  }
  points.push([width/2,top]);
  const positions = [0, lower+height/2, depthAt(lower+height/2)+uplift];
  const uvs = [.5,.5], indices = [];
  points.forEach(([x,y], index) => {
    positions.push(x,y,depthAt(y)+uplift);
    uvs.push(x/width+.5,(y-lower)/height);
    indices.push(0,index+1,(index+1)%points.length+1);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, points };
}

const externalPocket = pocket(10,6,2.15,.94,.105);
add('Front patch pocket 10 by 6 inches', externalPocket.geometry, 'Body Leather');
const pocketEdge = externalPocket.points.map(([x,y]) => new Vector3(x,y,depthAt(y)+.12));
pocketEdge.push(pocketEdge[0].clone());
add('Front pocket finished edge', new TubeGeometry(new CatmullRomCurve3(pocketEdge),72,.025,5), 'Thread');

function ribbon(points, width, thickness, steps = 56) {
  const center = new CatmullRomCurve3(points.map(point => new Vector3(...point)));
  const positions = [], uv = [], indices = [];
  for (let i = 0; i <= steps; i++) {
    const t = i/steps;
    const p = center.getPointAt(t);
    const tangent = center.getTangentAt(t);
    const across = new Vector3(0,0,1).cross(tangent).normalize();
    const face = tangent.clone().cross(across).normalize();
    [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].forEach(([lateral, normal], side) => {
      const q = p.clone().addScaledVector(across, lateral*width).addScaledVector(face, normal*thickness);
      positions.push(q.x,q.y,q.z);
      uv.push(side/4, t);
    });
    if (i < steps) for (let side = 0; side < 4; side++) {
      const a = i*4+side;
      const b = i*4+(side+1)%4;
      indices.push(a,b,a+4,b,b+4,a+4);
    }
  }
  indices.push(0,3,2,0,2,1);
  const end = steps*4;
  indices.push(end,end+1,end+2,end,end+2,end+3);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

for (const [label, direction] of [['Front',1],['Back',-1]]) {
  const band = [
    [-3.4,8.7,1.41],[-3.4,10.2,1.03],[-3.44,11.65,.56],[-2.92,13.3,.47],
    [-1.75,14.65,.45],[0,14.93,.45],[1.75,14.65,.45],[2.92,13.3,.47],
    [3.44,11.65,.56],[3.4,10.2,1.03],[3.4,8.7,1.41],
  ].map(([x,y,z]) => [x,y,z*direction]);
  add(`${label} carry handle`,ribbon(band,.72,.15),'Strap Leather');
  for (const x of [-3.4,3.4]) for (const [y,z] of [[9.03,1.44],[9.68,1.27]]) {
    const rivet = add(`${label} handle rivet`,new SphereGeometry(.137,12,8),'Hardware',x,y,z*direction);
    rivet.scale.z = .36;
  }
}

for (const x of [-7.82,7.82]) {
  add('Shoulder mounting tab',ribbon([[x*.92,7.7,-1.33],[x*.97,9.3,-1.01],[x,10.75,-.68]],.71,.14,18),'Strap Leather');
  const ring = add('Shoulder attachment ring',new TorusGeometry(.31,.062,9,24),'Hardware',x,10.65,-.78);
  ring.rotation.y = x < 0 ? .35 : -.35;
  const rivet = add('Side tab rivet',new SphereGeometry(.136,12,8),'Hardware',x*.953,8.75,-1.25);
  rivet.scale.z = .4;
}
const shoulderPath = [
  [-7.82,10.65,-.83],[-8.16,8.8,-1.35],[-7.65,6.7,-2.15],[-6.35,4.7,-2.43],
  [-4.1,2.5,-2.5],[-.6,1.05,-2.58],[3.2,.49,-2.64],[6.2,.54,-2.5],
  [8.13,2.01,-1.77],[9.1,5.3,-.91],[8.95,8.45,-.7],[7.82,10.65,-.83],
];
add('Detachable shoulder strap',ribbon(shoulderPath,.86,.155,105),'Strap Leather');
add('Shoulder pad',ribbon(shoulderPath.slice(3,7),1.19,.20,34),'Strap Leather');
const buckle = new Group();
buckle.name = 'Shoulder strap buckle';
buckle.position.set(4.78,.52,-2.76);
for (const [x,y,width,height] of [[-.57,0,.075,.95],[.57,0,.075,.95],[0,-.45,1.12,.075],[0,.45,1.12,.075],[0,0,.06,.89]]) {
  const bar = new Mesh(new BoxGeometry(width,height,.09),finishes.Hardware);
  bar.position.set(x,y,0);
  buckle.add(bar);
}
tote.add(buckle);

const teeth = [];
for (let i = 0; i < 118; i++) {
  teeth.push(new BoxGeometry(.075,.058,.147).translate(-8.15+i*.1393,11.55,0));
}
add('Zipper teeth',mergeGeometries(teeth),'Hardware');
add('Zipper slider',new BoxGeometry(.37,.11,.29),'Hardware',8.02,11.62,0);
add('Leather zipper pull',ribbon([[8.02,11.65,0],[8.51,11.38,.14],[8.94,10.83,.23],[9.02,10.53,.23]],.29,.095,16),'Body Leather');

const exporter = new GLTFExporter();
const buffer = await exporter.parseAsync(tote,{binary:true});
await writeFile(new URL('../site/assets/models/104-deluxe-tote.glb',import.meta.url),Buffer.from(buffer));
