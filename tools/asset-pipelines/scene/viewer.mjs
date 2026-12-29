import { readFileSync } from 'node:fs';

/** Build a file:// preview. Shared layers and masks have one payload even across paths. */
export function renderSceneViewer(manifest, images, ticket, applied) {
  const files = Object.create(null);
  const unique = new Map();
  for (const [path, buffer] of images) {
    const png = buffer.toString('base64');
    if (!unique.has(png)) unique.set(png, unique.size);
    files[path] = unique.get(png);
  }

  // Keep all manifest strings in inert JSON, including titles containing </script>.
  const model = ticket ? { ...manifest, ticket, applied } : manifest;
  const data = JSON.stringify({ manifest: model, files, pngs: [...unique.keys()] }).replaceAll('<', '\\u003c');
  const page = readFileSync(new URL('./viewer.html', import.meta.url), 'utf8');
  const panel = ticket ? readFileSync(new URL('./selection-panel.js', import.meta.url), 'utf8') : '';
  return page.replace('/*selection-image*/', ticket ? 'markedImage(frame) ?? ' : '')
    .replace('/*selection-update*/', ticket ? 'showTargets(frame, solo, mode);\n  ' : '')
    .replace('/*selection-panel*/', () => panel)
    .replace('<!--scene-data-->', () => data);
}
