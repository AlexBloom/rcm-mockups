import { products, getProduct, viewLabels, resolveMaterials, estimate, configuration, usd } from './catalog.js';
import { proof } from './proof.js';
import { loadArtwork } from './artwork.js';
import { bindLogoEditor } from './logo-editor.js';
import { layoutAt, layoutOnView, logoBox, logoMeasurements, minimumLogoScale, moveToZone, zoneOnView } from './logo-layout.js';
import { logoProof } from './logo-proof.js';

const iconPaths = {
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  reset: '<path d="M4 11a8 8 0 1 1 2 6m-2-11v5h5"/>',
  print: '<path d="M7 8V4h10v4M7 16H4V9h16v7h-3M7 13h10v7H7z"/>',
  download: '<path d="M12 4v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor"
  stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name]}</svg>`;
const root = document.querySelector('#visualizer');
const pageUrl = new URL(window.location.href);
const product = getProduct(pageUrl.searchParams.get('product'));
const { defaults } = product;
const isDeluxe = product.sku === '104';
document.title = `${product.name} Visualizer | River City Manufacturing`;

let selection = { ...defaults };
let view = product.views[0];
let artwork = null;
let uploadVersion = 0;
let modelViewer;
let modelLoading;
let show3d = false;

const selectOptions = options => options.map(option => `<option value="${option.id}">${option.name}</option>`).join('');
const optionInput = (name, option, content, className = '') =>
  `<label class="${className}"><input type="radio" name="${name}" value="${option.id}"
    ${selection[name] === option.id ? 'checked' : ''} aria-label="${option.name}${option.thumbnail ? ` (${option.id})` : ''}">${content}</label>`;
const swatches = (name, options) => options.map(option => optionInput(name, option, `
  <span class="swatch-tile" title="${option.name} · ${option.id}" style="background-color:${option.color}">
    <img src="${option.thumbnail}" alt="" width="42" height="42">
  </span>`, 'swatch-choice')).join('');
const leatherCollection = (field, label, options) => `
  <details class="leather-collection" open>
    <summary>${label} ${icon('chevron')}</summary>
    <div class="swatches${field === 'strap' ? ' strap-swatches' : ''}">${swatches(field, options)}</div>
  </details>`;
const namedOptions = (name, options) => options.map(option => optionInput(name, option, `
  <span class="option-pill"><span class="finish-dot" style="background:${option.metal
    ? `linear-gradient(135deg,${option.metal.join(',')})` : option.color}"></span>${option.name}</span>`, 'pill-choice')).join('');

const productOptions = () => Array.from(new Set(products.map(item => item.category))).map(category => `
  <optgroup label="${category}">${products.filter(item => item.category === category).map(item =>
    `<option value="${item.sku}" ${item.sku === product.sku ? 'selected' : ''}>${item.name} · ${item.sku}</option>`).join('')}</optgroup>`).join('');

root.innerHTML = `
  <div class="intro">
    <div class="catalog-toolbar">
      <div class="breadcrumb"><a href="https://www.rivercitymanufacturing.com/whitelabel" target="_top">White Label</a><span aria-hidden="true">/</span><span>Product Visualizer</span></div>
      <label class="product-picker"><span>Catalog product</span><select id="catalog-product">${productOptions()}</select></label>
    </div>
    <div class="intro-line">
      <div><p class="eyebrow">River City Manufacturing <span></span> Style ${product.sku}</p><h1>${product.name}</h1></div>
      ${product.description ? `<p class="intro-description">${product.description}</p>` : ''}
    </div>
  </div>
  <div class="layout">
    <section class="preview-column" aria-label="Product preview">
      <div class="preview-frame">
        <div class="preview-toolbar">
          <div class="view-group" role="group" aria-label="Product view">
            ${product.views.map(id => `<button type="button" data-view="${id}" aria-pressed="${id === view}">${viewLabels[id]}</button>`).join('')}
          </div>
          <div class="preview-actions">
            <div class="mode-group view-group" role="group" aria-label="Preview mode">
              <button type="button" data-mode="2d" aria-controls="proof" aria-pressed="true">2D</button>
              <button type="button" data-mode="3d" aria-controls="model-preview" aria-pressed="false">3D</button>
            </div>
            <button type="button" class="icon-button reset" title="Reset configuration" aria-label="Reset configuration">${icon('reset')}</button>
          </div>
        </div>
        <p id="model-error" class="error" role="status"></p>
        <div id="proof"></div>
        <p class="logo-guide" id="logo-guide" hidden></p>
          <section id="model-preview" aria-label="${product.name} 3D preview" hidden>
            <div id="model-viewport"></div>
            <p id="model-status" role="status"></p>
            <div id="model-tools" hidden>
              <div class="model-download">
                <small>Drag to rotate. Zoom to inspect. Move and resize your logo in 2D.</small>
                <div class="model-actions">
                  <button class="text-button reset-camera" type="button">${icon('reset')} Reset view</button>
                  <button type="button" class="text-button download-model">${icon('download')} Download screenshot</button>
                </div>
              </div>
            </div>
          </section>
        <div class="preview-caption">
          <span><i aria-hidden="true"></i> <span id="view-label"></span></span>
          <span id="view-dimensions"></span>
        </div>
      </div>
      <div class="proof-meta">
        <p>Digital proof. Leather grain and color will vary.</p>
        <button type="button" class="text-button print">${icon('print')} Print proof</button>
      </div>
      <details class="product-details">
        <summary>Product details ${icon('chevron')}</summary>
        ${isDeluxe ? '<p>Unlined full-grain leather, rolled top edges, a full-length YKK zipper and interior and exterior pockets. The leather shoulder strap includes a shoulder pad.</p>' : ''}
        <dl>${Object.entries(product.details).map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>
      </details>
    </section>
    <section class="configuration" aria-labelledby="customize-title">
      <div class="panel">
        <div class="panel-header"><h2 id="customize-title">Customize your ${product.category === 'Totes' ? 'tote' : 'product'}</h2></div>
        <fieldset class="config-section">
          <legend class="sr-only">Body leather</legend>
          <div class="control-heading"><h3>Body leather</h3><span id="body-selected"></span></div>
          ${product.bodies.map(family => leatherCollection('body', family.name, family.swatches)).join('')}
        </fieldset>
        ${product.straps.length ? `<fieldset class="config-section">
          <legend class="sr-only">${product.materialLabels.strap}</legend>
          <div class="control-heading"><h3>${product.materialLabels.strap}</h3><span id="strap-selected"></span></div>
          ${leatherCollection('strap', 'Water Buffalo', product.straps)}
        </fieldset>` : ''}
        ${product.hardware.length || product.zippers.length ? `<div class="config-section twin-options">
          ${product.hardware.length ? `<fieldset><legend>Hardware</legend><div class="palette">${namedOptions('hardware', product.hardware)}</div></fieldset>` : ''}
          ${product.zippers.length ? `<fieldset><legend>Zipper tape</legend><div class="palette">${namedOptions('zipper', product.zippers)}</div></fieldset>` : ''}
        </div>` : ''}
        <div class="config-section branding-section">
          <div class="control-heading"><h3>Your logo</h3><span>Optional</span></div>
          <input type="file" id="artwork" class="sr-only" tabindex="-1" accept=".svg,image/svg+xml">
          <button type="button" class="upload-button">${icon('upload')} <span id="upload-label">Upload an SVG</span><span class="upload-format">.SVG</span></button>
          <p class="error" id="artwork-error" role="status" hidden></p>
          <div id="artwork-controls" hidden>
            <div class="file-row"><span id="filename"></span><button type="button" class="text-button remove-logo">Remove</button></div>
            <div class="brand-fields">
              <label>Logo finish<select name="finish">${selectOptions(product.finishes)}</select></label>
              <label>Logo placement<select name="placement">${selectOptions(product.placements)}</select></label>
              <label class="size-field"><span>Logo size <output id="logo-size-output" for="logo-size"></output></span>
                <input id="logo-size" type="range" min="${minimumLogoScale * 100}" max="100" step="1">
              </label>
            </div>
            <p class="muted">One placement · One-time ${usd(product.dieFee)} logo die fee.</p>
          </div>
        </div>
      </div>
      <div class="order-panel">
        <div class="order-top">
          <label for="quantity">Quantity <small>${product.minimum} unit minimum</small></label>
          <div class="stepper">
            <button type="button" data-step="-1" aria-label="Decrease quantity">−</button>
            <input id="quantity" name="quantity" type="number" inputmode="numeric" min="${product.minimum}" max="999999" value="${product.minimum}">
            <button type="button" data-step="1" aria-label="Increase quantity">+</button>
          </div>
        </div>
        <details class="volume">
          <summary>Volume pricing ${icon('chevron')}</summary>
          <ul>${product.tiers.map(tier => `<li><span>${tier.label} units</span><strong>${usd(tier.unit)} / unit</strong></li>`).join('')}</ul>
        </details>
        <div class="order-bottom" aria-live="polite">
          <div><div class="subtotal-label">Estimated subtotal</div><strong id="total"></strong></div>
          <div class="per-unit"><span id="unit-price"></span><span id="die-fee"></span></div>
        </div>
        <button type="button" class="quote-button">Request a quote ${icon('arrow')}</button>
        <p id="price-note" class="order-note" hidden></p>
        <p class="order-note">Final pricing and lead time confirmed by River City.</p>
      </div>
    </section>
  </div>
  <dialog id="quote" aria-labelledby="quote-title">
    <div class="dialog-header"><h2 id="quote-title">Your quote request</h2><button type="button" class="icon-button close-quote" aria-label="Close quote request">${icon('close')}</button></div>
    <p>Review your configuration and email it to River City Manufacturing for a quote.</p>
    <dl id="quote-details"></dl>
    <p id="attachment-note" hidden>Attach your original SVG to the email so River City can review your artwork.</p>
    <a class="quote-button" id="quote-email">Open email draft ${icon('arrow')}</a>
    <a class="contact-link" target="_top" href="https://www.rivercitymanufacturing.com/contact">Use the contact form</a>
  </dialog>
  <section id="print-proof" aria-hidden="true"></section>`;

const get = selector => root.querySelector(selector);
const proofArea = get('#proof');
const quantity = get('#quantity');
const upload = get('#artwork');
const dialog = get('#quote');
const quoteEmail = get('#quote-email');

function setView(next) {
  view = next;
  for (const button of root.querySelectorAll('[data-view]')) {
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
  }
  get('#view-label').textContent = `${viewLabels[view]}${['front','back'].includes(view) ? ' view' : ''}${show3d ? ' · 3D' : ''}`;
  get('#view-dimensions').textContent = product.viewDimensions[view];
  if (show3d) modelViewer?.setView(view);
  renderProof();
}

function activeZone() {
  return product.placements.find(option => option.id === selection.placement);
}

function updateModel() {
  if (!modelViewer) return;
  modelViewer.setMaterials(resolveMaterials(product, selection));
  const zone = activeZone();
  const zones = [zone, ...product.placements.filter(option => option !== zone && option.catalogId === zone.catalogId)];
  const placements = artwork ? zones.map(option => ({ zone:option,
    box:logoBox(option,artwork.aspect,layoutOnView(product,option,artwork,selection)) })) : [];
  modelViewer.setArtwork(artwork, placements, selection.finish);
}

function renderProof() {
  if (show3d) {
    updateModel();
  } else {
    proofArea.innerHTML = proof(product, view, resolveMaterials(product, selection), selection, artwork);
  }
  const guide = get('#logo-guide');
  guide.hidden = !artwork || show3d;
  guide.innerHTML = artwork && zoneOnView(product, selection.placement, view)
    ? '<span class="logo-guide-idle">Select your logo to move or resize it.</span><span class="logo-guide-active">Drag your logo into a numbered area or onto a view tab. Drag a corner to resize.</span>'
    : 'Choose a logo placement to edit it on this view.';
  updateLogoIndicators();
  updateLogoSize();
}

function updateLogoIndicators() {
  for (const button of root.querySelectorAll('[data-view]')) {
    button.classList.toggle('has-logo', Boolean(artwork && zoneOnView(product, selection.placement, button.dataset.view)));
  }
}

function updateLogoSize() {
  if (!artwork) return;
  const zone = zoneOnView(product, selection.placement, view) ?? activeZone();
  const layout = layoutOnView(product, zone, artwork, selection);
  get('#logo-size').value = Math.round(layout.scale * 100);
  get('#logo-size-output').value = logoMeasurements(zone, logoBox(zone, artwork.aspect, layout));
}

function selectLogoZone(zone, layout, { keepView = false } = {}) {
  const focused = document.activeElement;
  const moveFocused = focused?.hasAttribute('data-logo-move');
  const zoneFocused = focused?.dataset.logoZone;
  selection.placement = zone.id;
  selection.logoLayout = layout;
  get('[name=placement]').value = zone.id;
  updateLogoSize();
  if (!keepView && zone.view !== view) {
    setView(zone.view);
  } else if (show3d) {
    updateModel();
  } else {
    get('.logo-layer').innerHTML = logoProof(product, view, selection, artwork, true);
    updateLogoIndicators();
  }
  if (moveFocused) get('[data-logo-move]')?.focus({ preventScroll: true });
  if (zoneFocused) get(`[data-logo-zone="${zoneFocused}"]`)?.focus({ preventScroll: true });
}

const logoEditor = bindLogoEditor(proofArea, get('.view-group'), () => ({ product, view, artwork, selection }), selectLogoZone);

function renderSelection() {
  const { body, strap } = resolveMaterials(product, selection);
  get('#body-selected').textContent = `${body.name} · ${body.id}`;
  if (strap) get('#strap-selected').textContent = `${strap.name} · ${strap.id}`;
  get('#artwork-controls').hidden = !artwork;
  get('#filename').textContent = artwork?.name ?? '';
  get('#upload-label').textContent = artwork ? 'Replace SVG' : 'Upload an SVG';
  renderProof();
  renderPricing();
}

function renderPricing() {
  const price = estimate(product, selection, Boolean(artwork));
  get('#total').textContent = price.total === null ? 'By quote' : usd(price.total);
  get('#unit-price').textContent = price.unit === null ? '' : `${usd(price.unit)} / unit`;
  const note = get('#price-note');
  note.hidden = price.total !== null;
  note.textContent = product.quoteOnlyFamilies?.includes(selection.body.slice(0, 2))
    ? 'River City will confirm pricing for this catalog leather.'
    : 'River City will confirm pricing for this quantity.';
  get('#die-fee').textContent = price.die ? `Includes ${usd(price.die)} die fee` : '';
  get('[data-step="-1"]').disabled = selection.quantity === product.minimum;
  get('[data-step="1"]').disabled = selection.quantity === Number(quantity.max);
}

function setQuantity(value, normalize = true) {
  const safe = Number.isFinite(value) ? Math.trunc(value) : selection.quantity;
  selection.quantity = Math.max(product.minimum, Math.min(Number(quantity.max), safe));
  if (normalize) quantity.value = selection.quantity;
  renderPricing();
}

function refreshArtwork(next) {
  if (artwork) URL.revokeObjectURL(artwork.url);
  artwork = next;
  get('#artwork-error').hidden = true;
  renderSelection();
  if (next && !show3d) logoEditor.show(4000);
  else logoEditor.hide();
}

function reset() {
  uploadVersion++;
  selection = { ...defaults };
  for (const input of root.querySelectorAll('input[type=radio]')) input.checked = input.value === selection[input.name];
  for (const select of root.querySelectorAll('select[name]')) select.value = selection[select.name];
  for (const collection of root.querySelectorAll('.leather-collection')) collection.open = true;
  quantity.value = selection.quantity;
  upload.value = '';
  refreshArtwork(null);
  setView(product.views[0]);
}

function summaryRows() {
  const { leather, body, strap, hardware, zipper } = resolveMaterials(product, selection);
  const cost = estimate(product, selection, Boolean(artwork));
  const rows = [
    ['Body', `${leather.name} · ${body.name} (${body.id})`],
    ...(strap ? [[product.materialLabels.strap, `${strap.name} (${strap.id})`]] : []),
    ...(hardware ? [['Hardware', hardware.name]] : []),
    ...(zipper ? [['Zipper tape', zipper.name]] : []),
    ['Quantity', selection.quantity.toLocaleString('en-US')],
  ];
  if (artwork) {
    const zone = activeZone();
    rows.push(['Logo', artwork.name],
      ['Finish', product.finishes.find(finish => finish.id === selection.finish).name],
      ['Placement', zone.name],
      ['Logo size', logoMeasurements(zone, logoBox(zone, artwork.aspect, selection.logoLayout))]);
  }
  rows.push(['Estimated subtotal', cost.total === null ? 'By quote' : usd(cost.total)]);
  return rows;
}

function fillRows(container, rows) {
  container.replaceChildren(...rows.map(([label, value]) => {
    const wrapper = document.createElement('div');
    const term = document.createElement('dt');
    const description = document.createElement('dd');
    term.textContent = label;
    description.textContent = value;
    wrapper.append(term, description);
    return wrapper;
  }));
}

function quote() {
  setQuantity(quantity.valueAsNumber);
  const rows = summaryRows();
  fillRows(get('#quote-details'), rows);
  get('#attachment-note').hidden = !artwork;
  const subject = `White Label quote request · ${product.sku} ${product.name}`;
  const lines = rows.map(row => row.join(': '));
  const message = ['Hello River City Manufacturing,', '', `I’d like a quote for ${product.sku} ${product.name} with the following configuration.`, '', ...lines, '', 'Thank you.'].join('\n');
  quoteEmail.href = `mailto:info@rivercityleather.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
  const detail = configuration(product, selection, artwork);
  root.dispatchEvent(new CustomEvent('rcm:quote-request', { bubbles: true, detail }));
  publishToParent({ type: 'rcm:quote-request', configuration: detail });
  if (document.body.classList.contains('embed')) {
    if (!dialog.open) dialog.show();
    dialog.scrollIntoView({ block: 'nearest' });
  } else {
    dialog.showModal();
  }
}

async function printProof() {
  setQuantity(quantity.valueAsNumber);
  const section = get('#print-proof');
  const materials = resolveMaterials(product, selection);
  section.innerHTML = `<p class="eyebrow">River City Manufacturing · Digital proof</p><h2>${product.sku} ${product.name}</h2>
    <div class="print-views">${product.views.map(id => `<figure>${proof(product, id, materials, selection, artwork, `print-${id}`)}<figcaption>${viewLabels[id]}</figcaption></figure>`).join('')}</div>
    <dl></dl><p>Digital proof. Leather grain and color will vary. Final pricing and lead time confirmed by River City.</p>`;
  fillRows(section.querySelector('dl'), summaryRows());
  await Promise.allSettled([materials.body.texture, materials.strap?.texture].filter(Boolean).map(url => {
    const image = new Image();
    image.src = url;
    return image.decode();
  }));
  window.print();
}

async function setMode(mode) {
  show3d = mode === '3d';
  logoEditor.hide();
  const status = get('#model-status');
  for (const button of root.querySelectorAll('[data-mode]')) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  get('#model-preview').hidden = !show3d;
  get('#model-error').textContent = '';
  proofArea.hidden = show3d;
  setView(view);
  if (!show3d) return;
  if (modelViewer) {
    modelViewer.resize();
    get('#model-tools').hidden = false;
    status.textContent = '';
    return;
  }

  status.textContent = 'Loading the 3D model…';
  try {
    if (!modelLoading) {
      const viewerUrl = new URL('./3d/viewer.js', import.meta.url);
      viewerUrl.search = new URL(import.meta.url).search;
      modelLoading = import(viewerUrl.href).then(({ createProductViewer }) => createProductViewer(get('#model-viewport'),product));
    }
    modelViewer = await modelLoading;
    get('#model-tools').hidden = false;
    status.textContent = '';
    if (!show3d) return;
    modelViewer.setView(view);
    modelViewer.resize();
    updateModel();
  } catch (error) {
    console.error(error);
    modelLoading = null;
    if (show3d) {
      await setMode('2d');
      get('#model-error').textContent = '3D could not load in this browser. The 2D proof is available below.';
    }
  }
}

async function downloadModel(button) {
  if (!modelViewer) return;
  const status = get('#model-status');
  button.disabled = true;
  status.textContent = 'Preparing screenshot…';
  try {
    await modelViewer.downloadScreenshot();
    status.textContent = '';
  } catch {
    status.textContent = 'The screenshot could not be saved. Try again after the materials load.';
  } finally {
    button.disabled = false;
  }
}

function publishToParent(message) {
  if (window.parent === window || !document.referrer) return;
  const parentOrigin = new URL(document.referrer).origin;
  if (parentOrigin !== 'null') window.parent.postMessage(message, parentOrigin);
}

root.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.view) setView(button.dataset.view);
  if (button.dataset.mode && (button.dataset.mode === '3d') !== show3d) void setMode(button.dataset.mode);
  if (button.matches('.reset-camera')) modelViewer?.resetCamera();
  if (button.matches('.download-model')) void downloadModel(button);
  if (button.dataset.step) setQuantity(selection.quantity + Number(button.dataset.step));
  if (button.matches('.upload-button')) upload.click();
  if (button.matches('.remove-logo')) {
    uploadVersion++;
    upload.value = '';
    refreshArtwork(null);
    get('.upload-button').focus();
  }
  if (button.matches('.reset')) reset();
  if (button.matches('.quote-button')) quote();
  if (button.matches('.close-quote')) dialog.close();
  if (button.matches('.print')) void printProof();
});

root.addEventListener('change', async event => {
  const input = event.target;
  if (input.id === 'catalog-product') {
    pageUrl.searchParams.set('product', input.value);
    window.location.assign(pageUrl);
    return;
  }
  if (input.name === 'placement') {
    const zone = product.placements.find(option => option.id === input.value);
    selectLogoZone(zone, moveToZone(activeZone(), zone, artwork.aspect, selection.logoLayout));
    return;
  }
  if (!input.name && input !== upload) return;
  if (input === upload) {
    const file = upload.files[0];
    if (!file) return;
    upload.value = '';
    const version = ++uploadVersion;
    try {
      const next = await loadArtwork(file);
      if (version !== uploadVersion) {
        URL.revokeObjectURL(next.url);
        return;
      }
      refreshArtwork(next);
      setView(activeZone().view);
    } catch (error) {
      if (version !== uploadVersion) return;
      const message = get('#artwork-error');
      message.textContent = error.message;
      message.hidden = false;
    }
    return;
  }
  if (input === quantity) {
    setQuantity(quantity.valueAsNumber);
    return;
  }
  selection[input.name] = input.value;
  renderSelection();
});
get('#logo-size').addEventListener('input', event => {
  const zone = zoneOnView(product, selection.placement, view) ?? activeZone();
  const current = logoBox(zone, artwork.aspect, layoutOnView(product, zone, artwork, selection));
  selectLogoZone(zone, layoutAt(zone, artwork.aspect, current.x + current.width / 2,
    current.y + current.height / 2, Number(event.target.value) / 100));
});
quantity.addEventListener('input', () => setQuantity(quantity.valueAsNumber, false));

reset();
if (document.body.classList.contains('embed')) {
  new ResizeObserver(() => publishToParent({ type: 'rcm:resize', height: Math.ceil(root.getBoundingClientRect().bottom) }))
    .observe(root);
}
