import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { Box3, BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from 'three';
import { carryHandles, shoulderStrap, zipper } from '../site/src/3d/leatherwork.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// The exporter reads its binary blob through FileReader in browsers.
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(result => {
      this.result = result;
      this.onloadend?.();
    }).catch(error => this.onerror?.(error));
  }
};

// The catalog creates fittings at runtime, while 104 ships a baked copy.
// Sign the inputs so CI catches stale hardware without comparing platform-
// dependent floating point bytes in regenerated files.
const output = new URL('../site/assets/models/104-deluxe-tote.glb',import.meta.url);
const digest = createHash('sha256');
for (const file of [import.meta.url,'../site/src/3d/leatherwork.js']) {
  digest.update((await readFile(new URL(file,import.meta.url),'utf8')).replaceAll('\r\n','\n'));
}
const geometryRevision = digest.digest('hex').slice(0,16);
const inches = 0.0254;
const tote = new Group();
tote.name = 'RCM 104 Deluxe Tote';
tote.scale.setScalar(inches);
tote.userData = {
  sku: '104', units: 'meters', geometryRevision,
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

const materials = {
  body: finishes['Body Leather'], strap: finishes['Strap Leather'],
  hardware: finishes.Hardware, zipper: finishes['Zipper Tape'],
};
const spec = {
  sku:'104', width:17, height:11.5, depth:4.5,
  surface:(x,y)=>frontDepthAt(x,Math.min(11.49999,Math.max(0,y))),
};
carryHandles(tote,materials,{...spec,drop:3.5,spacing:6.8,rivets:[9.03,9.68]});
shoulderStrap(tote,materials,spec);
zipper(tote,materials,spec);

if (process.argv.includes('--check')) {
  const file = await readFile(output);
  const { scene } = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');
  const saved = scene.children[0];
  if (saved.userData.geometryRevision !== geometryRevision) {
    throw new Error('Deluxe Tote geometry changed. Run npm run generate:model to rebuild the GLB.');
  }
  const bounds = new Box3().setFromObject(saved,true);
  if (!Number.isFinite(bounds.max.length()) || Math.abs(bounds.min.y) > .001*inches) {
    throw new Error('Check the Deluxe Tote for invalid geometry or fittings below the base.');
  }
  const required = new Set(['Tapered body and gussets','Front patch pocket 10 by 6 inches',
    'Rounded buckle frame','Interlocking zipper teeth','Tapered shoulder pad']);
  saved.traverse(node=>required.delete(node.userData.name));
  if (required.size) throw new Error('Missing Deluxe Tote parts: '+[...required].join(', '));
  console.log('Checked the saved Deluxe Tote geometry, hardware and floor alignment.');
} else {
  const buffer = await new GLTFExporter().parseAsync(tote,{binary:true});
  await writeFile(output,Buffer.from(buffer));
}
