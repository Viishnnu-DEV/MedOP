import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import process from 'node:process';
/* global fetch, File, Html5Qrcode, console */
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');

const html = readFileSync(resolve('demo-patients.html'), 'utf8');
const imgs = [...html.matchAll(/src="(data:image\/png;base64,[^"]+)"/g)].map(
  (m) => m[1],
);
const codes = [...html.matchAll(/<code>([A-F0-9]{24})<\/code>/g)].map(
  (m) => m[1],
);
if (imgs.length !== codes.length) throw Error('card count mismatch');
const lib = require.resolve('html5-qrcode/html5-qrcode.min.js');
const browser = await chromium.launch({
  executablePath:
    process.platform === 'win32'
      ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
      : undefined,
});
const page = await browser.newPage();
await page.setContent('<div id="q"></div>');
await page.addScriptTag({ content: readFileSync(lib, 'utf8') });
let ok = 0;
for (let i = 0; i < imgs.length; i++) {
  const decoded = await page.evaluate(async (src) => {
    const res = await fetch(src);
    const blob = await res.blob();
    const file = new File([blob], 'card.png', { type: 'image/png' });
    const r = new Html5Qrcode('q', false);
    return r.scanFile(file, false);
  }, imgs[i]);
  const match = decoded === codes[i];
  console.log(
    `${match ? 'OK  ' : 'FAIL'} ${codes[i]} -> ${decoded} (image ${i + 1})`,
  );
  if (match) ok++;
}
await browser.close();
console.log(`${ok}/${imgs.length} QR images decode to their printed code.`);
if (ok !== imgs.length) process.exitCode = 1;
