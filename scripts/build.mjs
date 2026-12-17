import { cp, mkdir, rm, writeFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { products } from '../site/src/catalog.js';

const output = new URL('../dist/', import.meta.url);
const swatches = new Map(products.flatMap(product =>
  [...product.bodies.flatMap(family => family.swatches), ...product.straps].map(swatch => [swatch.id, swatch])));
await Promise.all([...swatches.values()].flatMap(swatch => [access(new URL(swatch.texture)), access(new URL(swatch.thumbnail))]));
await access(new URL('../site/assets/models/104-deluxe-tote.glb',import.meta.url));
await rm(output, { recursive: true, force: true });
await mkdir(output);
await cp(new URL('../site/', import.meta.url), output, { recursive: true });
await cp(new URL('../node_modules/three/LICENSE', import.meta.url), new URL('src/3d/three-LICENSE.txt', output));
await build({
  entryPoints: [fileURLToPath(new URL('../site/src/3d/viewer.js', import.meta.url))],
  outfile: fileURLToPath(new URL('src/3d/viewer.js',output)),
  bundle: true, minify: true, format: 'esm', legalComments: 'eof',
});
await writeFile(new URL('.nojekyll', output), '');
