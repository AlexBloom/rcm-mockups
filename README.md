# River City Manufacturing product visualizer

A white-label configuration and digital proof tool for the 104 Deluxe Tote. The first version runs entirely in the browser. It creates a quote email draft with the configuration and a printable three-view proof. Uploaded artwork stays in the browser until the customer attaches it to their email.

## Run locally

Requires Node.js 24 and Python 3. This project has no npm dependencies.

```sh
PORT=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()')
lsof -nP -iTCP:"$PORT" -sTCP:LISTEN
npm run dev -- "$PORT"
```

Run the last command only if `lsof` reports no listener. The terminal prints the preview URL. `npm run check` checks the JavaScript and builds static files in `dist/`.

## Embed on River City Manufacturing

In Wix, add **Embed a Site** and enter `https://alexbloom.design/rcm-mockups/embed.html`. Set the component to the content width and allow enough height or scrolling at each breakpoint. The standalone preview at `https://alexbloom.github.io/rcm-mockups/` includes River City navigation and the site footer. GitHub Pages redirects the standalone URL to the existing account domain at alexbloom.design. The embedded page uses the host site's own header and footer.

For a host that allows JavaScript in the parent page, the loader below resizes the iframe to its content and forwards quote events.

```html
<iframe
  data-rcm-visualizer
  src="https://alexbloom.design/rcm-mockups/embed.html"
  title="River City Manufacturing Deluxe Tote visualizer"
  referrerpolicy="origin"
  style="width:100%;height:1350px;border:0"
></iframe>
<script type="module" src="https://alexbloom.design/rcm-mockups/embed.js"></script>
```

The iframe itself works without the loader. When using a Wix HTML embed that wraps custom code in its own document, Wix controls that outer component's dimensions.

## Catalog and preview behavior

- Body and pocket share one of 14 catalog body leathers. Carry handles and shoulder strap share one of 11 Water Buffalo leathers. Hardware and zipper tape follow the SKU 104 options.
- Per-unit estimates are $152 for 10–49, $145 for 50–99, and $134 for 100+. One catalog logo placement with deboss or foil adds a one-time $125 die fee. Taxes, shipping, ink branding and any negotiated changes are confirmed with the sales team.
- Ink is shown as a full-color visualization by inquiry. The SKU 104 catalog lists blind deboss and black, gold, or silver foil. The White Label site lists UV printing as a general service and leaves SKU-specific eligibility to the sales team.
- The renderer uses the assembled vector contours from page 7 of the 104 Deluxe Tote production PDF. It clips photographed leather to the original panels and uses CSS masks and gradients for the logo finishes.
- Supply a self-contained SVG under 2 MB. Outlining fonts and using transparencies around the artwork produces a clearer stamp preview. Use **Print proof** to print or save all three views as a PDF.

## Integration

`site/src/catalog.js` owns product options, price estimates and the versioned configuration contract. `site/src/geometry.js` contains SKU 104 artwork. `site/src/proof.js` renders that artwork from the current selection. A future renderer can match each material ID to a 3D material without changing the configuration contract.

The page emits `rcm:quote-request` on the visualizer and through the embed loader when the request is opened. The payload has schema version, SKU, body and strap swatch IDs, hardware, zipper, quantity and optional logo finish, placement and filename. It omits image bytes and pricing. A production Shopify integration can resolve those IDs to merchandise and cart attributes, store uploaded artwork with customer consent, and calculate authoritative pricing and fees in commerce infrastructure. The visualizer estimate is for the quote experience. See [Shopify Storefront cart lines](https://shopify.dev/docs/api/storefront/latest/objects/CartLine) and the [Shopify Ajax Cart API](https://shopify.dev/docs/api/ajax/reference/cart).

## Publish a preview

Work on `dev` and promote reviewed changes to `main`. With Pages set to **GitHub Actions**, run **Publish GitHub Pages preview** on `main` to publish the static build. The GitHub Pages preview is separate from the Wix site. The live Wix change requires someone with editor access to add the embed and publish that site.

The production PDFs, artwork references and full-resolution sources are kept outside this repository. Preview assets are derived from the supplied River City references. River City marks and assets remain subject to their owners' rights. Fonts include their own SIL Open Font License files.
