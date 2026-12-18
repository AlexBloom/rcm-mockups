export const minimumLogoScale = .15;
export const defaultLogoLayout = Object.freeze({ u: .5, v: .5, scale: .72 });

const clamp = (number, min, max) => Math.max(min, Math.min(max, number));

export function defaultLayoutFor(zone) {
  const { x,y,width,height }=zone.box;
  return { ...defaultLogoLayout, u:(zone.anchor.x-x)/width, v:(zone.anchor.y-y)/height };
}

function maximumSize(zone, aspect) {
  // Leave room for the simulated deboss edge and prevent a stamp from spilling
  // onto the construction seam even at the maximum artwork size.
  const width = Math.min(zone.box.width - 4, zone.unitsPerInch * zone.maxWidthInches);
  const height = Math.min(zone.box.height - 4, zone.unitsPerInch * zone.maxHeightInches);
  return Math.min(width, height * aspect);
}

export function logoBox(zone, aspect, layout = defaultLayoutFor(zone)) {
  const bounds = zone.box;
  const width = maximumSize(zone, aspect) * clamp(layout.scale, minimumLogoScale, 1);
  const height = width / aspect;
  return {
    x: clamp(bounds.x + layout.u * bounds.width - width / 2, bounds.x + 2, bounds.x + bounds.width - width - 2),
    y: clamp(bounds.y + layout.v * bounds.height - height / 2, bounds.y + 2, bounds.y + bounds.height - height - 2),
    width,
    height,
  };
}

export function layoutAt(zone, aspect, x, y, scale) {
  const bounds = zone.box;
  const box = logoBox(zone, aspect, { u: (x - bounds.x) / bounds.width, v: (y - bounds.y) / bounds.height, scale });
  return {
    u: (box.x + box.width / 2 - bounds.x) / bounds.width,
    v: (box.y + box.height / 2 - bounds.y) / bounds.height,
    scale: clamp(scale, minimumLogoScale, 1),
  };
}

export function moveToZone(from, to, aspect, layout, point) {
  const widthInches = logoBox(from, aspect, layout).width / from.unitsPerInch;
  const scale = widthInches * to.unitsPerInch / maximumSize(to, aspect);
  return layoutAt(to, aspect, point?.x ?? to.anchor.x, point?.y ?? to.anchor.y, scale);
}

export function zoneOnView(product, placement, view) {
  const selected = product.placements.find(zone => zone.id === placement);
  return selected?.view === view ? selected
    : product.placements.find(zone => zone.catalogId === selected?.catalogId && zone.view === view);
}

export function layoutOnView(product, zone, artwork, selection) {
  const current = product.placements.find(option => option.id === selection.placement);
  if (zone === current) return selection.logoLayout;
  const { u, v } = selection.logoLayout;
  const { x, y, width, height } = zone.box;
  return moveToZone(current, zone, artwork.aspect, selection.logoLayout, { x: x + u * width, y: y + v * height });
}

export function containsPoint(box, { x, y }) {
  return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
}

export function logoMeasurements(zone, box) {
  const inches = value => (value / zone.unitsPerInch).toFixed(2);
  return `${inches(box.width)}″ × ${inches(box.height)}″`;
}
