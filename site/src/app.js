import { product, defaults, resolveMaterials, estimate, configuration, usd } from './catalog.js';
import { proof, views } from './proof.js';
import { loadArtwork } from './artwork.js';

const iconPaths = {
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  reset: '<path d="M4 11a8 8 0 1 1 2 6m-2-11v5h5"/>',
  print: '<path d="M7 8V4h10v4M7 16H4V9h16v7h-3M7 13h10v7H7z"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor"
  stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name]}</svg>`;
const root = document.querySelector('#visualizer');

let selection = { ...defaults };
let familyId = resolveMaterials(selection).leather.id;
let view = 'front';
let artwork = null;
let uploadVersion = 0;

const selectOptions = options => options.map(option => `<option value="${option.id}">${option.name}</option>`).join('');
const optionInput = (name, option, content, className = '') =>
  `<label class="${className}"><input type="radio" name="${name}" value="${option.id}"
    ${selection[name] === option.id ? 'checked' : ''} aria-label="${option.name}${option.thumbnail ? ` (${option.id})` : ''}">${content}</label>`;
const swatches = (name, options) => options.map(option => optionInput(name, option, `
  <span class="swatch-tile" title="${option.name} · ${option.id}" style="background-color:${option.color}">
    <img src="${option.thumbnail}" alt="" width="42" height="42">
  </span>`, 'swatch-choice')).join('');
const namedOptions = (name, options) => options.map(option => optionInput(name, option, `
  <span class="option-pill"><span class="finish-dot" style="background:${option.metal
    ? `linear-gradient(135deg,${option.metal.join(',')})` : option.color}"></span>${option.name}</span>`, 'pill-choice')).join('');

root.innerHTML = `
  <div class="intro">
    <div class="breadcrumb"><a href="https://www.rivercitymanufacturing.com/whitelabel" target="_top">White Label</a><span aria-hidden="true">/</span><span>Product Visualizer</span></div>
    <div class="intro-line">
      <div><p class="eyebrow">River City Manufacturing <span></span> Style 104</p><h1>Deluxe Tote</h1></div>
      <p class="intro-description">A full-grain leather tote with a zip closure and a detachable shoulder strap. Make it yours with your choice of materials and branding.</p>
    </div>
  </div>
  <div class="layout">
    <section class="preview-column" aria-label="Product preview">
      <div class="preview-frame">
        <div class="preview-toolbar">
          <div class="view-group" role="group" aria-label="Product view">
            ${Object.entries(views).map(([id, name]) => `<button type="button" data-view="${id}" aria-pressed="${id === view}">${name}</button>`).join('')}
          </div>
          <button type="button" class="icon-button reset" title="Reset configuration" aria-label="Reset configuration">${icon('reset')}</button>
        </div>
        <div id="proof"></div>
        <div class="preview-caption">
          <span><i aria-hidden="true"></i> <span id="view-label">Front view</span></span>
          <span id="view-dimensions">17″ W × 11.5″ H</span>
        </div>
      </div>
      <div class="proof-meta">
        <p>Digital proof. Leather grain and color will vary.</p>
        <button type="button" class="text-button print">${icon('print')} Print proof</button>
      </div>
      <details class="product-details">
        <summary>Product details ${icon('chevron')}</summary>
        <p>Unlined full-grain leather, rolled top edges, a full-length YKK zipper and interior and exterior pockets. The leather shoulder strap includes a shoulder pad.</p>
        <dl><div><dt>Body</dt><dd>11.5″ H × 14″ W × 4.5″ D</dd></div>
        <div><dt>Pockets</dt><dd>10″ W × 6″ H</dd></div>
        <div><dt>Handle drop</dt><dd>3.5″</dd></div>
        <div><dt>Shoulder strap drop</dt><dd>18″–21″</dd></div></dl>
      </details>
    </section>
    <section class="configuration" aria-labelledby="customize-title">
      <div class="panel">
        <div class="panel-header"><h2 id="customize-title">Customize your tote</h2></div>
        <fieldset class="config-section">
          <legend class="sr-only">Body leather</legend>
          <div class="control-heading"><h3>Body leather</h3><span id="body-selected"></span></div>
          <div class="family-group" role="group" aria-label="Browse leather collections">
            ${product.bodies.map(family => `<button type="button" data-family="${family.id}" aria-pressed="${family.id === familyId}">${family.name}</button>`).join('')}
          </div>
          <div class="swatches" id="body-swatches"></div>
        </fieldset>
        <fieldset class="config-section">
          <legend class="sr-only">Strap leather</legend>
          <div class="control-heading"><h3>Strap leather</h3><span id="strap-selected"></span></div>
          <div class="swatches strap-swatches">${swatches('strap', product.straps)}</div>
        </fieldset>
        <div class="config-section twin-options">
          <fieldset><legend>Hardware</legend><div class="palette">${namedOptions('hardware', product.hardware)}</div></fieldset>
          <fieldset><legend>Zipper tape</legend><div class="palette">${namedOptions('zipper', product.zippers)}</div></fieldset>
        </div>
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
            </div>
            <p id="finish-note" class="muted"></p>
          </div>
        </div>
      </div>
      <div class="order-panel">
        <div class="order-top">
          <label for="quantity">Quantity <small>10 unit minimum</small></label>
          <div class="stepper">
            <button type="button" data-step="-1" aria-label="Decrease quantity">−</button>
            <input id="quantity" name="quantity" type="number" inputmode="numeric" min="10" max="999999" value="10">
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
  get('#view-label').textContent = view === 'interior' ? views[view] : `${views[view]} view`;
  get('#view-dimensions').textContent = view === 'interior' ? '10″ W × 6″ H' : '17″ W × 11.5″ H';
  renderProof();
}

function renderProof() {
  proofArea.innerHTML = proof(view, resolveMaterials(selection), selection, artwork);
}

function renderSwatches() {
  const family = product.bodies.find(family => family.id === familyId);
  get('#body-swatches').innerHTML = swatches('body', family.swatches);
  for (const button of root.querySelectorAll('[data-family]')) {
    button.setAttribute('aria-pressed', String(button.dataset.family === familyId));
  }
}

function renderSelection() {
  const { body, strap } = resolveMaterials(selection);
  get('#body-selected').textContent = `${body.name} · ${body.id}`;
  get('#strap-selected').textContent = `${strap.name} · ${strap.id}`;
  get('#artwork-controls').hidden = !artwork;
  get('#filename').textContent = artwork?.name ?? '';
  get('#upload-label').textContent = artwork ? 'Replace SVG' : 'Upload an SVG';
  get('#finish-note').textContent = selection.finish === 'ink'
    ? 'Ink availability and pricing are confirmed by River City.'
    : 'Up to 2″ × 2″ · One-time $125 logo die fee.';
  renderProof();
  renderPricing();
}

function renderPricing() {
  const price = estimate(selection, Boolean(artwork));
  get('#total').textContent = usd(price.total);
  get('#unit-price').textContent = `${usd(price.unit)} / unit`;
  get('#die-fee').textContent = price.brandingPending ? 'Ink branding quoted separately' : price.die ? `Includes ${usd(price.die)} die fee` : '';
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
}

function reset() {
  uploadVersion++;
  selection = { ...defaults };
  familyId = resolveMaterials(selection).leather.id;
  for (const input of root.querySelectorAll('input[type=radio]')) input.checked = input.value === selection[input.name];
  for (const select of root.querySelectorAll('select')) select.value = selection[select.name];
  quantity.value = selection.quantity;
  upload.value = '';
  refreshArtwork(null);
  renderSwatches();
  setView('front');
}

function summaryRows() {
  const { leather, body, strap, hardware, zipper } = resolveMaterials(selection);
  const cost = estimate(selection, Boolean(artwork));
  const rows = [
    ['Body', `${leather.name} · ${body.name} (${body.id})`],
    ['Strap', `${strap.name} (${strap.id})`],
    ['Hardware', hardware.name],
    ['Zipper tape', zipper.name],
    ['Quantity', selection.quantity.toLocaleString('en-US')],
  ];
  if (artwork) {
    rows.push(['Logo', artwork.name],
      ['Finish', product.finishes.find(finish => finish.id === selection.finish).name],
      ['Placement', product.placements.find(placement => placement.id === selection.placement).name]);
  }
  rows.push(['Estimated subtotal', usd(cost.total) + (cost.brandingPending ? ' plus ink branding' : '')]);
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
  const subject = 'White Label quote request · 104 Deluxe Tote';
  const lines = rows.map(row => row.join(': '));
  const message = ['Hello River City Manufacturing,', '', 'I’d like a quote for the 104 Deluxe Tote with the following configuration.', '', ...lines, '', 'Thank you.'].join('\n');
  quoteEmail.href = `mailto:info@rivercityleather.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
  const detail = configuration(selection, artwork?.name);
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
  const materials = resolveMaterials(selection);
  section.innerHTML = `<p class="eyebrow">River City Manufacturing · Digital proof</p><h2>104 Deluxe Tote</h2>
    <div class="print-views">${Object.keys(views).map(id => `<figure>${proof(id, materials, selection, artwork, `print-${id}`)}<figcaption>${views[id]}</figcaption></figure>`).join('')}</div>
    <dl></dl><p>Digital proof. Leather grain and color will vary. Final pricing and lead time confirmed by River City.</p>`;
  fillRows(section.querySelector('dl'), summaryRows());
  await Promise.allSettled([materials.body.texture, materials.strap.texture].map(url => {
    const image = new Image();
    image.src = url;
    return image.decode();
  }));
  window.print();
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
  if (button.dataset.family) {
    familyId = button.dataset.family;
    renderSwatches();
  }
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
      setView(product.placements.find(placement => placement.id === selection.placement).view);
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
  if (input.name === 'placement') setView(product.placements.find(placement => placement.id === selection.placement).view);
});
quantity.addEventListener('input', () => setQuantity(quantity.valueAsNumber, false));

reset();
if (document.body.classList.contains('embed')) {
  new ResizeObserver(() => publishToParent({ type: 'rcm:resize', height: Math.ceil(root.getBoundingClientRect().bottom) }))
    .observe(root);
}
