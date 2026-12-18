import assert from 'node:assert/strict';
import { configuration, products } from '../site/src/catalog.js';
import { defaultLogoLayout, logoBox, moveToZone } from '../site/src/logo-layout.js';

for (const product of products) {
  const { sku, placements, art } = product;
  const description = `SKU ${sku}`;
  assert.equal(new Set(placements.map(zone => zone.id)).size, placements.length, description);
  assert.ok(placements.some(zone => zone.id === product.defaults.placement), description);
  for (const view of product.views) {
    const zones = placements.filter(zone => zone.view === view);
    if (art) assert.deepEqual(zones.map(zone => Number(zone.catalogId)), art[view].marks.map(([id]) => id), description);
    for (const [index, zone] of zones.entries()) {
      const { x, y, width, height } = zone.box;
      const [left, top, right, bottom] = art?.[view].bounds ?? [0, 0, 640, 480];
      assert.ok(x >= left && y >= top && x + width <= right && y + height <= bottom, zone.name);
      assert.ok(zone.anchor.x >= x && zone.anchor.x <= x+width && zone.anchor.y >= y && zone.anchor.y <= y+height, zone.name);
      for (const adjacent of zones.slice(index + 1)) {
        const a = adjacent.box;
        assert.ok(x + width <= a.x || a.x + a.width <= x || y + height <= a.y || a.y + a.height <= y, zone.name);
      }
      for (const aspect of [.03, 1, 1.8, 20]) {
        const frame = logoBox(zone, aspect, { u: -7, v: 9, scale: 4 });
        assert.ok(frame.x >= x && frame.y >= y && frame.x + frame.width < x + width && frame.y + frame.height < y + height, zone.name);
        assert.ok(frame.width / zone.unitsPerInch <= 4 + .00001, zone.name);
        assert.ok(frame.height / zone.unitsPerInch <= 5 + .00001, zone.name);
        const moved = moveToZone(placements[0], zone, aspect, defaultLogoLayout);
        assert.ok(moved.u > 0 && moved.u < 1 && moved.v > 0 && moved.v < 1, zone.name);
      }
    }
  }
}

const tote = products.find(product => product.sku === '104');
const front = tote.placements.find(zone => zone.id === '1');
assert.ok(front.box.y + front.box.height < 215.6, 'The front stamp must clear the pocket opening');
const pocket = tote.placements.find(zone => zone.id === '2');
const fullDie = logoBox(pocket, 4/5, { u:.5,v:.5,scale:1 });
assert.ok(Math.abs(fullDie.width/pocket.unitsPerInch-4)<.00001);
assert.ok(Math.abs(fullDie.height/pocket.unitsPerInch-5)<.00001);
const quote = configuration(tote, tote.defaults, { name: 'logo.svg', aspect: 1 });
assert.equal(quote.branding.placement, '1');
assert.equal(quote.branding.layout.view, 'front');
assert.ok(quote.branding.layout.y + quote.branding.layout.height < 215.6);
console.log('Checked catalog placement coverage, independent zones, and bounded logo sizes.');
