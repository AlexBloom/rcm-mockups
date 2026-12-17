# River City Manufacturing product visualizer

Configure the 33 white-label SKUs with their catalog leathers, hardware, zipper tape and logo placements. The static site creates a quote email draft and a printable proof. Uploaded artwork stays in the browser until the customer attaches it to their email.

## Run locally

Requires Node.js 24 and Python 3.

```sh
npm ci
npm run check
PORT=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()')
lsof -nP -iTCP:"$PORT" -sTCP:LISTEN
npm run dev -- "$PORT"
```

Start the server only when `lsof` reports no listener. It serves the static build in `dist/`. Run `npm run build` again after changing the source.

## Catalog structure

- [Product records](site/src/products.js) associate each SKU with dimensions, approved leather families, configurable parts, a default configuration, minimum quantity and published volume rates. The [catalog module](site/src/catalog.js) resolves shared swatches, generates available controls and exposes the quote contract.
- [Assembled artwork](site/src/catalog-art.js) stores the normalized vector contours and catalog logo positions from the supplied mockup pages. Each view defines ordered body, pocket, strap, zipper and hardware layers as needed. SKU 104 retains its [bespoke proof artwork](site/src/geometry.js).
- Material textures live under `site/assets/leather/`. Each material ID resolves to one full-size web texture and one small swatch from the same scan. Body pockets share their body material. Straps and separate handle options use Water Buffalo. All available collections start expanded, and each SKU displays its applicable options.
- Select a product from the catalog menu or deep-link to `?product=104` (replace `104` with the SKU, retaining leading zeroes such as `01`). The standalone and embedded entry points accept the same parameter.
- The main catalog's stated minimums take precedence where its cover-page minimum and the volume sheet disagree. The volume sheet leaves coaster quantities 97–99 and 201–203 unpriced. Adventure and Chap Split are pictured for Shade Sleeve but absent from its pricing row. Those combinations show **By quote**.
- The logo finish choices are blind deboss and black, gold or silver foil. The catalog's one-time $125 die fee is shown when a logo is added. The customer can supply a self-contained SVG under 2 MB. **Print proof** includes the product's available 2D views and selected options.

## Deluxe Tote 3D exploration

On SKU 104, select **3D preview** to orbit the closed tote under the default Studio light. You can compare three light setups, adjust key intensity and see updates from the same body, strap, hardware and zipper inputs used by the 2D proof. **Download GLB** exports the current material selections with embedded leather textures. Use the 2D proof for logo review.

- The [base GLB](site/assets/models/104-deluxe-tote.glb) has named material slots for body leather, strap leather, hardware and zipper tape.
- Edit the [model generator](scripts/generate-deluxe-model.mjs) to tune the taper, gussets, soft corners, pocket, handles and shoulder strap. Dimensions inside the generator are in inches and the GLB scene is scaled to meters. The model follows the 14″ base, 17″ zipper, 11.5″ height, 4.5″ depth, 10″ × 6″ pocket and 3.5″ handle-drop specifications. The closed bag's sculpting and strap drape are approximations for review.
- Edit the `profiles` in the [viewer](site/src/3d/viewer.js) to tune key, fill, rim and environment lighting. The browser lighting rig is separate from the model file, so the GLB can be relit in another tool.
- Run `npm run generate:model` after geometry edits, then `npm run build`. The loader and Three.js code are fetched only when someone opens SKU 104's 3D mode.

## Embed and Shopify integration

In Wix add **Embed a Site**, point it to the hosted `embed.html`, and set the frame size at each breakpoint. The embedded page uses the host's header and footer. Hosts that allow JavaScript may load `embed.js` using the same origin as the frame to resize it and forward quote events.

```html
<iframe
  data-rcm-visualizer
  src="https://alexbloom.design/rcm-mockups/embed.html"
  title="River City Manufacturing product visualizer"
  referrerpolicy="origin"
  style="width:100%;height:1350px;border:0"
></iframe>
<script type="module" src="https://alexbloom.design/rcm-mockups/embed.js"></script>
```

The `rcm:quote-request` event includes the schema version, SKU, quantity, body swatch ID and the applicable hardware, strap and zipper selections. Optional branding includes the finish, placement and filename. Shopify can resolve those IDs to merchandise and cart attributes, manage consent and artwork storage, and calculate authoritative prices. See the [Shopify Storefront cart line documentation](https://shopify.dev/docs/api/storefront/latest/objects/CartLine).

## Publish a preview

Work on `dev` and promote reviewed changes to `main`. Run **Publish GitHub Pages preview** on `main` when a public update is requested. The public preview at `https://alexbloom.github.io/rcm-mockups/` redirects to the existing account domain. Publishing the Wix site is a separate editor action.

The supplied production PDFs and original artwork are kept outside the repository. River City marks and preview assets remain subject to their owners' rights. Bundled fonts and Three.js include their respective licenses.
