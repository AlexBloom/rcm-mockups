const swatch = (id, name, color) => ({
  id, name, color,
  texture: new URL(`../assets/leather/${id.toLowerCase()}.webp`, import.meta.url).href,
  thumbnail: new URL(`../assets/leather/${id.toLowerCase()}-swatch.webp`, import.meta.url).href,
});

export const product = {
  sku: '104',
  name: 'Deluxe Tote',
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
  placements: [
    { id: '1', name: 'Front · above pocket', view: 'front', x: 320, y: 185 },
    { id: '2', name: 'Front pocket · top center', view: 'front', x: 320, y: 235 },
    { id: '3', name: 'Front pocket · lower right', view: 'front', x: 418, y: 351 },
    { id: '4', name: 'Back · upper center', view: 'back', x: 320, y: 185 },
    { id: '5', name: 'Interior pocket · top center', view: 'interior', x: 320, y: 159 },
  ],
  finishes: [
    { id: 'deboss', name: 'Blind deboss', requiresQuote: false },
    { id: 'black-foil', name: 'Black foil', requiresQuote: false },
    { id: 'gold-foil', name: 'Gold foil', requiresQuote: false },
    { id: 'silver-foil', name: 'Silver foil', requiresQuote: false },
    { id: 'ink', name: 'Ink · by inquiry', requiresQuote: true },
  ],
};

export const defaults = {
  body: 'NE14', strap: 'WB01', hardware: 'brass', zipper: 'black',
  placement: '1', finish: 'deboss', quantity: product.minimum,
};

export function resolveMaterials(selection) {
  const leather = product.bodies.find(family => family.swatches.some(swatch => swatch.id === selection.body));
  return {
    leather,
    body: leather.swatches.find(swatch => swatch.id === selection.body),
    strap: product.straps.find(swatch => swatch.id === selection.strap),
    hardware: product.hardware.find(option => option.id === selection.hardware),
    zipper: product.zippers.find(option => option.id === selection.zipper),
  };
}

export function estimate(selection, hasLogo) {
  const tier = product.tiers.findLast(tier => selection.quantity >= tier.minimum);
  const brandingPending = hasLogo && product.finishes.find(finish => finish.id === selection.finish).requiresQuote;
  const die = hasLogo && !brandingPending ? product.dieFee : 0;
  return {
    currency: product.currency,
    unit: tier.unit,
    merchandise: tier.unit * selection.quantity,
    die,
    total: tier.unit * selection.quantity + die,
    brandingPending,
  };
}

export function configuration(selection, artworkName) {
  const { finish, placement, ...options } = selection;
  return {
    schemaVersion: 1,
    sku: product.sku,
    ...options,
    branding: artworkName ? { finish, placement, artworkName } : null,
    context: 'quote',
  };
}

export const usd = cents => new Intl.NumberFormat('en-US', {
  style: 'currency', currency: product.currency, maximumFractionDigits: 0,
}).format(cents / 100);
