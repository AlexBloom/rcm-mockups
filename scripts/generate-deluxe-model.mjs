import { writeFile } from 'node:fs/promises';
import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute,
  Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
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
const bodyTileInches = 17.5;
const strapTileInches = 9;

function panelSurface() {
  const positions = [], uv = [], indices = [];
  for (const [height, halfWidth, halfDepth, roundness] of profile) {
    const ring = [];
    let distance = 0;
    for (let step = 0; step <= sides; step++) {
      const angle = (step / sides) * Math.PI * 2 - Math.PI / 2;
      const x = halfWidth * signedPow(Math.sin(angle), roundness);
      const z = halfDepth * signedPow(Math.cos(angle), roundness);
      const previous = ring.at(-1);
      if (previous) distance += Math.hypot(x - previous.x, z - previous.z);
      ring.push({ x, z, distance });
    }
    // Two mirrored spans join at the side seam. Arc length keeps grain even around each ring.
    for (const { x, z, distance: alongRing } of ring) {
      positions.push(x, height, z);
      uv.push(.08 + 2 * alongRing / distance, .1 + height / bodyTileInches);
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
    uvs.push(.5 + x * halfWidth / bodyTileInches, .5 + z * halfDepth / bodyTileInches);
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

function frontDepthAt(x, y, smooth = false) {
  const upper = profile.findIndex(([height]) => height > y);
  const lowerSection = profile[upper - 1];
  const upperSection = profile[upper];
  const depth = ([, halfWidth, halfDepth, roundness]) => {
    const ratio = Math.min(1, Math.abs(x) / halfWidth);
    return halfDepth * (1 - ratio ** (2 / roundness)) ** (roundness / 2);
  };
  const span = upperSection[0] - lowerSection[0];
  const t = (y - lowerSection[0]) / span;
  const from = depth(lowerSection);
  const to = depth(upperSection);
  if (!smooth) return from * (1 - t) + to * t;

  // Match the profile heights while blending the slope between sections.
  const before = profile[upper - 2];
  const after = profile[upper + 1];
  const fromSlope = (to - depth(before)) / (upperSection[0] - before[0]);
  const toSlope = (depth(after) - from) / (after[0] - lowerSection[0]);
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * from + (t3 - 2 * t2 + t) * span * fromSlope +
    (-2 * t3 + 3 * t2) * to + (t3 - t2) * span * toSlope;
}

function pocket(width, height, lower, radius) {
  const top = lower + height;
  const columns = 20;
  const stride = columns + 1;
  const lowerRows = Array.from({ length: 12 }, (_, i) =>
    lower + radius * (1 - Math.cos(i * Math.PI / 24)));
  const upperRows = Array.from({ length: 28 }, (_, i) => lower + radius + (height - radius) * i / 28);
  const profileRows = profile.map(([y]) => y).filter(y => y > lower && y < top);
  const rows = [...new Set([...lowerRows, ...upperRows, ...profileRows, top])].sort((a,b) => a - b);
  const positions = [], uvs = [], indices = [];
  const openingDepth = frontDepthAt(0, top, true);
  for (const [row, y] of rows.entries()) {
    const rise = Math.max(0, lower + radius - y);
    const halfWidth = width / 2 - radius + Math.sqrt(Math.max(0, radius ** 2 - rise ** 2));
    for (let column = 0; column <= columns; column++) {
      const x = halfWidth * (2 * column / columns - 1);
      // Straighten the opening with a depth offset that stays smooth below it.
      const mouthOffset = openingDepth - frontDepthAt(x, top, true);
      const z = frontDepthAt(x, y, true) + mouthOffset + .09;
      positions.push(x, y, z);
      uvs.push(.65 + x / bodyTileInches, .29 + (y - lower) / bodyTileInches);
      if (row > 0 && column < columns) {
        const a = (row - 1) * stride + column;
        const b = a + stride;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }

  // Give the cut leather its thickness using the same perimeter as the face.
  // Duplicated boundary vertices keep the edge crisp under Studio lighting.
  const last = rows.length - 1;
  const boundary = [
    ...Array.from({ length: stride }, (_, i) => i),
    ...Array.from({ length: last }, (_, i) => (i + 1) * stride + columns),
    ...Array.from({ length: columns }, (_, i) => last * stride + columns - i - 1),
    ...Array.from({ length: last - 1 }, (_, i) => (last - i - 1) * stride),
  ];
  const edge = positions.length / 3;
  for (const [index, vertex] of boundary.entries()) {
    const [x, y, z] = positions.slice(vertex * 3, vertex * 3 + 3);
    const uv = uvs.slice(vertex * 2, vertex * 2 + 2);
    const innerZ = y === top ? z - .065 : frontDepthAt(x, y) - .014;
    positions.push(x,y,z,x,y,innerZ);
    uvs.push(...uv,...uv);
    const face = edge + index * 2;
    const next = edge + ((index + 1) % boundary.length) * 2;
    indices.push(face, face + 1, next, next, face + 1, next + 1);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

add('Front patch pocket 10 by 6 inches', pocket(10,6,2.15,.94), 'Body Leather');

function ribbon(points, width, thickness, steps = 56, tileInches = strapTileInches) {
  const center = new CatmullRomCurve3(points.map(point => new Vector3(...point)));
  const length = center.getLength();
  const crossSection = [
    [-.5, -.5, 0], [.5, -.5, width], [.5, .5, width + thickness],
    [-.5, .5, 2 * width + thickness], [-.5, -.5, 2 * (width + thickness)],
  ];
  const stride = crossSection.length;
  const positions = [], uv = [], indices = [];
  for (let i = 0; i <= steps; i++) {
    const t = i/steps;
    const p = center.getPointAt(t);
    const tangent = center.getTangentAt(t);
    const across = new Vector3(0,0,1).cross(tangent).normalize();
    const face = tangent.clone().cross(across).normalize();
    for (const [lateral, normal, distance] of crossSection) {
      const q = p.clone().addScaledVector(across, lateral*width).addScaledVector(face, normal*thickness);
      positions.push(q.x,q.y,q.z);
      uv.push(.37 + distance / tileInches, .22 + t * length / tileInches);
    }
    if (i < steps) for (let side = 0; side < stride - 1; side++) {
      const a = i * stride + side;
      const b = a + 1;
      indices.push(a, b, a + stride, b, b + stride, a + stride);
    }
  }
  indices.push(0,3,2,0,2,1);
  const end = steps * stride;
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
const tooth = new RoundedBoxGeometry(.075, .058, .115, 1, .013);
tooth.deleteAttribute('uv');
const indexedTooth = mergeVertices(tooth);
for (let i = 0; i < 118; i++) {
  const row = i % 2 ? -.016 : .016;
  teeth.push(indexedTooth.clone().translate(-8.15 + i * .1393, 11.55, row));
}
add('Zipper teeth',mergeGeometries(teeth),'Hardware');
add('Zipper slider',new BoxGeometry(.37,.11,.29),'Hardware',8.02,11.62,0);
add('Leather zipper pull',ribbon([[8.02,11.65,0],[8.51,11.38,.14],[8.94,10.83,.23],[9.02,10.53,.23]],.29,.095,16,bodyTileInches),'Body Leather');

const exporter = new GLTFExporter();
const buffer = await exporter.parseAsync(tote,{binary:true});
await writeFile(new URL('../site/assets/models/104-deluxe-tote.glb',import.meta.url),Buffer.from(buffer));
