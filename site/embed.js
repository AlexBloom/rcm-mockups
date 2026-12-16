// Load once on a host page that already contains the visualizer iframe.
for (const frame of document.querySelectorAll('iframe[data-rcm-visualizer]')) {
  const origin = new URL(frame.src, document.baseURI).origin;
  window.addEventListener('message', event => {
    if (event.source !== frame.contentWindow || event.origin !== origin) return;
    const message = event.data;
    if (message?.type === 'rcm:resize' && Number.isFinite(message.height) &&
        message.height >= 200 && message.height <= 10000) {
      frame.style.height = `${Math.ceil(message.height)}px`;
    }
    if (message?.type === 'rcm:quote-request' && message.configuration?.schemaVersion === 1) {
      frame.dispatchEvent(new CustomEvent('rcm:quote-request', {
        bubbles: true, detail: message.configuration,
      }));
    }
  });
}
