// Renders previz frames: node previz/render.mjs (from video/)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const here = path.dirname(fileURLToPath(import.meta.url)); const root = path.resolve(here, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript' };
const srv = http.createServer((q, s) => {
  const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const port = srv.address().port;
const browser = await chromium.launch({ headless: true,
  executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
fs.mkdirSync(path.join(here, 'frames'), { recursive: true });
const only = process.argv[2];
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
  for (const id of ['carry_in', 'hand_bag', 'stock_shelf']) {
    if (only && only !== id) continue;
    for (const pose of ['start', 'end']) {
      await page.goto(`http://127.0.0.1:${port}/previz/index.html?shot=${id}&pose=${pose}`);
      await page.waitForFunction(() => window.__done, null, { timeout: 120000 });
      const st = await page.evaluate(() => window.__done); if (st !== 'ok') throw new Error(id + ' ' + st);
      const out = path.join(here, 'frames', `${id}_${pose}.png`);
      await page.screenshot({ path: out }); console.log('wrote', out);
    }
  }
} finally { await browser.close(); srv.close(); }
