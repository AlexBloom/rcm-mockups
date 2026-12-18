const svgNamespace = 'http://www.w3.org/2000/svg';

export async function loadArtwork(file) {
  if (!/\.svg$/i.test(file.name) || file.size > 2 * 1024 * 1024) {
    throw new Error('Choose an SVG file under 2 MB.');
  }

  const source = await file.text();
  const document = new DOMParser().parseFromString(source, 'image/svg+xml');
  if (document.doctype || document.documentElement.localName !== 'svg' ||
      document.documentElement.namespaceURI !== svgNamespace || document.querySelector('parsererror')) {
    throw new Error('This file could not be read as an SVG. Export the logo as an SVG and try again.');
  }

  // Decode in an image context. Uploaded markup never enters the page DOM.
  const sourceUrl = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }));
  const preview = new Image();
  try {
    preview.src = sourceUrl;
    await preview.decode();
  } catch {
    throw new Error('This SVG could not be displayed. Try an SVG with outlined text and embedded artwork.');
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }

  const raster = globalThis.document.createElement('canvas');
  const scale = 1024 / Math.max(preview.naturalWidth, preview.naturalHeight);
  raster.width = Math.max(1, Math.round(preview.naturalWidth * scale));
  raster.height = Math.max(1, Math.round(preview.naturalHeight * scale));
  const context = raster.getContext('2d', { willReadFrequently: true });
  context.drawImage(preview, 0, 0, raster.width, raster.height);
  const { data } = context.getImageData(0, 0, raster.width, raster.height);
  let left = raster.width, top = raster.height, right = -1, bottom = -1;
  for (let y = 0; y < raster.height; y++) {
    for (let x = 0; x < raster.width; x++) {
      if (data[(y * raster.width + x) * 4 + 3] < 2) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left) throw new Error('The SVG has no visible artwork.');

  // Illustrator artboards can contain substantial transparent margins.
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = right - left + 1;
  canvas.height = bottom - top + 1;
  canvas.getContext('2d').drawImage(raster, -left, -top);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('This SVG could not be prepared for the preview.');
  return { name: file.name, url: URL.createObjectURL(blob), aspect: canvas.width / canvas.height, canvas };
}
