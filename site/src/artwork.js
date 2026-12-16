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

  // In CSS image context SVG scripts and external resources are disabled by the browser.
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }));
  try {
    const preview = new Image();
    preview.src = url;
    await preview.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('This SVG could not be displayed. Try an SVG with outlined text and embedded artwork.');
  }
  return { name: file.name, url };
}
