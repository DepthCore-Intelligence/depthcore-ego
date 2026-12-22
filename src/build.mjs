// Bundle the first view with the HTML to avoid waiting on additional round trips.
// Keep the 3D stream, video and all offscreen images separate.
import { readFileSync, writeFileSync } from 'node:fs';
const app = new URL('../demo-realcap/', import.meta.url);
const read = (path) => readFileSync(new URL(path, app));
let html = readFileSync(new URL('viewer.template.html', import.meta.url), 'utf8');
for (const file of ['cover.webp', 'headset.webp', 'depthcore-dark.svg', 'owl.svg']) {
  const type = file.endsWith('.svg') ? 'svg+xml' : 'webp';
  html = html.replaceAll(
    'assets/' + file,
    'data:image/' + type + ';base64,' + read('assets/' + file).toString('base64'),
  );
}
html = html.replace('<!-- CSS -->', () => '<style>\n' + read('viewer.css') + '\n</style>');
html = html.replace('<!-- JS -->', () => '<script>\n' + read('viewer.js') + '\n</script>');
writeFileSync(new URL('index.html', app), html);
