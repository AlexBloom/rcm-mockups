import { cp, mkdir, rm, writeFile, access } from 'node:fs/promises';
import { product } from '../site/src/catalog.js';

const output = new URL('../dist/', import.meta.url);
const swatches = [...product.bodies.flatMap(family => family.swatches), ...product.straps];
await Promise.all(swatches.flatMap(swatch => [access(new URL(swatch.texture)), access(new URL(swatch.thumbnail))]));
await rm(output, { recursive: true, force: true });
await mkdir(output);
await cp(new URL('../site/', import.meta.url), output, { recursive: true });
await writeFile(new URL('.nojekyll', output), '');
