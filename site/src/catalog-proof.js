import { viewLabels } from './catalog.js';

export function logoImprint(selection, artwork, mark) {
  if (!artwork || !mark) return '';
  const { x, y, size } = mark;
  return `<foreignObject x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}">
    <div xmlns="http://www.w3.org/1999/xhtml" class="logo-imprint ${selection.finish}"
      style="--artwork: url('${artwork.url}')"></div>
  </foreignObject>`;
}

function shoulders([left, top, right, bottom], front) {
  const edge = right - left;
  const height = bottom - top;
  const path = `M ${left + edge*.08} ${top + 16}
    C ${left + edge*.12} ${top + height*.67} ${left + edge*.37} ${bottom + 20} ${right - edge*.10} ${bottom + 14}
    C ${right + 52} ${bottom + 10} ${right + 55} ${top + height*.36} ${right - edge*.07} ${top + 16}
    L ${right - edge*.07 - 7} ${top + 24}
    C ${right + 35} ${top + height*.42} ${right + 35} ${bottom + 2} ${right - edge*.11} ${bottom + 3}
    C ${left + edge*.39} ${bottom + 8} ${left + edge*.15} ${top + height*.65} ${left + edge*.10} ${top + 14} Z`;
  return { path, transform: front ? `translate(${left + right} 0) scale(-1 1)` : '', buckle: [right - edge*.24, bottom + 8] };
}

function keychain(shape, bounds, view, metal) {
  const [left, top, right, bottom] = bounds;
  const horizontal = view === 'horizontal';
  const x = horizontal ? left + 20 : (left + right) / 2;
  const y = horizontal ? (top + bottom) / 2 : top + 16;
  const length = shape === 'chain' ? 85 : 57;
  return `<g transform="translate(${x} ${y}) rotate(${horizontal ? -90 : 0})" fill="none" stroke="${metal}">
    ${shape === 'split'
      ? `<ellipse cy="${-length / 2}" rx="19" ry="${length / 2 + 1}" stroke="#473729" stroke-width="6"/>
        <ellipse cy="${-length / 2}" rx="19" ry="${length / 2 + 1}" stroke-width="4"/>
        <path d="M-15 -40C-9 -61 4 -57 13 -52" stroke-width="2"/>`
      : `<ellipse cy="${-length / 2}" rx="14" ry="${length / 2}" stroke-width="4" stroke-dasharray=".5 5" stroke-linecap="round"/>
        <rect x="-2.4" y="-43" width="5" height="14" rx="2" transform="rotate(-16 0 -38)" fill="${metal}"/>`}
    <circle r="5" stroke="#392c1f" stroke-width="2"/>
    <circle r="6.5" stroke-width="2.5"/>
  </g>`;
}

export function catalogProof(product, view, materials, selection, artwork, id) {
  const art = product.art[view];
  const [left, top, right, bottom] = art.bounds;
  const features = art.features ?? [];
  const strap = materials.strap ?? materials.body;
  const metal = `url(#${id}-metal)`;
  const light = `url(#${id}-light)`;
  const shoulder = features.includes('shoulder') && shoulders(art.bounds, view === 'front');
  const layers = art.layers.map(([type, path], index) => ({ type, path, key: `${id}-part-${index}` }));
  const fabricTypes = ['body','panel','strap','pull'];
  const stamp = product.placements.find(place => place.id === selection.placement && place.view === view);
  const alternate = art.marks.find(([placement]) => String(placement) === selection.placement);
  const mark = stamp ?? (alternate && { x: left + (right-left)*alternate[1], y: top + (bottom-top)*alternate[2], size: 55 });
  const fill = ({ type, key, path }) => {
    if (type === 'stitch' || type === 'detail') {
      const dashed = type === 'stitch' ? ' stroke-dasharray="2.6 2.2"' : '';
      return `<path d="${path}" fill="none" stroke="#1b120c" stroke-opacity=".49" stroke-width="1.25"${dashed}/>`;
    }
    if (type === 'metal' || type === 'ring') {
      return `<path d="${path}" fill="${metal}" stroke="#493827" stroke-width="1.25"/>`;
    }
    const leather = type === 'strap' ? strap : materials.body;
    return `<g clip-path="url(#${key})">
      <rect width="640" height="480" fill="${leather.color}"/>
      <image href="${leather.texture}" x="32" y="1" width="576" height="478" preserveAspectRatio="xMidYMid slice"/>
      <rect width="640" height="480" fill="${light}" opacity="${type === 'panel' ? '.74' : '1'}"/>
    </g><path d="${path}" fill="none" stroke="#2a1f18" stroke-opacity=".84" stroke-width="${type === 'panel' ? '1.45' : '1.12'}" stroke-linejoin="round"/>`;
  };
  const drape = shoulder ? `<g transform="${shoulder.transform}">
    ${fill({ type:'strap', key:`${id}-shoulder`, path:shoulder.path })}
    <g transform="translate(${shoulder.buckle.join(' ')}) rotate(-8)" stroke="${metal}" stroke-width="2.4" fill="none">
      <rect x="-9" y="-7" width="18" height="14" rx="1.5"/><path d="M0 -7V7M0 0H8"/>
    </g>
  </g>` : '';
  const rivet = ([x,y]) => `<circle cx="${x}" cy="${y}" r="3.8" fill="${metal}" stroke="#392e24" stroke-width=".7"/>`;
  const zip = features.includes('zip-end') ? `M320 ${top}V${top + (bottom-top)*.38}`
    : features.includes('zip') ? `M${left+12} ${top+2}H${right-12}` : null;
  const [pullX, pullY] = art.slider ?? [];
  const slider = art.slider ? `M${pullX} ${pullY - 1}L${pullX + (view === 'back' ? -5 : 5)} ${top + 1}` : null;
  return `<svg class="tote-proof" viewBox="0 0 640 480" role="img"
    aria-label="${viewLabels[view]} of ${product.name}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      ${layers.filter(layer => fabricTypes.includes(layer.type)).map(layer =>
        `<clipPath id="${layer.key}"><path d="${layer.path}"/></clipPath>`).join('')}
      ${shoulder ? `<clipPath id="${id}-shoulder"><path d="${shoulder.path}"/></clipPath>` : ''}
      <linearGradient id="${id}-light" x2="0" y2="1"><stop stop-color="#eedec9" stop-opacity=".15"/>
        <stop offset=".62" stop-color="#fff4e3" stop-opacity=".04"/><stop offset="1" stop-color="#211a15" stop-opacity=".28"/></linearGradient>
      <linearGradient id="${id}-metal" x1=".22" y1="0" x2=".78" y2="1">
        ${(materials.hardware?.metal ?? ['#6e5536','#b69560','#ffdda0','#815d3b']).map((color,index) =>
          `<stop offset="${[0,.28,.48,1][index]}" stop-color="${color}"/>`).join('')}
      </linearGradient>
      <radialGradient id="${id}-shadow"><stop stop-color="#30251b" stop-opacity=".27"/><stop offset="1" stop-color="#30251b" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse cx="${(left+right)/2}" cy="${bottom+6}" rx="${(right-left)*.54}" ry="14" fill="url(#${id}-shadow)"/>
    ${view === 'front' ? drape : ''}
    ${fill(layers[0])}
    ${zip ? `<path d="${zip}" fill="none" stroke="${materials.zipper.color}" stroke-width="7"/>
      <path d="${zip}" fill="none" stroke="${metal}" stroke-width="2.55" stroke-dasharray="1.8 1.35"/>` : ''}
    ${view === 'back' ? drape : ''}
    ${layers.slice(1).map(fill).join('')}
    ${slider ? `<path d="${slider}" fill="none" stroke="#322819" stroke-width="4.3" stroke-linecap="round"/>
      <path d="${slider}" fill="none" stroke="${metal}" stroke-width="2.9" stroke-linecap="round"/>` : ''}
    ${(art.rivets ?? []).map(rivet).join('')}
    ${features.includes('split') || features.includes('chain') ? keychain(features[0], art.bounds, view, metal) : ''}
    ${logoImprint(selection, artwork, mark)}
  </svg>`;
}
