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
- Upload a self-contained SVG under 2 MB to see the numbered logo zones. The guides fade after a pause and reappear when you select the logo. Transparent artboard margins are trimmed in the preview. Drag the logo within or between zones, drop it onto a view tab to move it to that side, and drag a corner or use the size slider to resize. The placement menu and arrow keys on the logo provide keyboard controls.
- [Logo zone rectangles](site/src/logo-zones.js) are defined per SKU and view in the 640 × 480 proof space. A zone sits on one leather surface, with clearance from straps, hardware and seams. A designated pocket zone allows a stamp on the face of that pocket. Logos can be up to 4″ wide × 5″ high where the available leather surface allows, with the artwork's proportions preserved.
- The logo finish choices are blind deboss and black, gold or silver foil. The catalog's one-time $125 die fee is shown when a logo is added. **Print proof** includes the positioned artwork, its dimensions and the available 2D views.

## Catalog 3D previews

Select the **3D** tab on any SKU to orbit the model under fixed Studio lighting. The front, back and available detail tabs change the view. Material and branding selections are shared with the 2D proof. Use **2D** to move or resize a logo and **Download screenshot** to save the current camera view as a PNG.

- The [base GLB](site/assets/models/104-deluxe-tote.glb) has named material slots for body leather, strap leather, hardware and zipper tape.
- Edit the [model generator](scripts/generate-deluxe-model.mjs) to tune the taper, gussets, soft corners and pocket. Dimensions inside the generator are in inches and the GLB scene is scaled to meters. The model follows the 14″ base, 17″ zipper, 11.5″ height, 4.5″ depth, 10″ × 6″ pocket and 3.5″ handle-drop specifications. The closed bag's sculpting and strap drape are approximations for review.
- The other 32 models are generated from their catalog contours and dimensions in [catalog-model.js](site/src/3d/catalog-model.js). Bag volumes, leather thicknesses, open wallet and interior-pocket details, strap drape and depth where the catalog omits it are approximate visual models.
- [Shared fittings](site/src/3d/leatherwork.js) model the handle and shoulder strap folds, D-rings, punched buckle billets, rivets, zip hardware, wristlet, snaps and keychain assemblies. The assembly dimensions are in inches. The catalog drawings and photos guide the exposed fittings. Hidden fasteners and interior construction are approximate.
- The [viewer](site/src/3d/viewer.js) uses the same Studio key, fill, rim and environment throughout the catalog. [Studio materials](site/src/3d/studio.js) derive fine relief from each scan, add light card reflections to metal and project soft shadows from the mesh. Each leather panel maps a separate cut of the selected hide.
- Run `npm run generate:model` after editing the Deluxe Tote generator or shared fittings, then `npm run check`. The check validates the saved model against both source files and checks for parts below the base. The Three.js viewer and model generation code load on demand when a customer selects 3D.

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

The `rcm:quote-request` event includes the schema version, SKU, quantity, body swatch ID and the applicable hardware, strap and zipper selections. Optional branding includes the finish, catalog placement number, filename and positioned logo rectangle in the 640 × 480 proof space. Shopify can resolve those IDs to merchandise and cart attributes, manage consent and artwork storage, and calculate authoritative prices. See the [Shopify Storefront cart line documentation](https://shopify.dev/docs/api/storefront/latest/objects/CartLine).

## Publish a preview

Work on `dev` and promote reviewed changes to `main`. Run **Publish GitHub Pages preview** on `main` when a public update is requested. The public preview at `https://alexbloom.github.io/rcm-mockups/` redirects to the existing account domain. Publishing the Wix site is a separate editor action.

The supplied production PDFs and original artwork are kept outside the repository. River City marks and preview assets remain subject to their owners' rights. Bundled fonts and Three.js include their respective licenses.
