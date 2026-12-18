import { catalogArt } from './catalog-art.js';
import { logoZones } from './logo-zones.js';
import { productSpecs } from './products.js';
import { defaultLayoutFor, logoBox } from './logo-layout.js';

const swatch = (id, name, color) => ({
  id, name, color,
  texture: new URL(`../assets/leather/${id.toLowerCase()}.webp`, import.meta.url).href,
  thumbnail: new URL(`../assets/leather/${id.toLowerCase()}-swatch.webp`, import.meta.url).href,
});

const deluxe = {
  sku: '104',
  name: 'Deluxe Tote',
  category: 'Totes',
  description: 'A full-grain leather tote with a zip closure and a detachable shoulder strap. Make it yours with your choice of materials and branding.',
  details: { Body: '11.5″ H × 14″ W × 4.5″ D', Pockets: '10″ W × 6″ H', 'Handle drop': '3.5″', 'Shoulder strap drop': '18″–21″' },
  viewDimensions: { front: '17″ W × 11.5″ H', back: '17″ W × 11.5″ H', interior: '10″ W × 6″ H' },
  views: ['front', 'back', 'interior'],
  materialLabels: { strap: 'Strap leather' },
  currency: 'USD',
  minimum: 10,
  dieFee: 12500,
  tiers: [
    { minimum: 10, label: '10–49', unit: 15200 },
    { minimum: 50, label: '50–99', unit: 14500 },
    { minimum: 100, label: '100+', unit: 13400 },
  ],
  bodies: [
    { id: 'NE', name: 'Napa Excel', swatches: [
      swatch('NE10', 'Black', '#242222'), swatch('NE14', 'Chestnut', '#5d3c25'),
      swatch('NE19', 'Canyon', '#69422e'), swatch('NE20', 'Peanut', '#a36b38'),
      swatch('NE22', 'Jade', '#343e29'),
    ] },
    { id: 'OT', name: 'Oil Tan', swatches: [
      swatch('OT10', 'Black', '#282523'), swatch('OT12', 'Hershey', '#3b2922'),
      swatch('OT13', 'Brown', '#614a38'), swatch('OT15', 'Tan', '#925629'),
      swatch('OT17', 'Denim', '#30414a'),
    ] },
    { id: 'RM', name: 'Roughman', swatches: [
      swatch('RM10', 'Chocolate', '#523d2d'), swatch('RM18', 'Deep Red', '#732625'),
      swatch('RM19', 'Forest Green', '#3e5140'), swatch('RM20', 'Merlot', '#4a292f'),
    ] },
  ],
  straps: [
    swatch('WB01', 'Black', '#262524'), swatch('WB02', 'Crazy Horse Brown', '#483c2e'),
    swatch('WB03', 'Crazy Horse Gray', '#56514c'), swatch('WB04', 'Oxblood', '#552f2a'),
    swatch('WB05', 'Green', '#383c2c'), swatch('WB06', 'Chocolate', '#3c2922'),
    swatch('WB07', 'Golden Brown', '#71452d'), swatch('WB08', 'Antique Brown', '#63422d'),
    swatch('WB09', 'Antique Chocolate', '#43372c'), swatch('WB10', 'Denim', '#434a48'),
    swatch('WB11', 'Dallas Natural', '#91704f'),
  ],
  hardware: [
    { id: 'brass', name: 'Brass', metal: ['#82501f', '#e4b75f', '#fff0aa', '#a56b2a'] },
    { id: 'nickel', name: 'Nickel', metal: ['#5b6060', '#b3b8b7', '#f7f8f6', '#777e80'] },
  ],
  zippers: [
    { id: 'black', name: 'Black', color: '#292727' },
    { id: 'tan', name: 'Tan', color: '#ab8c6c' },
  ],
  finishes: [
    { id: 'deboss', name: 'Blind deboss' },
    { id: 'black-foil', name: 'Black foil' },
    { id: 'gold-foil', name: 'Gold foil' },
    { id: 'silver-foil', name: 'Silver foil' },
  ],
};

const leatherFamilies = [
  ...deluxe.bodies,
  { id: 'AD', name: 'Adventure', swatches: [
    swatch('AD10', 'Raven', '#272823'), swatch('AD13', 'Desert', '#937a55'),
    swatch('AD19', 'Dark Brown', '#534337'), swatch('AD21', 'Tan', '#986b48'),
    swatch('AD22', 'Olive', '#535337'), swatch('AD23', 'Oxblood', '#59392e'),
    swatch('AD24', 'Navy', '#323e48'),
  ] },
  { id: 'CS', name: 'Chap Split', swatches: [
    swatch('CS10', 'Black', '#2a2926'), swatch('CS17', 'Military', '#6a6345'),
    swatch('CS18', 'Mole', '#62574a'), swatch('CS20', 'Taupe', '#9d8b73'),
    swatch('CS28', 'Forest Green', '#384939'), swatch('CS34', 'Blue Gray', '#555e60'),
    swatch('CS35', 'Navy', '#383e54'), swatch('CS47', 'Tobacco', '#796046'),
  ] },
  { id: 'WB', name: 'Water Buffalo', swatches: deluxe.straps },
];

export const viewLabels = {
  front: 'Front', back: 'Back', interior: 'Interior pocket', inside: 'Inside',
  outside: 'Outside (open)', end: 'End', vertical: 'Vertical', horizontal: 'Horizontal',
};

const deluxePlacementNames = {
  '1': 'Front · above pocket',
  '2': 'Front pocket · top center',
  '3': 'Front pocket · lower right',
  '4': 'Back · upper center',
  '5': 'Interior pocket · top center',
};

function placementsFor(sku, dimensions, boundsByView) {
  const seen = new Set();
  const maxWidthInches = 4;
  const maxHeightInches = 5;
  return Object.entries(logoZones[sku]).flatMap(([view, zones]) => {
    const [left, top, right, bottom] = boundsByView[view];
    const [width, height] = dimensions[view].match(/\d+(?:\.\d+)?/g).map(Number);
    const unitsPerInch = Math.max((right - left) / width, (bottom - top) / height);
    return zones.map(([number, x, y, width, height, anchorX, anchorY]) => {
      const catalogId = String(number);
      const id = seen.has(catalogId) ? `${catalogId}-${view}` : catalogId;
      seen.add(catalogId);
      return {
        id, catalogId, view, unitsPerInch, maxWidthInches, maxHeightInches, box: { x, y, width, height },
        anchor: { x:anchorX,y:anchorY },
        name: sku === '104' ? deluxePlacementNames[id] : `${viewLabels[view]} · Location ${number}`,
      };
    });
  });
}

deluxe.placements = placementsFor('104', deluxe.viewDimensions, {
  front: [84, 129, 555.11, 447.69],
  back: [84, 129, 555.11, 447.69],
  interior: [136.50, 120, 503.60, 340.26],
});
deluxe.defaults = {
  body: 'NE14', strap: 'WB01', hardware: 'brass', zipper: 'black',
  placement: '1', logoLayout: defaultLayoutFor(deluxe.placements[0]), finish: 'deboss', quantity: deluxe.minimum,
};

const dimension = ([width, height]) => `${width}″ W × ${height}″ H`;
const pocketDimensions = { '101': [9,6], '102': [10,7], '109': [10,8], '106': [9,5.5], '107': [7,5], '108': [10,6] };

function tiersFor(sku, minimum, prices) {
  const ranges = sku === '13' || sku === '14' ? [[48,96], [100,200], [204,Infinity]]
    : [[minimum,49], [50,99], [100,Infinity]];
  return ranges.map(([minimum, maximum], i) => ({
    minimum, maximum, label: maximum === Infinity ? `${minimum}+` : `${minimum}–${maximum}`, unit: prices[i],
  }));
}

function makeProduct(spec) {
  const [sku, name, category, families, preset, slots, minimum, prices, size, extra = {}] = spec;
  const art = catalogArt[sku];
  const bodies = leatherFamilies.filter(family => families.split(' ').includes(family.id));
  const hardware = slots.includes('hardware') ? deluxe.hardware : [];
  const zippers = slots.includes('zipper') ? deluxe.zippers : [];
  const straps = slots.includes('strap') ? deluxe.straps : [];
  const choices = preset.split(' ');
  const [body] = choices;
  const viewDimensions = Object.fromEntries(Object.entries(art).map(([view, drawing]) => {
    const width = drawing.size === 'pocket' ? dimension(pocketDimensions[sku])
      : drawing.size === 'open' ? extra.Open
      : drawing.size === 'end' ? dimension([4.75,4.75])
      : drawing.size === 'horizontal' ? dimension([...size].reverse())
      : dimension(size);
    return [view, width];
  }));
  const placements = placementsFor(sku, viewDimensions,
    Object.fromEntries(Object.entries(art).map(([view, drawing]) => [view, drawing.bounds])));
  return {
    sku, name, category, minimum, currency: deluxe.currency, dieFee: deluxe.dieFee,
    tiers: tiersFor(sku, minimum, prices), finishes: deluxe.finishes,
    views: Object.keys(art), viewDimensions, placements, bodies, straps, hardware, zippers, art,
    details: { Size: dimension(size), ...extra },
    materialLabels: { strap: sku === '16' ? 'Handle leather' : 'Strap leather' },
    quoteOnlyFamilies: sku === '12' ? ['AD','CS'] : [],
    defaults: {
      body, quantity: minimum, finish: 'deboss', placement: '1', logoLayout: defaultLayoutFor(placements.find(zone=>zone.id==='1')),
      ...(straps.length ? { strap: choices.find(choice => /^WB/.test(choice) && choice !== body) ?? choices[1] } : {}),
      ...(hardware.length ? { hardware: choices.find(choice => ['brass','nickel'].includes(choice)) } : {}),
      ...(zippers.length ? { zipper: choices.at(-1) } : {}),
    },
  };
}

export const products = [...productSpecs.map(makeProduct), deluxe];
products.sort((a, b) => {
  const groups = ['Totes', 'Bags', 'Pouches', 'Wallets', 'Accessories'];
  return groups.indexOf(a.category) - groups.indexOf(b.category) || Number(a.sku) - Number(b.sku);
});

export function getProduct(sku) {
  return products.find(item => item.sku === sku) ?? deluxe;
}

export function resolveMaterials(product, selection) {
  const leather = product.bodies.find(family => family.swatches.some(swatch => swatch.id === selection.body));
  return {
    leather,
    body: leather.swatches.find(swatch => swatch.id === selection.body),
    strap: product.straps.find(swatch => swatch.id === selection.strap),
    hardware: product.hardware.find(option => option.id === selection.hardware),
    zipper: product.zippers.find(option => option.id === selection.zipper),
  };
}

export function estimate(product, selection, hasLogo) {
  const eligible = !product.quoteOnlyFamilies?.includes(selection.body.slice(0, 2));
  const tier = eligible ? product.tiers.findLast(tier => selection.quantity >= tier.minimum &&
    selection.quantity <= (tier.maximum ?? Infinity)) : undefined;
  const die = hasLogo ? product.dieFee : 0;
  const merchandise = tier ? tier.unit * selection.quantity : null;
  return {
    currency: product.currency,
    unit: tier?.unit ?? null,
    merchandise,
    die,
    total: merchandise === null ? null : merchandise + die,
  };
}

export function configuration(product, selection, artwork) {
  const { finish, placement, logoLayout, ...options } = selection;
  const zone = product.placements.find(option => option.id === placement);
  const frame = artwork && logoBox(zone, artwork.aspect, logoLayout);
  return {
    schemaVersion: 1,
    sku: product.sku,
    ...options,
    branding: artwork ? {
      finish, placement: zone.catalogId, artworkName: artwork.name,
      layout: {
        view: zone.view,
        space: 'proof-640x480',
        ...Object.fromEntries(Object.entries(frame).map(([key, value]) => [key, Number(value.toFixed(2))])),
      },
    } : null,
    context: 'quote',
  };
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const dollarsAndCents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const usd = cents => (cents % 100 ? dollarsAndCents : dollars).format(cents / 100);
