import { createHash } from 'node:crypto';
import { cp, mkdir, rm, writeFile, access, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { products } from '../site/src/catalog.js';

const output = new URL('../dist/', import.meta.url);
const swatches = new Map(products.flatMap(product =>
  [...product.bodies.flatMap(family => family.swatches), ...product.straps].map(swatch => [swatch.id, swatch])));
await Promise.all([...swatches.values()].flatMap(swatch => [access(new URL(swatch.texture)), access(new URL(swatch.thumbnail))]));
const model = await readFile(new URL('../site/assets/models/104-deluxe-tote.glb', import.meta.url));
await rm(output, { recursive: true, force: true });
await mkdir(output);
await cp(new URL('../site/', import.meta.url), output, { recursive: true });
await cp(new URL('../node_modules/three/LICENSE', import.meta.url), new URL('src/3d/three-LICENSE.txt', output));
const viewer = new URL('src/3d/viewer.js', output);
await build({
  entryPoints: [fileURLToPath(new URL('../site/src/3d/viewer.js', import.meta.url))],
  outfile: fileURLToPath(viewer),
  bundle: true, minify: true, format: 'esm', legalComments: 'eof',
});

// Use one revision for the app entry, lazy viewer, and mesh so a cached
// viewer cannot pair with a different generation of the model.
const revision = createHash('sha256')
  .update(await readFile(new URL('src/app.js', output)))
  .update(await readFile(viewer))
  .update(model)
  .digest('hex').slice(0, 16);

for (const entry of ['index.html', 'embed.html']) {
  const file = new URL(entry, output);
  const html = await readFile(file, 'utf8');
  await writeFile(file, html.replace('src="./src/app.js"', `src="./src/app.js?v=${revision}"`));
}

await writeFile(new URL('.nojekyll', output), '');
