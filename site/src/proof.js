import { geometry } from './geometry.js';
import { product } from './catalog.js';

export const views = { front: 'Front', back: 'Back', interior: 'Interior pocket' };

const handleRivets = [[222.6, 175.8], [222.6, 193.1], [416.6, 175.8], [416.6, 193.1]];
const shoulderRivets = [[96.8, 130.3], [103.1, 180.7], [107.5, 215], [542.5, 130.3], [536, 180.7], [531.7, 215]];

function shape(path, fill, stroke = '#231a13', width = 1) {
  return `<path d="${path}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"/>`;
}

export function proof(view, materials, selection, artwork, id = 'preview') {
  const art = geometry[view];
  const front = view === 'front';
  const interior = view === 'interior';
  const { body, strap, hardware, zipper } = materials;
  const mark = product.placements.find(option => option.id === selection.placement);
  const ref = part => `url(#${id}-${part})`;
  const shoulder = geometry.shoulder;
  const surfaces = interior ? { pocket: art.pocket } : {
    body: geometry.front.body,
    handle: geometry.front.handle,
    pull: art.pull,
    ...(front ? { pocket: art.pocket } : {}),
    shoulder: shoulder.strap,
    shoulderTabs: `${shoulder.leftTab} ${shoulder.rightTab}`,
    shoulderLoops: `${shoulder.leftLoop} ${shoulder.rightLoop}`,
  };
  const surface = (key, path, grain, edge) => `
    <g clip-path="${ref(key)}">
      <rect width="640" height="480" fill="${grain.color}"/>
      <image href="${grain.texture}" ${grain === strap
        ? 'x="42" y="0" width="565" height="486"'
        : 'x="22" y="0" width="596" height="565"'} preserveAspectRatio="xMidYMid slice"/>
      <rect width="640" height="480" fill="${ref(grain === strap && key !== 'pull' ? 'strap-light' : 'light')}"/>
    </g>
    ${shape(path, 'none', edge, key === 'pocket' ? 1.5 : 1.15)}`;
  const clips = Object.entries(surfaces)
    .map(([part, path]) => `<clipPath id="${id}-${part}"><path d="${path}"/></clipPath>`).join('');
  const rivets = positions => positions.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.05"
    fill="${ref('metal')}" stroke="#31261b" stroke-width=".85"/>`).join('');
  // The tabs are mounted to the back panel. The front shows the same assembly
  // from the opposite side, with the body covering the parts behind it.
  const shoulderAssembly = interior ? '' : `
    <g class="shoulder-assembly"${front ? ' transform="translate(639.1 0) scale(-1 1)"' : ''}>
      ${surface('shoulder', surfaces.shoulder, strap, '#261e16')}
      <g transform="translate(451 456) rotate(-4)" fill="none" stroke="${ref('metal')}" stroke-width="3">
        <rect x="-11" y="-9" width="22" height="18" rx="2"/>
        <path d="M0 -9V9 M0 0H9"/>
      </g>
      ${surface('shoulderTabs', surfaces.shoulderTabs, strap, '#261e16')}
      ${shape(shoulder.leftRing, ref('metal'), '#493827', 1.4)}
      ${shape(shoulder.rightRing, ref('metal'), '#493827', 1.4)}
      ${surface('shoulderLoops', surfaces.shoulderLoops, strap, '#261e16')}
      ${rivets(shoulderRivets)}
    </g>`;

  return `<svg viewBox="0 0 640 480" class="tote-proof" role="img" aria-label="${views[view]} of the Deluxe Tote"
    xmlns="http://www.w3.org/2000/svg">
    <defs>
      ${clips}
      <linearGradient id="${id}-light" x2="0" y2="1">
        <stop stop-color="#fff2d0" stop-opacity=".035"/>
        <stop offset=".54" stop-color="#fff2d0" stop-opacity=".11"/>
        <stop offset=".87" stop-color="#302019" stop-opacity=".09"/>
        <stop offset="1" stop-color="#21140e" stop-opacity=".38"/>
      </linearGradient>
      <linearGradient id="${id}-strap-light" x2="1" y2=".45">
        <stop stop-color="#000" stop-opacity=".26"/>
        <stop offset=".5" stop-color="#fff3d2" stop-opacity=".1"/>
        <stop offset="1" stop-color="#000" stop-opacity=".24"/>
      </linearGradient>
      <linearGradient id="${id}-metal" x1=".25" x2=".8" y1="0" y2="1">
        ${hardware.metal.map((color, index) => `<stop offset="${[0, .26, .45, 1][index]}" stop-color="${color}"/>`).join('')}
      </linearGradient>
      <radialGradient id="${id}-shadow">
        <stop stop-color="#342616" stop-opacity=".22"/>
        <stop offset="1" stop-color="#342616" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="320" cy="${interior ? 348 : 453}" rx="${interior ? 223 : 269}" ry="15" fill="${ref('shadow')}"/>
    ${front ? shoulderAssembly : ''}
    ${interior ? '' : `
      <path d="M94 125H546" stroke="${zipper.color}" stroke-width="9"/>
      <path d="M94 123H546" stroke="${ref('metal')}" stroke-width="2.8" stroke-dasharray="1.8 1.45"/>
      ${surface('pull', art.pull, strap, '#332920')}
      ${shape(art.slider, ref('metal'), '#392b1f', 1)}
      ${surface('body', surfaces.body, body, '#302016')}
      <path d="M87 132H553" stroke="#fff3de" stroke-opacity=".17" stroke-width="1.3"/>
      <path d="M89 135H551" stroke="#21160f" stroke-opacity=".5" stroke-dasharray="2 2"/>
    `}
    ${art.pocket ? surface('pocket', art.pocket, body, '#281b13') : ''}
    <path d="${art.stitch}" fill="none" stroke="#110c08" stroke-opacity=".52" stroke-width="1.35"
      stroke-linecap="round" stroke-dasharray="3.1 2.5"/>
    ${view === 'back' ? shoulderAssembly : ''}
    ${interior ? '' : surface('handle', surfaces.handle, strap, '#27221c') + rivets(handleRivets)}
    ${artwork && mark.view === view ? `
      <foreignObject x="${mark.x - (interior ? 37 : 28)}" y="${mark.y - (interior ? 37 : 28)}"
        width="${interior ? 74 : 56}" height="${interior ? 74 : 56}">
        <div xmlns="http://www.w3.org/1999/xhtml" class="logo-imprint ${selection.finish}"
          style="--artwork: url('${artwork.url}')"></div>
      </foreignObject>` : ''}
  </svg>`;
}
