import { layoutOnView, logoBox, zoneOnView } from './logo-layout.js';

const rect = ({ x, y, width, height }) => `x="${x}" y="${y}" width="${width}" height="${height}"`;

export function logoProof(product, view, selection, artwork, interactive = false) {
  if (!artwork) return '';
  const active = zoneOnView(product, selection.placement, view);
  const stamp = active && logoBox(active, artwork.aspect, layoutOnView(product, active, artwork, selection));
  return `
    ${stamp ? `<foreignObject class="logo-stamp" ${rect(stamp)}>
      <div xmlns="http://www.w3.org/1999/xhtml" class="logo-imprint ${selection.finish}"
        style="--artwork: url('${artwork.url}')"></div>
    </foreignObject>` : ''}
    ${interactive ? product.placements.filter(zone => zone.view === view).map(zone => `
      <g class="logo-zone${zone.id === active?.id ? ' is-active' : ''}" data-logo-zone="${zone.id}"
        role="button" tabindex="0" aria-label="Place logo in ${zone.name}" aria-pressed="${zone.id === active?.id}">
        <rect class="logo-zone-area" ${rect(zone.box)} rx="2"/>
        <text x="${zone.box.x + 4}" y="${zone.box.y - 5}">${zone.catalogId}</text>
      </g>`).join('') : ''}
    ${interactive && stamp ? `
      <rect class="logo-bounds" data-logo-move ${rect(stamp)}
        tabindex="0" role="button" aria-label="Move logo with the arrow keys"/>
      ${[[0,0], [1,0], [0,1], [1,1]].map(([dx,dy]) => {
        const x = stamp.x + stamp.width * dx + (dx ? 2 : -2);
        const y = stamp.y + stamp.height * dy + (dy ? 2 : -2);
        const hit = Math.min(12, Math.max(4, Math.min(stamp.width, stamp.height) * .4));
        return `<g class="logo-corner ${dx === dy ? 'diagonal-down' : 'diagonal-up'}" data-logo-resize aria-hidden="true">
          <circle class="logo-handle-hit" cx="${x}" cy="${y}" r="${hit}"/>
          <circle class="logo-handle" cx="${x}" cy="${y}" r="${Math.min(4.5, hit)}"/>
        </g>`;
      }).join('')}` : ''}`;
}
