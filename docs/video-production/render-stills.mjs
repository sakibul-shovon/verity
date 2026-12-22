import { bundle } from '@remotion/bundler';
import { openBrowser, selectComposition, renderStill } from '@remotion/renderer';
import path from 'node:path';
const root = process.cwd();
const serveUrl = await bundle({
  entryPoint: path.join(root, 'remotion/index.tsx'),
  publicDir: path.join(root, 'public'),
});
const browser = await openBrowser('chrome');
try {
  const composition = await selectComposition({
    serveUrl,
    id: 'VerityFilm',
    puppeteerInstance: browser,
  });
  for (const frame of [1450, 1900, 2600, 3500, 4100, 4500, 5500, 5980]) {
    await renderStill({
      serveUrl,
      composition,
      frame,
      output: path.join(root, `out/frame-${frame}.png`),
      puppeteerInstance: browser,
    });
    console.log('still', frame);
  }
} finally {
  await browser.close({ silent: true });
}
