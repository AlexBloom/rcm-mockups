import { containsPoint, layoutAt, layoutOnView, logoBox, moveToZone, zoneOnView } from './logo-layout.js';

const idleDelay = 2200;

export function bindLogoEditor(container, viewGroup, getState, onChange) {
  let drag;
  let dropTab;
  let fadeTimer;

  function hide() {
    window.clearTimeout(fadeTimer);
    container.classList.remove('logo-guides-active');
  }

  function show(delay = idleDelay) {
    window.clearTimeout(fadeTimer);
    container.classList.add('logo-guides-active');
    if (!drag) fadeTimer = window.setTimeout(hide, delay);
  }

  const viewTabAt = event => document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-view]');

  function pointAt(event) {
    const svg = container.querySelector('svg');
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  }

  function showDropTab(next) {
    if (next === dropTab) return;
    dropTab?.classList.remove('logo-drop-view');
    dropTab = next;
    dropTab?.classList.add('logo-drop-view');
  }

  function start(event) {
    if (!event.isPrimary || event.button !== 0) return;
    const handle = event.target.closest('[data-logo-resize]');
    if (!handle && !event.target.closest('[data-logo-move]')) {
      if (!event.target.closest('[data-logo-zone]')) hide();
      return;
    }
    const { product, view, artwork, selection } = getState();
    const zone = zoneOnView(product, selection.placement, view);
    const point = zone && pointAt(event);
    if (!point) return;

    const layout = layoutOnView(product, zone, artwork, selection);
    const box = logoBox(zone, artwork.aspect, layout);
    const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const corner = handle?.querySelector('.logo-handle');
    drag = {
      pointer: event.pointerId, zone, original: selection, layout,
      offset: { x: middle.x - point.x, y: middle.y - point.y }, middle,
      resize: corner && {
        x: Number(corner.getAttribute('cx')) - middle.x,
        y: Number(corner.getAttribute('cy')) - middle.y,
      },
    };
    container.setPointerCapture(event.pointerId);
    container.classList.add('logo-dragging');
    show();
    event.preventDefault();
  }

  function move(event) {
    if (event.pointerId !== drag?.pointer) return;
    const { product, view, artwork } = getState();
    const point = pointAt(event);
    if (!point) return;
    if (drag.resize) {
      const { x, y } = drag.resize;
      const factor = ((point.x - drag.middle.x) * x + (point.y - drag.middle.y) * y) / (x * x + y * y);
      onChange(drag.zone, layoutAt(drag.zone, artwork.aspect, drag.middle.x, drag.middle.y,
        drag.layout.scale * factor));
      return;
    }
    const target = viewTabAt(event);
    const canDrop = target && viewGroup.contains(target) && target.dataset.view !== view &&
      product.placements.some(zone => zone.view === target.dataset.view);
    showDropTab(canDrop ? target : null);
    const zone = product.placements.find(zone => zone.view === view && containsPoint(zone.box, point)) ?? drag.zone;
    onChange(zone, moveToZone(drag.zone, zone, artwork.aspect, drag.layout,
      { x: point.x + drag.offset.x, y: point.y + drag.offset.y }));
  }

  function finish(event) {
    if (event.pointerId !== drag?.pointer) return;
    const { product, artwork, view } = getState();
    const target = viewTabAt(event);
    if (event.type === 'pointercancel') {
      const original = product.placements.find(zone => zone.id === drag.original.placement);
      onChange(original, drag.original.logoLayout, { keepView: true });
    } else if (!drag.resize && target && viewGroup.contains(target) && target.dataset.view !== view) {
      const onTarget = product.placements.filter(zone => zone.view === target.dataset.view);
      const next = onTarget.find(zone => zone.catalogId === drag.zone.catalogId) ?? onTarget[0];
      if (next) onChange(next, moveToZone(drag.zone, next, artwork.aspect, drag.layout));
    }
    drag = null;
    container.classList.remove('logo-dragging');
    showDropTab(null);
    show();
  }

  function selectZone(target) {
    const { product, artwork, selection } = getState();
    const next = product.placements.find(zone => zone.id === target.dataset.logoZone);
    const current = product.placements.find(zone => zone.id === selection.placement);
    show();
    if (next !== current) onChange(next, moveToZone(current, next, artwork.aspect, selection.logoLayout));
  }

  document.addEventListener('pointerdown', event => {
    if (!drag && !container.contains(event.target)) hide();
  });
  container.addEventListener('pointerdown', start);
  container.addEventListener('pointermove', move);
  container.addEventListener('pointerup', finish);
  container.addEventListener('pointercancel', finish);
  container.addEventListener('lostpointercapture', finish);
  container.addEventListener('click', event => {
    const zone = event.target.closest('[data-logo-zone]');
    if (zone) selectZone(zone);
  });
  container.addEventListener('focusin', event => {
    if (event.target.matches('[data-logo-move]:focus-visible')) show();
  });
  container.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      hide();
      return;
    }
    const target = event.target.closest('[data-logo-zone]');
    if (target && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      selectZone(target);
      return;
    }
    if (!event.target.closest('[data-logo-move]')) return;
    const offset = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }[event.key];
    if (!offset) return;
    event.preventDefault();
    show();
    const { product, artwork, selection, view } = getState();
    const zone = zoneOnView(product, selection.placement, view);
    const layout = layoutOnView(product, zone, artwork, selection);
    const current = logoBox(zone, artwork.aspect, layout);
    const step = event.shiftKey ? 8 : 2;
    onChange(zone, layoutAt(zone, artwork.aspect, current.x + current.width / 2 + offset[0] * step,
      current.y + current.height / 2 + offset[1] * step, layout.scale));
  });
  return { show, hide };
}
